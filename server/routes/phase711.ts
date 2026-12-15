import express from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { Type } from '@google/genai';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from '../services/unifiedAiBrain.ts';
import {
  SUPPORTED_LANGUAGES,
  type ByomProvider,
  type ExpansionProposal,
  type PaymentRail,
  type PlanTier,
  type SupportedLanguage,
  type SupportTicket,
} from '../../src/shared/types.ts';
import {
  getSupabaseAdmin,
  isMissingSchemaTableError,
  verifySupabaseAuth,
  type AuthenticatedRequest,
} from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { phase46Repo } from '../services/repositoryPhase46.ts';
import {
  computeRealPerformance,
  listAnnualRewardGrants,
  phase711Repo,
  saveAnnualRewardGrant,
} from '../services/repositoryPhase711.ts';
import { listThreadsForOrganization } from '../services/agentDeskEngine.ts';
import { reviewPerformanceWithUAIE, simulateDigitalTwinWithUAIE } from '../services/geminiPhase711.ts';
import {
  CREDIT_PACKS,
  computePackPriceInCurrency,
  getPaymentReadiness,
  getPublicTreasuryCoordinates,
  initiateFeexPayPayment,
  isValidCryptoTxHash,
  verifyFeexPayWebhookSignature,
  verifyUnifiedPaymentWebhookSignature,
} from '../services/paymentsPhase711.ts';
import {
  PLAN_CATALOG,
  getPlanSpec,
  listByomConfigs,
  saveByomConfig,
  testByomConfig,
} from '../services/byomRouter.ts';
import { isR2Configured, uploadBufferToR2 } from '../services/r2.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';

const proofUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const previewExpansion: ExpansionProposal[] = [];
const previewTickets: SupportTicket[] = [];

const router = express.Router();

function getActorId(req: AuthenticatedRequest) {
  return req.authUser?.id || 'preview-user';
}

async function ensureAccess(req: AuthenticatedRequest, orgId: string) {
  if (req.isPreviewSession || !req.authUser) return;
  await repository.assertOrganizationAccess(req.authUser.id, orgId);
}

router.get('/phase711/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);

    const { userId, email } = {
      userId: req.authUser?.id || 'preview-user',
      email: req.authUser?.email || 'session@locale.privee',
    };

    const [boot, p46, p711, dynamicPacks, effectiveGateway, rewardGrants] = await Promise.all([
      repository.getBootstrapData(userId, email, orgId),
      phase46Repo.getState(orgId),
      phase711Repo.getState(orgId),
      adminPlatformStore.listCreditPacks(false),
      adminPlatformStore.getEffectiveTreasuryAndReadiness(),
      listAnnualRewardGrants(orgId),
    ]);
    const threads = await listThreadsForOrganization(orgId, boot.agents).catch(() => []);
    const deskTasks = threads.flatMap((t) => t.tasks || []);

    const performance = computeRealPerformance(
      boot.agents,
      boot.missions,
      p46.softwareActions,
      deskTasks,
      boot.schedules,
      rewardGrants,
    );

    res.json({
      ...p711,
      performance,
      paymentReadiness: effectiveGateway.readiness,
      treasury: effectiveGateway.treasury,
      packs: dynamicPacks.length > 0 ? dynamicPacks : CREDIT_PACKS,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du chargement des services.' });
  }
});

// ==================== PHASE 7: SHARED WORKFORCE NETWORK ====================

router.post('/phase711/network/share', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      creatorAttribution,
      resourceType = 'skill',
      title,
      domain,
      description,
      payload = {},
      licenseType = 'free_community',
    } = req.body || {};

    if (!organizationId || !title || !description) {
      res.status(400).json({ error: 'Organisation, titre et description requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const safeType = ['profession', 'skill', 'procedure'].includes(resourceType)
      ? resourceType
      : 'skill';
    const safeLicense = ['free_community', 'organization_share', 'paid_marketplace'].includes(
      licenseType,
    )
      ? licenseType
      : 'free_community';

    const created = await phase711Repo.shareResource({
      sourceOrganizationId: String(organizationId),
      creatorAttribution: String(creatorAttribution || 'Organisation créatrice').trim(),
      resourceType: safeType,
      title: String(title).trim(),
      domain: String(domain || 'Polyvalent').trim(),
      description: String(description).trim(),
      payload: typeof payload === 'object' && payload ? payload : {},
      version: 1,
      licenseType: safeLicense,
      moderationStatus: 'pending_review',
      moderationNotes: 'Soumis à la file de modération communautaire.',
    });

    res.status(201).json({ resource: created });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur partage ressource.' });
  }
});

router.post('/phase711/network/:id/moderate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, decision, notes = 'Vérifiée' } = req.body || {};
    if (!organizationId || !['approved', 'rejected'].includes(decision)) {
      res.status(400).json({ error: 'Décision de modération invalide.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    await repository.assertAdminAuthority(userId, String(organizationId));
    const resource = await phase711Repo.moderateSharedResource(
      String(organizationId),
      req.params.id,
      decision,
      String(notes),
    );
    res.json({ resource });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur modération ressource.' });
  }
});

router.post('/phase711/network/:id/install', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const resource = await phase711Repo.findSharedResource(req.params.id);
    if (!resource || resource.moderationStatus !== 'approved') {
      res.status(404).json({ error: 'Ressource approuvée introuvable.' });
      return;
    }

    const p = resource.payload as Record<string, any>;
    const saved = await repository.saveProfession(userId, String(organizationId), {
      organizationId: String(organizationId),
      title: resource.title,
      domain: resource.domain,
      category: String(p.category || 'Communautaire'),
      description: `${resource.description} (Source : ${resource.creatorAttribution})`,
      isRegulated: Boolean(p.isRegulated),
      guardrailPolicy: p.guardrailPolicy || null,
      responsibilities: Array.isArray(p.responsibilities) ? p.responsibilities : [resource.description],
      tasks: Array.isArray(p.tasks) ? p.tasks : Array.isArray(p.executionSteps) ? p.executionSteps : [],
      skillsRequired: Array.isArray(p.skillsRequired) ? p.skillsRequired : [resource.title],
      toolsRequired: Array.isArray(p.toolsRequired) ? p.toolsRequired : [],
      softwareRequired: Array.isArray(p.softwareRequired) ? p.softwareRequired : [],
      defaultPermissions: Array.isArray(p.defaultPermissions) ? p.defaultPermissions : ['Lecture & Brouillon (A/B)'],
      expectedDeliverables: Array.isArray(p.expectedDeliverables) ? p.expectedDeliverables : [],
      workMethods: Array.isArray(p.workMethods) ? p.workMethods : [],
      visibility: 'private',
    });

    await phase711Repo.incrementInstallCount(resource.id);
    res.status(201).json({ profession: saved });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur installation ressource.' });
  }
});

// ==================== PHASE 8: AGENT PERFORMANCE MANAGEMENT ====================

router.post('/phase711/performance/review', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, language = 'fr' } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const userId = getActorId(req);
    const email = req.authUser?.email || 'session@locale.privee';
    const [boot, p46, rewardGrants] = await Promise.all([
      repository.getBootstrapData(userId, email, String(organizationId)),
      phase46Repo.getState(String(organizationId)),
      listAnnualRewardGrants(String(organizationId)),
    ]);
    const threads = await listThreadsForOrganization(String(organizationId), boot.agents).catch(() => []);
    const deskTasks = threads.flatMap((t) => t.tasks || []);

    const summaries = computeRealPerformance(
      boot.agents,
      boot.missions,
      p46.softwareActions,
      deskTasks,
      boot.schedules,
      rewardGrants,
    );
    const review = await reviewPerformanceWithUAIE({
      organizationId: String(organizationId),
      summaries,
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });

    res.json({ summaries, review });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur revue de performance.' });
  }
});

router.post('/phase711/performance/reward', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, agentId, rewardLabel, rewardNote } = req.body || {};
    if (!organizationId || !agentId || !rewardLabel) {
      res.status(400).json({ error: 'Organisation, agent et libellé de récompense requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const userId = getActorId(req);
    const email = req.authUser?.email || 'session@locale.privee';
    const [boot, p46, grants] = await Promise.all([
      repository.getBootstrapData(userId, email, String(organizationId)),
      phase46Repo.getState(String(organizationId)),
      saveAnnualRewardGrant(String(organizationId), {
        agentId: String(agentId),
        rewardLabel: String(rewardLabel).trim().slice(0, 120),
        rewardNote: typeof rewardNote === 'string' ? rewardNote.trim().slice(0, 300) : undefined,
        grantedAt: new Date().toISOString(),
      }),
    ]);
    const threads = await listThreadsForOrganization(String(organizationId), boot.agents).catch(() => []);
    const deskTasks = threads.flatMap((t) => t.tasks || []);
    const performance = computeRealPerformance(
      boot.agents,
      boot.missions,
      p46.softwareActions,
      deskTasks,
      boot.schedules,
      grants,
    );
    res.status(201).json({ grants, performance });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur attribution récompense.' });
  }
});

// ==================== PHASE 9: MULTI-RAIL PAYMENTS ====================

router.post('/phase711/payments/create', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const {
      organizationId,
      rail,
      packId,
      currency = 'XOF',
      cryptoNetwork,
      cryptoTxHash,
    } = req.body || {};

    if (!organizationId || !rail || !packId) {
      res.status(400).json({ error: 'Organisation, moyen de paiement et pack requis.' });
      return;
    }
    const allowedRails: PaymentRail[] = ['feexpay', 'bank_transfer', 'crypto'];
    if (!allowedRails.includes(rail)) {
      res.status(400).json({ error: 'Moyen de paiement non pris en charge.' });
      return;
    }
    const dynamicPacks = await adminPlatformStore.listCreditPacks(false);
    const pack =
      dynamicPacks.find((p) => p.id === packId) || CREDIT_PACKS.find((p) => p.id === packId);
    if (!pack) {
      res.status(400).json({ error: 'Pack de crédits inconnu.' });
      return;
    }

    await ensureAccess(req, String(organizationId));
    const { currency: safeCurrency, amount } = computePackPriceInCurrency(pack, String(currency || 'XOF'));
    const referenceCode = `UWF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const effectiveGateway = await adminPlatformStore.getEffectiveTreasuryAndReadiness();
    const readiness = effectiveGateway.readiness;
    const totalCredits = Number(pack.credits || 0) + Number((pack as any).bonusCredits || 0);

    if (rail === 'crypto') {
      if (!cryptoTxHash || !isValidCryptoTxHash(String(cryptoTxHash))) {
        res.status(400).json({
          error: 'Fournissez un hash de transaction blockchain valide (txHash) pour soumettre la vérification.',
        });
        return;
      }
      const order = await phase711Repo.createPaymentOrder(userId, {
        organizationId: String(organizationId),
        rail: 'crypto',
        planOrPack: pack.label,
        creditsToGrant: totalCredits,
        amount,
        currency: safeCurrency,
        referenceCode,
        cryptoNetwork: String(cryptoNetwork || 'Polygon USDC'),
        cryptoTxHash: String(cryptoTxHash).trim(),
        status: readiness.cryptoTreasuryConfigured ? 'awaiting_verification' : 'pending_gateway_setup',
        statusNotes: readiness.cryptoTreasuryConfigured
          ? 'Transaction enregistrée ; en attente de confirmation sur la blockchain.'
          : 'Moyen de paiement crypto momentanément indisponible sur cet espace.',
      });
      res.status(201).json({ order });
      return;
    }

    if (rail === 'bank_transfer') {
      const order = await phase711Repo.createPaymentOrder(userId, {
        organizationId: String(organizationId),
        rail: 'bank_transfer',
        planOrPack: pack.label,
        creditsToGrant: totalCredits,
        amount,
        currency: safeCurrency,
        referenceCode,
        status: readiness.bankTransferConfigured ? 'pending_admin_verification' : 'pending_gateway_setup',
        statusNotes: readiness.bankTransferConfigured
          ? `Indiquez la référence ${referenceCode} sur votre virement puis validez la réception.`
          : 'Coordonnées de virement bancaire en cours d’activation.',
      });
      res.status(201).json({ order });
      return;
    }

    // FeexPay rail
    if (!readiness.feexpayConfigured) {
      const order = await phase711Repo.createPaymentOrder(userId, {
        organizationId: String(organizationId),
        rail: 'feexpay',
        planOrPack: pack.label,
        creditsToGrant: totalCredits,
        amount,
        currency: safeCurrency,
        referenceCode,
        status: 'pending_gateway_setup',
        statusNotes: 'Paiement mobile et carte en cours d’activation sur ce compte.',
      });
      res.status(201).json({ order });
      return;
    }

    const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
    const init = await initiateFeexPayPayment({
      amount,
      currency: safeCurrency,
      referenceCode,
      description: pack.label,
      callbackUrl: `${appUrl}/api/phase711/payments/feexpay-webhook`,
    });

    const order = await phase711Repo.createPaymentOrder(userId, {
      organizationId: String(organizationId),
      rail: 'feexpay',
      planOrPack: pack.label,
      creditsToGrant: totalCredits,
      amount,
      currency: safeCurrency,
      referenceCode,
      gatewayTransactionId: init.transactionId || null,
      status: init.ok ? 'awaiting_verification' : 'failed',
      statusNotes: init.ok
        ? 'Paiement FeexPay initialisé ; crédits accordés uniquement après confirmation webhook.'
        : init.error || 'Échec initialisation FeexPay.',
    });

    res.status(init.ok ? 201 : 502).json({ order, paymentUrl: init.paymentUrl });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création paiement.' });
  }
});

router.post(
  '/phase711/payments/:id/confirm-admin',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const { organizationId } = req.body || {};
      if (!organizationId) {
        res.status(400).json({ error: 'organizationId requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      await repository.assertAdminAuthority(userId, String(organizationId));

      const order = await phase711Repo.findPaymentOrder(String(organizationId), req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Commande introuvable.' });
        return;
      }
      if (order.status === 'confirmed') {
        res.json({ order, alreadyConfirmed: true });
        return;
      }
      if (order.status === 'pending_gateway_setup') {
        res.status(400).json({
          error: 'Impossible de valider : ce mode de règlement n’est pas encore activé.',
        });
        return;
      }

      const confirmed = await phase711Repo.markPaymentConfirmed(
        order.id,
        `Réception vérifiée par administrateur (${userId})`,
      );
      if (!confirmed) {
        res.json({ order, alreadyConfirmed: true });
        return;
      }
      if (order.creditsToGrant > 0 && !order.planOrPack.startsWith('plan_upgrade:')) {
        await repository.meterCredits(
          order.organizationId,
          'purchase',
          order.creditsToGrant,
          `Achat vérifié (${order.rail}) · ${order.referenceCode}`,
          `order:${order.referenceCode}`,
        );
      }
      if (order.planOrPack.startsWith('extra_slots:')) {
        const slots = Math.max(1, Number(order.planOrPack.split(':')[1] || 1));
        await repository.incrementExtraAgentSlots(userId, order.organizationId, slots);
      } else if (order.planOrPack.startsWith('plan_upgrade:')) {
        const planTier = order.planOrPack.slice('plan_upgrade:'.length).trim() as PlanTier;
        const spec = await adminPlatformStore.getPlanById(planTier);
        await repository.updateOrganizationPlan(
          userId,
          order.organizationId,
          spec.id as PlanTier,
          spec.monthlyIncludedCredits,
        );
      }
      await repository.recordAudit(order.organizationId, {
        actorType: 'human',
        actorId: userId,
        action: 'payment.verified_settled',
        targetType: 'payment_order',
        targetId: order.id,
        riskClass: 'E',
        decision: 'approved',
        metadata: { rail: order.rail, credits: order.creditsToGrant, ref: order.referenceCode },
      });
      const orgCtx = await adminPlatformStore.resolveOrganizationInvoiceContext(order.organizationId);
      const createdInvoice = await adminPlatformStore.createInvoice({
        organizationId: order.organizationId,
        organizationName: orgCtx.organizationName,
        customerEmail: req.authUser?.email || orgCtx.ownerEmail || undefined,
        paymentOrderId: order.id,
        type: 'invoice',
        description: `${order.planOrPack} (${order.referenceCode})`,
        subtotal: order.amount,
        taxRatePercent: orgCtx.taxRatePercent,
        taxName: orgCtx.taxName,
        currency: order.currency,
        status: 'paid',
      });
      void adminPlatformStore.sendInvoiceDuplicatePdfEmail(createdInvoice).catch(() => undefined);

      res.json({ order: confirmed, invoice: createdInvoice });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur validation paiement.' });
    }
  },
);

async function settleOrderFromVerifiedWebhook(order: any, railLabel: string) {
  const confirmed = await phase711Repo.markPaymentConfirmed(
    order.id,
    `Confirmé par webhook ${railLabel} vérifié`,
  );
  if (!confirmed) return;
  if (order.creditsToGrant > 0 && !order.planOrPack.startsWith('plan_upgrade:')) {
    await repository.meterCredits(
      order.organizationId,
      'purchase',
      order.creditsToGrant,
      `${railLabel} · ${order.referenceCode}`,
      `order:${order.referenceCode}`,
    );
  }
  if (order.planOrPack.startsWith('extra_slots:')) {
    const slots = Math.max(1, Number(order.planOrPack.split(':')[1] || 1));
    await repository.incrementExtraAgentSlots(`${railLabel}-webhook`, order.organizationId, slots);
  } else if (order.planOrPack.startsWith('plan_upgrade:')) {
    const planTier = order.planOrPack.slice('plan_upgrade:'.length).trim() as PlanTier;
    const spec = await adminPlatformStore.getPlanById(planTier);
    await repository.updateOrganizationPlan(
      `${railLabel}-webhook`,
      order.organizationId,
      spec.id as PlanTier,
      spec.monthlyIncludedCredits,
    );
  }
  const orgCtx = await adminPlatformStore.resolveOrganizationInvoiceContext(order.organizationId);
  const createdInvoice = await adminPlatformStore.createInvoice({
    organizationId: order.organizationId,
    organizationName: orgCtx.organizationName,
    customerEmail: orgCtx.ownerEmail || undefined,
    paymentOrderId: order.id,
    type: 'invoice',
    description: `${order.planOrPack} (${order.referenceCode})`,
    subtotal: order.amount,
    taxRatePercent: orgCtx.taxRatePercent,
    taxName: orgCtx.taxName,
    currency: order.currency,
    status: 'paid',
  });
  void adminPlatformStore.sendInvoiceDuplicatePdfEmail(createdInvoice).catch(() => undefined);
}

router.post('/phase711/payments/feexpay-webhook', async (req, res) => {
  try {
    const rawBuf = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const rawBody = rawBuf ? rawBuf.toString('utf8') : JSON.stringify(req.body || {});
    const sig = req.headers['x-feexpay-signature'] as string | undefined;
    if (!verifyFeexPayWebhookSignature(rawBody, sig)) {
      res.status(401).json({ error: 'Signature FeexPay invalide.' });
      return;
    }

    const { custom_id, status } = req.body || {};
    if (!custom_id) {
      res.status(400).json({ error: 'Référence manquante.' });
      return;
    }
    const order = await phase711Repo.findPaymentByReference(String(custom_id));
    if (!order) {
      res.status(404).json({ error: 'Commande inconnue.' });
      return;
    }

    if (status === 'SUCCESSFUL' && order.status !== 'confirmed') {
      await settleOrderFromVerifiedWebhook(order, 'FeexPay');
    }

    res.json({ received: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur webhook.' });
  }
});

router.post('/phase711/payments/webhook/:rail', async (req, res) => {
  try {
    const rail = String(req.params.rail || '').trim();
    const rawBuf = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const rawBody = rawBuf ? rawBuf.toString('utf8') : JSON.stringify(req.body || {});
    const sig =
      (req.headers['x-payment-signature'] as string | undefined) ||
      (req.headers['x-feexpay-signature'] as string | undefined) ||
      (req.headers['x-webhook-signature'] as string | undefined);
    if (!verifyUnifiedPaymentWebhookSignature(rawBody, sig)) {
      res.status(401).json({ error: 'Signature webhook de paiement invalide.' });
      return;
    }

    const referenceCode = String(req.body?.referenceCode || req.body?.custom_id || '').trim();
    const status = String(req.body?.status || '').toUpperCase();
    if (!referenceCode) {
      res.status(400).json({ error: 'referenceCode requis.' });
      return;
    }
    const order = await phase711Repo.findPaymentByReference(referenceCode);
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (['SUCCESSFUL', 'CONFIRMED', 'PAID', 'SETTLED'].includes(status) && order.status !== 'confirmed') {
      await settleOrderFromVerifiedWebhook(order, rail || order.rail);
    }
    res.json({ received: true, orderId: order.id, status: order.status });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur traitement webhook paiement.' });
  }
});

// ==================== PHASE 10: ENTERPRISE DIGITAL TWIN ====================

router.post('/phase711/twin/simulate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      name = 'Projection mensuelle',
      targetMissionVolume = 30,
      simulatedHeadcountDelta = 0,
      language = 'fr',
    } = req.body || {};

    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const userId = getActorId(req);
    const email = req.authUser?.email || 'session@locale.privee';
    const boot = await repository.getBootstrapData(userId, email, String(organizationId));

    const activeAgents = boot.agents.filter((a) => a.status === 'active').length;
    const effectiveAgents = Math.max(0, activeAgents + Number(simulatedHeadcountDelta || 0));

    // Real capacity from configured agent schedules
    let weeklyCapacityHours = 0;
    for (const ag of boot.agents.filter((a) => a.status === 'active')) {
      const sched = boot.schedules.find((s) => s.agentId === ag.id);
      const days = sched?.workDays?.length || 5;
      weeklyCapacityHours += days * 8;
    }
    weeklyCapacityHours += Number(simulatedHeadcountDelta || 0) * 40;
    weeklyCapacityHours = Math.max(0, weeklyCapacityHours);

    const safeVolume = Math.max(1, Math.min(10000, Number(targetMissionVolume) || 30));
    const projectedMonthlyCredits = Number((safeVolume * 1.25).toFixed(2));
    const walletCredits = boot.wallet.purchasedCredits + boot.wallet.monthlyIncludedCredits;
    const pendingApprovals = boot.missions.filter((m) => m.status === 'awaiting_approval').length;

    const aiAdvice = await simulateDigitalTwinWithUAIE({
      organizationId: String(organizationId),
      scenarioName: String(name).trim(),
      activeAgentsCount: effectiveAgents,
      weeklyCapacityHours,
      currentPendingMissions: pendingApprovals,
      walletCredits,
      targetMissionVolume: safeVolume,
      simulatedHeadcountDelta: Number(simulatedHeadcountDelta || 0),
      projectedMonthlyCredits,
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });

    const scenario = await phase711Repo.createTwinScenario({
      organizationId: String(organizationId),
      name: String(name).trim(),
      targetMissionVolume: safeVolume,
      simulatedHeadcountDelta: Number(simulatedHeadcountDelta || 0),
      projectedWeeklyHours: weeklyCapacityHours,
      projectedMonthlyCredits,
      advisorSummary: aiAdvice.advisorSummary,
      bottlenecks: aiAdvice.bottlenecks,
      directorDebate: aiAdvice.directorDebate,
    });

    res.status(201).json({ scenario });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur simulation Jumeau Numérique.' });
  }
});

// ==================== CUSTOMER INVOICES & SEALED PDF ====================

router.get('/phase711/invoices', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const all = await adminPlatformStore.listInvoices();
    res.json({ invoices: all.filter((inv) => inv.organizationId === orgId) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement factures.' });
  }
});

router.get('/phase711/invoices/:id/pdf', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const all = await adminPlatformStore.listInvoices();
    const invoice = all.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    if (invoice.organizationId !== orgId) {
      await repository.assertAdminAuthority(getActorId(req), orgId);
    }
    const pdfBuffer = await adminPlatformStore.buildInvoicePdfBuffer(invoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="facture-${invoice.invoiceNumber.replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf"`,
    );
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Impossible de générer le PDF de facture.' });
  }
});

// ==================== PAYMENT PROOF UPLOAD (R2) ====================

router.post(
  '/phase711/payments/:id/upload-proof',
  verifySupabaseAuth,
  proofUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      if (!isR2Configured()) {
        res.status(503).json({
          error: 'Le coffre sécurisé est momentanément indisponible pour recevoir le justificatif.',
        });
        return;
      }
      const userId = getActorId(req);
      const { organizationId } = req.body || {};
      if (!organizationId || !req.file) {
        res.status(400).json({ error: 'Organisation et justificatif requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      const order = await phase711Repo.findPaymentOrder(String(organizationId), req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Commande introuvable.' });
        return;
      }
      const uploaded = await uploadBufferToR2({
        organizationId: String(organizationId),
        category: 'pdf',
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        buffer: req.file.buffer,
      });
      const asset = await repository.registerAsset(userId, {
        organizationId: String(organizationId),
        category: 'pdf',
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: uploaded.sizeBytes,
        r2Bucket: uploaded.r2Bucket,
        r2ObjectKey: uploaded.r2ObjectKey,
        sha256Checksum: uploaded.sha256Checksum,
        visibility: 'private',
      });
      await phase711Repo.attachPaymentProof(String(organizationId), order.id, asset.id);
      res.status(201).json({ asset });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur envoi preuve de virement.' });
    }
  },
);

// ==================== SUBSCRIPTION PLANS & QUOTAS ====================

router.get('/phase711/plans', async (_req, res) => {
  const plans = await adminPlatformStore.listPlans(false);
  res.json({ plans: plans.length > 0 ? plans : PLAN_CATALOG });
});

router.post('/phase711/plans/upgrade', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, planTier } = req.body || {};
    if (!organizationId || !planTier) {
      res.status(400).json({ error: 'Organisation et forfait requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    await repository.assertAdminAuthority(userId, String(organizationId));
    const dynamicPlan = await adminPlatformStore.getPlanById(String(planTier));
    const spec = dynamicPlan || getPlanSpec(planTier as PlanTier);
    const organization = await repository.updateOrganizationPlan(
      userId,
      String(organizationId),
      spec.id as PlanTier,
      spec.monthlyIncludedCredits,
    );
    res.json({ organization, plan: spec });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur changement de forfait.' });
  }
});

// ==================== BYOM MULTI-PROVIDER (EXTERNAL ONLY — NO GEMINI KEY UI) ====================

router.get('/phase711/byom', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const configs = await listByomConfigs(orgId);
    res.json({ configs });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du chargement des moteurs externes.' });
  }
});

router.post('/phase711/byom', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, provider, label, modelName, endpointUrl, apiKey, isDefault } = req.body || {};
    const allowed: ByomProvider[] = ['openai', 'anthropic', 'mistral', 'ollama_compatible'];
    if (!organizationId || !allowed.includes(provider) || !label || !modelName) {
      res.status(400).json({
        error: 'Fournisseur externe valide, nom et modèle requis.',
      });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const config = await saveByomConfig({
      organizationId: String(organizationId),
      provider,
      label: String(label).trim(),
      modelName: String(modelName).trim(),
      endpointUrl: endpointUrl ? String(endpointUrl).trim() : undefined,
      apiKey: apiKey ? String(apiKey) : undefined,
      isDefault: Boolean(isDefault),
    });
    res.status(201).json({ config });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors de la configuration du moteur externe.' });
  }
});

router.post('/phase711/byom/:id/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const result = await testByomConfig(String(organizationId), req.params.id);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du test du moteur externe.' });
  }
});

// ==================== SELF-EXPANSION ENGINE ====================

router.get('/phase711/expansion', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({ proposals: previewExpansion.filter((p) => p.organizationId === orgId) });
      return;
    }
    const { data, error } = await admin
      .from('agent_expansion_proposals')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error && isMissingSchemaTableError(error)) {
      res.json({ proposals: previewExpansion.filter((p) => p.organizationId === orgId) });
      return;
    }
    res.json({
      proposals: (data || []).map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        proposalType: r.proposal_type,
        title: r.title,
        rationale: r.rationale,
        proposedPayload: r.proposed_payload || {},
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement propositions.' });
  }
});

router.post('/phase711/expansion/propose', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const email = req.authUser?.email || 'session@locale.privee';
    const { organizationId, language = 'fr' } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const boot = await repository.getBootstrapData(userId, email, String(organizationId));
    const context = `Secteur : ${boot.activeOrganization.sector}. Agents actuels (${boot.agents.length}) : ${boot.agents
      .map((a) => `${a.name} (${a.roleTitle})`)
      .join(', ') || 'Aucun'}. Missions récentes : ${boot.missions.slice(0, 6).map((m) => m.title).join(', ') || 'Aucune'}.`;

    const aiRes = await generateUnifiedAiTextOrJson({
      organizationId: String(organizationId),
      includeOrgMemory: true,
      prompt: `Langue : ${language}\n${context}`,
      systemInstruction:
        'Analyse les lacunes de cette équipe IA et propose exactement 2 améliorations concrètes (un nouveau métier manquant ou une nouvelle compétence critique) sous forme JSON (tableau d’objets {proposalType, title, rationale, domain, description}). Toute création reste en attente de validation humaine.',
      jsonMode: true,
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            proposalType: { type: Type.STRING },
            title: { type: Type.STRING },
            rationale: { type: Type.STRING },
            domain: { type: Type.STRING },
            description: { type: Type.STRING },
          },
          required: ['proposalType', 'title', 'rationale', 'domain', 'description'],
        },
      },
    });
    const parsedItems = parseJsonSafely<
      | Array<{ proposalType: string; title: string; rationale: string; domain: string; description: string }>
      | { proposals?: Array<{ proposalType: string; title: string; rationale: string; domain: string; description: string }> }
    >(aiRes.text, []);
    const items = Array.isArray(parsedItems)
      ? parsedItems
      : Array.isArray(parsedItems?.proposals)
        ? parsedItems.proposals
        : [];

    const created: ExpansionProposal[] = [];
    const admin = getSupabaseAdmin();
    for (const item of items.slice(0, 2)) {
      const pType = ['new_role', 'new_skill', 'workflow_optimization'].includes(item.proposalType)
        ? (item.proposalType as ExpansionProposal['proposalType'])
        : 'new_role';
      const record: ExpansionProposal = {
        id: crypto.randomUUID(),
        organizationId: String(organizationId),
        proposalType: pType,
        title: item.title,
        rationale: item.rationale,
        proposedPayload: { domain: item.domain, description: item.description },
        status: 'pending_approval',
        createdAt: new Date().toISOString(),
      };
      if (admin) {
        const { error } = await admin.from('agent_expansion_proposals').insert({
          id: record.id,
          organization_id: record.organizationId,
          proposal_type: record.proposalType,
          title: record.title,
          rationale: record.rationale,
          proposed_payload: record.proposedPayload,
          status: record.status,
        });
        if (error && isMissingSchemaTableError(error)) {
          previewExpansion.unshift(record);
        }
      } else {
        previewExpansion.unshift(record);
      }
      created.push(record);
    }

    res.status(201).json({ proposals: created });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur analyse auto-expansion.' });
  }
});

router.post('/phase711/expansion/:id/resolve', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, decision } = req.body || {};
    if (!organizationId || !['approved', 'rejected'].includes(decision)) {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    let proposal: ExpansionProposal | undefined;
    const admin = getSupabaseAdmin();
    if (!admin) {
      proposal = previewExpansion.find((p) => p.id === req.params.id && p.organizationId === organizationId);
      if (proposal) proposal.status = decision;
    } else {
      const { data, error } = await admin
        .from('agent_expansion_proposals')
        .update({ status: decision })
        .eq('id', req.params.id)
        .eq('organization_id', String(organizationId))
        .select('*')
        .single();
      if (error && isMissingSchemaTableError(error)) {
        proposal = previewExpansion.find((p) => p.id === req.params.id && p.organizationId === organizationId);
        if (proposal) proposal.status = decision;
      } else if (data) {
        proposal = {
          id: data.id,
          organizationId: data.organization_id,
          proposalType: data.proposal_type,
          title: data.title,
          rationale: data.rationale,
          proposedPayload: data.proposed_payload || {},
          status: data.status,
          createdAt: data.created_at,
        };
      }
    }

    if (!proposal) {
      res.status(404).json({ error: 'Proposition introuvable.' });
      return;
    }

    if (decision === 'approved') {
      const payload = (proposal.proposedPayload || {}) as Record<string, unknown>;
      const domain = String(payload.domain || 'Polyvalent');
      const description = String(payload.description || proposal.rationale);
      const toList = (val: unknown, fallback: string[]): string[] =>
        Array.isArray(val) && val.length > 0 ? val.map((x) => String(x)).filter(Boolean) : fallback;
      await repository.saveProfession(userId, String(organizationId), {
        organizationId: String(organizationId),
        title: proposal.title,
        domain,
        category: 'Auto-Expansion validée',
        description,
        isRegulated: Boolean(payload.isRegulated),
        guardrailPolicy: typeof payload.guardrailPolicy === 'string' ? payload.guardrailPolicy : null,
        responsibilities: toList(payload.responsibilities, [description]),
        tasks: toList(payload.tasks, [
          `Analyser le besoin métier sur ${domain}`,
          `Produire et vérifier les livrables de ${proposal.title}`,
          'Rendre compte au superviseur dans Agent Desk',
        ]),
        skillsRequired: toList(payload.skillsRequired, [proposal.title, domain]),
        toolsRequired: toList(payload.toolsRequired, ['Agent Desk', 'Grand RAG Entreprise']),
        softwareRequired: toList(payload.softwareRequired, ['Suite Bureautique', 'Connecteurs Métiers']),
        defaultPermissions: toList(payload.defaultPermissions, ['Lecture & Brouillon (A/B)']),
        expectedDeliverables: toList(payload.expectedDeliverables, [
          `Rapport structuré ${proposal.title}`,
          'Synthèse exécutive scellée PDF',
        ]),
        workMethods: toList(payload.workMethods, [
          'Respect strict des clauses du Grand RAG',
          'Validation humaine avant action critique',
        ]),
        visibility: 'private',
      });
    }

    res.json({ proposal });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur validation auto-expansion.' });
  }
});

// ==================== SUPPORT TICKETS & ADMIN BACK-OFFICE ====================

router.get('/phase711/support', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const helpArticles = await adminPlatformStore.listHelpArticles(true);
    const admin = getSupabaseAdmin();
    if (!admin) {
      const enriched = await adminPlatformStore.enrichTicketsWithReplies(
        previewTickets.filter((t) => t.organizationId === orgId),
      );
      res.json({ tickets: enriched, helpArticles });
      return;
    }
    const { data, error } = await admin
      .from('support_tickets')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(40);
    if (error && isMissingSchemaTableError(error)) {
      const enriched = await adminPlatformStore.enrichTicketsWithReplies(
        previewTickets.filter((t) => t.organizationId === orgId),
      );
      res.json({ tickets: enriched, helpArticles });
      return;
    }
    const mapped: SupportTicket[] = (data || []).map((r) => ({
      id: r.id,
      organizationId: r.organization_id,
      subject: r.subject,
      category: r.category,
      priority: r.priority,
      description: r.description,
      status: r.status,
      adminResponse: r.admin_response,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
    const enriched = await adminPlatformStore.enrichTicketsWithReplies(mapped);
    res.json({ tickets: enriched, helpArticles });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement tickets support.' });
  }
});

router.post('/phase711/support/:id/user-reply', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, content } = req.body || {};
    if (!organizationId || !content || !String(content).trim()) {
      res.status(400).json({ error: 'Message requis.' });
      return;
    }
    const orgId = String(organizationId);
    await ensureAccess(req, orgId);

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: ticketRow, error: ticketErr } = await admin
        .from('support_tickets')
        .select('id, organization_id')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!ticketErr && (!ticketRow || String(ticketRow.organization_id) !== orgId)) {
        res.status(403).json({ error: 'Ticket introuvable ou accès non autorisé pour cette organisation.' });
        return;
      }
    }

    const reply = await adminPlatformStore.addTicketReply({
      ticketId: req.params.id,
      authorName: req.authUser?.email || 'Client',
      authorRole: 'user',
      content: String(content),
      nextStatus: 'open',
    });
    res.status(201).json({ reply });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur envoi message.' });
  }
});

router.post('/phase711/support', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, subject, category = 'general', priority = 'normal', description } = req.body || {};
    if (!organizationId || !subject || !description) {
      res.status(400).json({ error: 'Sujet et description requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: crypto.randomUUID(),
      organizationId: String(organizationId),
      subject: String(subject).trim(),
      category: ['general', 'billing', 'security', 'technical', 'education'].includes(category)
        ? category
        : 'general',
      priority: ['low', 'normal', 'high', 'urgent'].includes(priority) ? priority : 'normal',
      description: String(description).trim(),
      status: 'open',
      adminResponse: null,
      createdAt: now,
      updatedAt: now,
    };
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('support_tickets').insert({
        id: ticket.id,
        organization_id: ticket.organizationId,
        created_by: userId === 'preview-user' ? null : userId,
        subject: ticket.subject,
        category: ticket.category,
        priority: ticket.priority,
        description: ticket.description,
        status: ticket.status,
      });
      if (error && isMissingSchemaTableError(error)) {
        previewTickets.unshift(ticket);
      }
    } else {
      previewTickets.unshift(ticket);
    }
    res.status(201).json({ ticket });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création ticket support.' });
  }
});

router.post('/phase711/support/:id/respond', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, status = 'resolved', adminResponse } = req.body || {};
    if (!organizationId || !adminResponse) {
      res.status(400).json({ error: 'Réponse administrateur requise.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    await repository.assertAdminAuthority(userId, String(organizationId));
    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();
    if (!admin) {
      const idx = previewTickets.findIndex((t) => t.id === req.params.id && t.organizationId === organizationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Ticket introuvable.' });
        return;
      }
      previewTickets[idx] = {
        ...previewTickets[idx],
        status: ['open', 'in_progress', 'resolved', 'closed'].includes(status) ? status : 'resolved',
        adminResponse: String(adminResponse),
        updatedAt: now,
      };
      res.json({ ticket: previewTickets[idx] });
      return;
    }
    const { data, error } = await admin
      .from('support_tickets')
      .update({
        status: ['open', 'in_progress', 'resolved', 'closed'].includes(status) ? status : 'resolved',
        admin_response: String(adminResponse),
        updated_at: now,
      })
      .eq('id', req.params.id)
      .eq('organization_id', String(organizationId))
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) {
      const idx = previewTickets.findIndex((t) => t.id === req.params.id && t.organizationId === organizationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Ticket introuvable.' });
        return;
      }
      previewTickets[idx] = {
        ...previewTickets[idx],
        status: ['open', 'in_progress', 'resolved', 'closed'].includes(status) ? status : 'resolved',
        adminResponse: String(adminResponse),
        updatedAt: now,
      };
      res.json({ ticket: previewTickets[idx] });
      return;
    }
    if (error || !data) throw new Error(error?.message || 'Ticket introuvable.');
    res.json({
      ticket: {
        id: data.id,
        organizationId: data.organization_id,
        subject: data.subject,
        category: data.category,
        priority: data.priority,
        description: data.description,
        status: data.status,
        adminResponse: data.admin_response,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      },
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur réponse ticket.' });
  }
});

router.get('/phase711/admin/overview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await repository.assertAdminAuthority(userId, orgId);
    const p711 = await phase711Repo.getState(orgId);
    const admin = getSupabaseAdmin();
    let tickets = previewTickets.filter((t) => t.organizationId === orgId);
    if (admin) {
      const { data, error } = await admin
        .from('support_tickets')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });
      if (!error && data) {
        tickets = data.map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          subject: r.subject,
          category: r.category,
          priority: r.priority,
          description: r.description,
          status: r.status,
          adminResponse: r.admin_response,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    }
    res.json({
      pendingResources: p711.sharedResources.filter((r) => r.moderationStatus === 'pending_review'),
      pendingPayments: p711.paymentOrders.filter((o) => o.status !== 'confirmed'),
      tickets,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès Back-Office réservé aux administrateurs.' });
  }
});

export default router;
