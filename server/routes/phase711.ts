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
  type SupportTicketAttachment,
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
  getFeexPayPaymentStatus,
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
import {
  createSignedReadUrlR2,
  isR2Configured,
  sanitizeObjectFilename,
  uploadBufferToR2,
} from '../services/r2.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';
import { buildUserFreeAvailabilityStatus } from '../services/freeAiPoolStore.ts';
import { TARGETED_MODEL_CREDIT_PACKS } from '../../src/shared/freeAiPoolCatalog.ts';
import {
  triggerFreeTierPhoneOtpRequest,
  verifyFreeTierPhoneOtpChallenge,
} from '../services/antiAbuseEngine.ts';
import { listPublicActiveAiModels } from '../services/adminAiCatalogStore.ts';
import { computeModelMissionEconomics } from '../../src/shared/aiModelsCatalog.ts';

const MAX_TICKET_IMAGE_BYTES = 90 * 1024; // 90 Ko max strict
const proofUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const ticketImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_TICKET_IMAGE_BYTES, files: 1 },
});
const previewExpansion: ExpansionProposal[] = [];

function detectRasterImageMime(buffer: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | null {
  if (!buffer || buffer.byteLength < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // GIF: GIF87a / GIF89a
  const gifHeader = buffer.subarray(0, 6).toString('ascii');
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
    return 'image/gif';
  }
  return null;
}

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
      feexpayInfo: effectiveGateway.feexpayInfo,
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
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        'sharedNetworkEnabled',
        'Le partage sur le réseau inter-entreprises est désactivé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Réseau partagé désactivé par votre forfait.' });
      return;
    }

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
      subRail = 'mobile_money',
      itemType = 'pack',
      packId,
      planTier,
      invoiceId,
      modelCatalogId,
      creditsAmount,
      currency = 'XOF',
      cryptoNetwork,
      cryptoTxHash,
      phoneNumber,
      countryCode,
      operator,
      customerName,
      customerEmail,
    } = req.body || {};

    if (!organizationId || !rail) {
      res.status(400).json({ error: 'Organisation et moyen de paiement requis.' });
      return;
    }
    const allowedRails: PaymentRail[] = ['feexpay', 'bank_transfer', 'crypto'];
    if (!allowedRails.includes(rail)) {
      res.status(400).json({ error: 'Moyen de paiement non pris en charge.' });
      return;
    }

    await ensureAccess(req, String(organizationId));
    const effectiveGateway = await adminPlatformStore.getEffectiveTreasuryAndReadiness();
    const readiness = effectiveGateway.readiness;
    const safeCurrency = String(currency || 'XOF').toUpperCase();

    let planOrPackLabel = 'Crédits Plateforme';
    let totalCredits = 0;
    let amount = 0;

    if (itemType === 'plan' && planTier) {
      const dynamicPlan = await adminPlatformStore.getPlanById(String(planTier));
      const spec = dynamicPlan || getPlanSpec(planTier as PlanTier);
      planOrPackLabel = `plan_upgrade:${spec.id}`;
      totalCredits = spec.monthlyIncludedCredits || 0;
      if (safeCurrency === 'EUR') {
        amount = Number(spec.monthlyPriceEur || 29);
      } else if (safeCurrency === 'USD') {
        amount = Number(spec.monthlyPriceUsd || 32);
      } else {
        amount = Number(spec.monthlyPriceXof || 19000);
      }
    } else if (itemType === 'micro_pass') {
      const cfg = await adminPlatformStore.getEconomyConfig();
      if (!cfg.microPassEnabled) {
        res.status(403).json({ error: 'Le Micro-Pass temporaire est actuellement désactivé par l’administrateur.' });
        return;
      }
      planOrPackLabel = `micro_pass:${cfg.microPassDurationHours}h`;
      totalCredits = Number(cfg.microPassCreditsGranted || 0);
      if (safeCurrency === 'EUR') {
        amount = Number(cfg.microPassPriceEur || 2);
      } else if (safeCurrency === 'USD') {
        amount = Number(((cfg.microPassPriceEur || 2) * 1.1).toFixed(2));
      } else {
        amount = Number(cfg.microPassPriceXof || 1500);
      }
    } else if (itemType === 'revenue_hunter_addon') {
      const cfg = await adminPlatformStore.getEconomyConfig();
      if (cfg.revenueHunterAddonEnabled === false) {
        res.status(403).json({ error: 'L’option autonome Agent Chasseur de Clients est actuellement désactivée par l’administrateur.' });
        return;
      }
      const days = Math.max(1, Number(cfg.revenueHunterAddonDurationDays || 30));
      planOrPackLabel = `revenue_hunter_addon:${days}d`;
      totalCredits = 0;
      const eurPrice = Number(cfg.revenueHunterAddonPriceEur || 15);
      if (safeCurrency === 'EUR') {
        amount = eurPrice;
      } else if (safeCurrency === 'USD') {
        amount = Number((eurPrice * 1.09).toFixed(2));
      } else {
        amount = Number(cfg.revenueHunterAddonPriceXof || 9500);
      }
    } else if (itemType === 'model_credits') {
      const targetModelId = String(modelCatalogId || '').trim();
      const activeModels = await listPublicActiveAiModels();
      const modelSpec = activeModels.find((m) => m.id === targetModelId || m.modelId === targetModelId);
      if (!modelSpec) {
        res.status(404).json({ error: 'Modèle IA introuvable ou inactif pour cet achat ciblé.' });
        return;
      }
      const credits = Math.round(Number(creditsAmount || 0));
      if (!Number.isFinite(credits) || credits < 1 || credits > 10000) {
        res.status(400).json({ error: 'Nombre de crédits ciblés invalide (1 à 10 000).' });
        return;
      }
      const matchedPack = TARGETED_MODEL_CREDIT_PACKS.find((p) => p.credits === credits);
      const discountPercent = matchedPack ? matchedPack.discountPercent : 0;
      const eurPerCredit = Math.max(0.01, Number(modelSpec.eurPerCredit || 0.04));
      const baseEur = Math.max(0.5, Number((credits * eurPerCredit * (1 - discountPercent / 100)).toFixed(2)));
      planOrPackLabel = `model_credits:${modelSpec.id}:${credits}`;
      totalCredits = credits;
      if (safeCurrency === 'EUR') {
        amount = baseEur;
      } else if (safeCurrency === 'USD') {
        amount = Number((baseEur * 1.09).toFixed(2));
      } else {
        amount = Math.max(500, Math.round(baseEur * 655.957));
      }
    } else if (itemType === 'invoice' && invoiceId) {
      const inv = await adminPlatformStore.getInvoiceById(String(invoiceId));
      if (!inv) {
        res.status(404).json({ error: 'Facture introuvable.' });
        return;
      }
      planOrPackLabel = `Facture ${inv.invoiceNumber || inv.id}`;
      totalCredits = 0;
      amount = Number(inv.totalAmount || inv.subtotal || 10);
    } else {
      // Default: Credit Pack
      const targetPackId = String(packId || 'pack_250');
      const dynamicPacks = await adminPlatformStore.listCreditPacks(false);
      const pack =
        dynamicPacks.find((p) => p.id === targetPackId) ||
        CREDIT_PACKS.find((p) => p.id === targetPackId) ||
        CREDIT_PACKS[0];
      planOrPackLabel = pack.label;
      totalCredits = Number(pack.credits || 0) + Number((pack as any).bonusCredits || 0);
      const computed = computePackPriceInCurrency(pack, safeCurrency);
      amount = computed.amount;
    }

    const referenceCode = `UWF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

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
        planOrPack: planOrPackLabel,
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
        planOrPack: planOrPackLabel,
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

    // FeexPay rail (Mobile Money or Card)
    const isCard = subRail === 'card';
    const subRailDesc = isCard
      ? 'FeexPay Carte Bancaire (Visa/Mastercard)'
      : `FeexPay Mobile Money${operator ? ` (${operator})` : ''}`;

    if (!readiness.feexpayConfigured) {
      const order = await phase711Repo.createPaymentOrder(userId, {
        organizationId: String(organizationId),
        rail: 'feexpay',
        planOrPack: planOrPackLabel,
        creditsToGrant: totalCredits,
        amount,
        currency: safeCurrency,
        referenceCode,
        status: 'pending_gateway_setup',
        statusNotes: `Passerelle ${subRailDesc} en cours de configuration. Enregistrez votre Shop ID et Clé API FeexPay dans l’administration.`,
      });
      res.status(201).json({
        order,
        feexpayConfigured: false,
        subRail,
        message: 'Passerelle FeexPay en attente de configuration administrateur.',
      });
      return;
    }

    const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
    const init = await initiateFeexPayPayment({
      amount,
      currency: safeCurrency,
      referenceCode,
      description: `${planOrPackLabel} (${referenceCode})`,
      callbackUrl: `${appUrl}/api/phase711/payments/feexpay-webhook`,
      paymentType: isCard ? 'card' : 'mobile_money',
      phoneNumber: phoneNumber ? String(phoneNumber) : undefined,
      customerName: customerName ? String(customerName) : req.authUser?.email || 'Client Workforce',
      customerEmail: customerEmail ? String(customerEmail) : req.authUser?.email,
      returnUrl: `${appUrl}/?section=payments&payment_ref=${encodeURIComponent(referenceCode)}&feexpay=success`,
      cancelUrl: `${appUrl}/?section=payments&payment_ref=${encodeURIComponent(referenceCode)}&feexpay=cancel`,
      apiKey: effectiveGateway.credentials?.effectiveFeexpayKey,
      shopId: effectiveGateway.credentials?.effectiveFeexpayShop,
    });

    const order = await phase711Repo.createPaymentOrder(userId, {
      organizationId: String(organizationId),
      rail: 'feexpay',
      planOrPack: planOrPackLabel,
      creditsToGrant: totalCredits,
      amount,
      currency: safeCurrency,
      referenceCode,
      gatewayTransactionId: init.transactionId || null,
      status: init.ok ? 'awaiting_verification' : 'failed',
      statusNotes: init.ok
        ? isCard
          ? 'Paiement carte FeexPay initialisé ; redirection vers le formulaire sécurisé.'
          : 'Paiement FeexPay Mobile Money initialisé ; composez votre code PIN sur votre mobile.'
        : init.error || 'Échec initialisation FeexPay.',
    });

    res.status(init.ok ? 201 : 502).json({
      order,
      paymentUrl: init.paymentUrl,
      transactionId: init.transactionId,
      subRail,
      isSandbox: init.isSandbox,
      status: init.status,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création paiement.' });
  }
});

router.get(
  '/phase711/payments/feexpay-status/:referenceCode',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const reference = String(req.params.referenceCode || '').trim();
      if (!reference) {
        res.status(400).json({ error: 'Référence requise.' });
        return;
      }
      const order = await phase711Repo.findPaymentByReference(reference);
      if (!order) {
        res.status(404).json({ error: 'Commande introuvable.' });
        return;
      }
      await ensureAccess(req, order.organizationId);

      const effectiveGateway = await adminPlatformStore.getEffectiveTreasuryAndReadiness();
      const check = await getFeexPayPaymentStatus(
        order.gatewayTransactionId || order.referenceCode,
        {
          apiKey: effectiveGateway.credentials?.effectiveFeexpayKey,
          shopId: effectiveGateway.credentials?.effectiveFeexpayShop,
        },
      );

      if (check.status === 'SUCCESSFUL' && order.status !== 'confirmed') {
        await settleOrderFromVerifiedWebhook(order, 'FeexPay v2 Status API');
        order.status = 'confirmed';
      }

      res.json({
        ok: true,
        orderId: order.id,
        referenceCode: order.referenceCode,
        orderStatus: order.status,
        feexpayStatus: check.status,
        rawStatus: check.rawStatus,
        message: check.message,
        confirmed: order.status === 'confirmed',
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur vérification statut FeexPay.' });
    }
  },
);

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
      if (
        order.creditsToGrant > 0 &&
        !order.planOrPack.startsWith('plan_upgrade:') &&
        !order.planOrPack.startsWith('model_credits:')
      ) {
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
      } else if (order.planOrPack.startsWith('micro_pass:')) {
        await adminPlatformStore.activateMicroPass(order.organizationId);
      } else if (order.planOrPack.startsWith('revenue_hunter_addon:')) {
        const rawDays = Number(order.planOrPack.slice('revenue_hunter_addon:'.length).replace(/d$/i, ''));
        await adminPlatformStore.activateRevenueHunterAddon(
          order.organizationId,
          Number.isFinite(rawDays) && rawDays > 0 ? rawDays : undefined,
        );
      } else if (order.planOrPack.startsWith('model_credits:')) {
        const [, rawModelId = '', rawCredits = '0'] = order.planOrPack.split(':');
        const credits = Math.max(1, Number(rawCredits || order.creditsToGrant || 0));
        const activeModels = await listPublicActiveAiModels();
        const spec = activeModels.find((m) => m.id === rawModelId || m.modelId === rawModelId);
        await adminPlatformStore.grantModelTargetedCredits(
          order.organizationId,
          {
            modelCatalogId: spec?.id || rawModelId,
            modelId: spec?.modelId || rawModelId,
            displayName: spec?.displayName || rawModelId,
            provider: spec?.provider || 'deepseek',
          },
          credits,
        );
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
  if (
    order.creditsToGrant > 0 &&
    !order.planOrPack.startsWith('plan_upgrade:') &&
    !order.planOrPack.startsWith('model_credits:')
  ) {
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
  } else if (order.planOrPack.startsWith('micro_pass:')) {
    await adminPlatformStore.activateMicroPass(order.organizationId);
  } else if (order.planOrPack.startsWith('revenue_hunter_addon:')) {
    const rawDays = Number(order.planOrPack.slice('revenue_hunter_addon:'.length).replace(/d$/i, ''));
    await adminPlatformStore.activateRevenueHunterAddon(
      order.organizationId,
      Number.isFinite(rawDays) && rawDays > 0 ? rawDays : undefined,
    );
  } else if (order.planOrPack.startsWith('model_credits:')) {
    const [, rawModelId = '', rawCredits = '0'] = order.planOrPack.split(':');
    const credits = Math.max(1, Number(rawCredits || order.creditsToGrant || 0));
    const activeModels = await listPublicActiveAiModels();
    const spec = activeModels.find((m) => m.id === rawModelId || m.modelId === rawModelId);
    await adminPlatformStore.grantModelTargetedCredits(
      order.organizationId,
      {
        modelCatalogId: spec?.id || rawModelId,
        modelId: spec?.modelId || rawModelId,
        displayName: spec?.displayName || rawModelId,
        provider: spec?.provider || 'deepseek',
      },
      credits,
    );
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
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        'digitalTwinAllowed',
        'Le Jumeau Numérique d’entreprise n’est pas inclus dans votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Jumeau Numérique désactivé par votre forfait.' });
      return;
    }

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
  const [plans, economyConfig] = await Promise.all([
    adminPlatformStore.listPlans(false),
    adminPlatformStore.getEconomyConfig().catch(() => null),
  ]);
  res.json({ plans: plans.length > 0 ? plans : PLAN_CATALOG, economyConfig });
});

router.get('/phase711/free-availability', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const [runtime, activeModels] = await Promise.all([
      adminPlatformStore.getOrganizationPlanRuntime(orgId),
      listPublicActiveAiModels(),
    ]);
    const status = await buildUserFreeAvailabilityStatus({
      organizationId: orgId,
      planTier: runtime.planTier,
      microPassActive: runtime.microPassActive,
      microPassExpiresAt: runtime.microPassExpiresAt,
      dailyUsed: runtime.dailyUsed,
      modelCreditBalances: runtime.modelCreditBalances || [],
    });
    const eligibleModels = activeModels.map((m) => {
      const economics = computeModelMissionEconomics(m, 40);
      return {
        id: m.id,
        modelId: m.modelId,
        displayName: m.displayName,
        provider: m.provider,
        providerLabel: m.providerLabel,
        priorityTier: m.priorityTier,
        strengthsSummary: m.strengthsSummary,
        eurPerCredit: m.eurPerCredit,
        creditsPerMission: economics.creditsPerMission,
        clientPricePerMissionEur: economics.clientPricePerMissionEur,
      };
    });
    res.json({
      status,
      targetedPacks: TARGETED_MODEL_CREDIT_PACKS,
      eligibleModels,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement disponibilité serveur.' });
  }
});

router.post('/phase711/free-tier/phone-otp/request', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, phoneNumber } = req.body || {};
    if (!organizationId || !phoneNumber) {
      res.status(400).json({ error: 'organizationId et numéro mobile international requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    const result = await triggerFreeTierPhoneOtpRequest({
      organizationId: orgId,
      userId,
      phoneNumber: String(phoneNumber),
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’envoyer le code SMS Twilio.' });
  }
});

router.post('/phase711/free-tier/phone-otp/verify', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, challengeId, code, phoneNumber } = req.body || {};
    if (!organizationId || !challengeId || !code) {
      res.status(400).json({ error: 'organizationId, challengeId et code SMS requis.' });
      return;
    }
    const orgId = String(organizationId).trim();
    await ensureAccess(req, orgId);
    const result = await verifyFreeTierPhoneOtpChallenge({
      organizationId: orgId,
      challengeId: String(challengeId).trim(),
      code: String(code).trim(),
      phoneNumber: phoneNumber ? String(phoneNumber) : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Code SMS invalide ou expiré.' });
  }
});

router.post('/phase711/earned-credits/claim', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, bonusType } = req.body || {};
    if (!organizationId || !['email_verified', 'app_install', 'referral'].includes(String(bonusType))) {
      res.status(400).json({ error: 'Organisation et type de bonus valide requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const result = await adminPlatformStore.claimEarnedCreditBonus(
      String(organizationId),
      bonusType as 'email_verified' | 'app_install' | 'referral',
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de réclamer le bonus.' });
  }
});

router.post('/phase711/micro-pass/activate-free', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const cfg = await adminPlatformStore.getEconomyConfig();
    if (!cfg.microPassEnabled) {
      res.status(403).json({ error: 'Le Micro-Pass temporaire est désactivé.' });
      return;
    }
    if (cfg.microPassPriceEur > 0 || cfg.microPassPriceXof > 0) {
      res.status(402).json({ error: 'Ce Micro-Pass requiert un règlement préalable.' });
      return;
    }
    const record = await adminPlatformStore.activateMicroPass(String(organizationId));
    if (cfg.microPassCreditsGranted > 0) {
      await repository.meterCredits(
        String(organizationId),
        'purchase',
        cfg.microPassCreditsGranted,
        `Activation ${record.label}`,
        `micropass-free-${organizationId}-${Date.now()}`,
      );
    }
    res.json({ ok: true, microPass: record });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’activer le Micro-Pass.' });
  }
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
    const dynamicPlan = await adminPlatformStore.getPlanById(String(planTier));
    const spec = dynamicPlan || getPlanSpec(planTier as PlanTier);
    const isFreeTier =
      Number(spec.monthlyPriceEur || 0) <= 0 && Number(spec.monthlyPriceXof || 0) <= 0;
    if (isFreeTier) {
      await repository.assertOrgAdminAuthority(userId, String(organizationId));
    } else {
      await repository.assertAdminAuthority(userId, String(organizationId));
    }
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
    const rt = await adminPlatformStore.getOrganizationPlanRuntime(String(organizationId));
    if (!rt.entitlements.byomAllowed && !rt.economyConfig.allowFreeTierUserKeyOrLocal) {
      res.status(403).json({
        error: `Les moteurs IA externes (BYOM / Clé personnelle) ne sont pas activés sur votre forfait « ${rt.planSpec.name} ».`,
      });
      return;
    }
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

router.post(
  '/phase711/support/upload-image',
  verifySupabaseAuth,
  (req, res, next) => {
    ticketImageUpload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err?.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            error: 'Image trop volumineuse : la taille maximale autorisée est de 90 Ko après compression.',
          });
          return;
        }
        res.status(400).json({ error: err?.message || 'Erreur lors de la réception de l’image.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const organizationId = String(req.body?.organizationId || '').trim();
      const originalBytesRaw = Number(req.body?.originalBytes || 0);
      if (!organizationId || !req.file) {
        res.status(400).json({ error: 'Organisation et image compressée (≤ 90 Ko) requises.' });
        return;
      }
      await ensureAccess(req, organizationId);

      if (req.file.buffer.byteLength <= 0 || req.file.buffer.byteLength > MAX_TICKET_IMAGE_BYTES) {
        res.status(400).json({
          error: 'Image invalide ou supérieure à 90 Ko. La compression automatique est requise.',
        });
        return;
      }

      const detectedMime = detectRasterImageMime(req.file.buffer);
      if (!detectedMime) {
        res.status(400).json({
          error: 'Format d’image non autorisé. Utilisez uniquement PNG, JPEG, WebP ou GIF.',
        });
        return;
      }

      const safeFilename = sanitizeObjectFilename(req.file.originalname || 'capture-support.webp');
      const originalBytes =
        Number.isFinite(originalBytesRaw) && originalBytesRaw > 0
          ? Math.round(originalBytesRaw)
          : req.file.buffer.byteLength;

      if (isR2Configured()) {
        const uploaded = await uploadBufferToR2({
          organizationId,
          category: 'media',
          filename: safeFilename,
          mimeType: detectedMime,
          buffer: req.file.buffer,
        });
        const asset = await repository.registerAsset(userId, {
          organizationId,
          category: 'media',
          filename: safeFilename,
          mimeType: detectedMime,
          sizeBytes: uploaded.sizeBytes,
          r2Bucket: uploaded.r2Bucket,
          r2ObjectKey: uploaded.r2ObjectKey,
          sha256Checksum: uploaded.sha256Checksum,
          visibility: 'private',
        });
        const attachment: SupportTicketAttachment = {
          id: asset.id,
          filename: asset.filename,
          mimeType: detectedMime,
          sizeBytes: asset.sizeBytes,
          originalBytes,
          storageProvider: 'cloudflare_r2',
          r2ObjectKey: uploaded.r2ObjectKey,
        };
        res.status(201).json({ attachment, signedUrl: uploaded.signedUrl });
        return;
      }

      const previewId = crypto.randomUUID();
      adminPlatformStore.savePreviewTicketImage(organizationId, {
        id: previewId,
        filename: safeFilename,
        mimeType: detectedMime,
        buffer: req.file.buffer,
      });
      const attachment: SupportTicketAttachment = {
        id: previewId,
        filename: safeFilename,
        mimeType: detectedMime,
        sizeBytes: req.file.buffer.byteLength,
        originalBytes,
        storageProvider: 'memory_preview',
      };
      res.status(201).json({ attachment });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors du transfert de l’image vers Cloudflare.' });
    }
  },
);

router.get('/phase711/support/attachment/:assetId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const assetId = String(req.params.assetId || '').trim();
    const wantJson = String(req.query.format || '') === 'json';
    const wantDownload = String(req.query.download || '') === '1';
    if (!orgId || !assetId) {
      res.status(400).json({ error: 'organizationId et assetId requis.' });
      return;
    }

    let isPlatformAdmin = false;
    try {
      await ensureAccess(req, orgId);
    } catch (accessErr) {
      try {
        await repository.assertAdminAuthority(getActorId(req), orgId);
        isPlatformAdmin = true;
      } catch {
        throw accessErr;
      }
    }

    const previewBlob = adminPlatformStore.getPreviewTicketImage(orgId, assetId, isPlatformAdmin);
    if (previewBlob) {
      if (wantJson) {
        res.json({
          mode: 'binary',
          filename: previewBlob.filename,
          url: `/api/phase711/support/attachment/${encodeURIComponent(assetId)}?organizationId=${encodeURIComponent(orgId)}${wantDownload ? '&download=1' : ''}`,
        });
        return;
      }
      res.setHeader('Content-Type', previewBlob.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (wantDownload) {
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${sanitizeObjectFilename(previewBlob.filename)}"`,
        );
      }
      res.send(previewBlob.buffer);
      return;
    }

    const asset = await repository.findAsset(orgId, assetId);
    if (!asset || !asset.r2ObjectKey || !isR2Configured()) {
      res.status(404).json({ error: 'Image jointe introuvable ou coffre Cloudflare indisponible.' });
      return;
    }
    const signedUrl = await createSignedReadUrlR2(
      asset.r2ObjectKey,
      1800,
      wantDownload ? asset.filename : undefined,
      asset.r2Bucket,
    );
    if (wantJson) {
      res.json({ mode: 'signed_url', filename: asset.filename, signedUrl });
      return;
    }
    res.redirect(signedUrl);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès image refusé.' });
  }
});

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
        adminPlatformStore.listPreviewTickets(orgId),
      );
      res.json({ tickets: enriched, helpArticles });
      return;
    }
    const { data, error } = await admin
      .from('support_tickets')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(80);
    if (error && isMissingSchemaTableError(error)) {
      const enriched = await adminPlatformStore.enrichTicketsWithReplies(
        adminPlatformStore.listPreviewTickets(orgId),
      );
      res.json({ tickets: enriched, helpArticles });
      return;
    }
    const mapped: SupportTicket[] = (data || []).map((r: any) => ({
      id: r.id,
      organizationId: r.organization_id,
      subject: r.subject,
      category: r.category,
      professionTarget: r.profession_target || null,
      professionTargetType: r.profession_target_type || null,
      priority: r.priority,
      description: r.description,
      attachments: Array.isArray(r.attachments) ? r.attachments : [],
      isReadByAdmin: typeof r.is_read_by_admin === 'boolean' ? r.is_read_by_admin : undefined,
      isReadByUser: typeof r.is_read_by_user === 'boolean' ? r.is_read_by_user : undefined,
      creatorEmail: r.created_by_email || null,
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

router.post('/phase711/support/bulk-action', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ticketIds, action } = req.body || {};
    const orgId = String(organizationId || '').trim();
    if (!orgId || !Array.isArray(ticketIds) || ticketIds.length === 0) {
      res.status(400).json({ error: 'organizationId et liste de tickets requis.' });
      return;
    }
    await ensureAccess(req, orgId);

    const act = String(action || '');
    if (act === 'mark_read') {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'user',
        organizationId: orgId,
        isRead: true,
      });
      res.json(result);
      return;
    }
    if (act === 'mark_unread') {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'user',
        organizationId: orgId,
        isRead: false,
      });
      res.json(result);
      return;
    }
    if (act === 'close' || act === 'reopen') {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'user',
        organizationId: orgId,
        status: act === 'close' ? 'closed' : 'open',
        isRead: true,
      });
      res.json(result);
      return;
    }
    res.status(400).json({ error: 'Action groupée non reconnue.' });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur action groupée sur les tickets.' });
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
    const {
      organizationId,
      subject,
      category = 'general',
      professionTarget,
      professionTargetType,
      priority = 'normal',
      description,
      attachments,
    } = req.body || {};
    const orgId = String(organizationId || '').trim();
    if (!orgId || !subject || !description) {
      res.status(400).json({ error: 'Sujet et description requis.' });
      return;
    }
    await ensureAccess(req, orgId);

    const rawCat = String(category || 'general').trim().toLowerCase();
    const normalizedCategory: SupportTicket['category'] =
      rawCat === 'metier' || rawCat === 'profession'
        ? 'profession'
        : ['general', 'billing', 'security', 'technical'].includes(rawCat)
          ? (rawCat as SupportTicket['category'])
          : 'general';

    const cleanProfessionTarget =
      normalizedCategory === 'profession' ? String(professionTarget || '').trim().slice(0, 160) : null;
    if (normalizedCategory === 'profession' && !cleanProfessionTarget) {
      res.status(400).json({
        error: 'Veuillez sélectionner un métier, un poste ou un agent pour la catégorie Métier.',
      });
      return;
    }
    const cleanTargetType: SupportTicket['professionTargetType'] =
      normalizedCategory === 'profession' &&
      ['agent', 'profession', 'poste', 'other'].includes(String(professionTargetType || ''))
        ? (professionTargetType as SupportTicket['professionTargetType'])
        : normalizedCategory === 'profession'
          ? 'poste'
          : null;

    const validatedAttachments: SupportTicketAttachment[] = [];
    if (Array.isArray(attachments)) {
      if (attachments.length > 4) {
        res.status(400).json({ error: 'Maximum 4 images autorisées par ticket.' });
        return;
      }
      for (const rawAtt of attachments) {
        const attId = String(rawAtt?.id || '').trim();
        const sizeBytes = Number(rawAtt?.sizeBytes || 0);
        const mimeType = String(rawAtt?.mimeType || '').toLowerCase();
        if (
          !attId ||
          !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mimeType) ||
          sizeBytes <= 0 ||
          sizeBytes > MAX_TICKET_IMAGE_BYTES
        ) {
          res.status(400).json({
            error: 'Pièce jointe image invalide ou supérieure à 90 Ko.',
          });
          return;
        }
        const previewHit = adminPlatformStore.getPreviewTicketImage(orgId, attId);
        const assetHit = previewHit ? null : await repository.findAsset(orgId, attId);
        if (!previewHit && !assetHit) {
          res.status(403).json({
            error: 'Une image jointe n’appartient pas à votre organisation.',
          });
          return;
        }
        validatedAttachments.push({
          id: attId,
          filename: sanitizeObjectFilename(String(rawAtt?.filename || assetHit?.filename || previewHit?.filename || 'image.webp')),
          mimeType,
          sizeBytes: Math.round(sizeBytes),
          originalBytes:
            Number(rawAtt?.originalBytes || 0) > 0 ? Math.round(Number(rawAtt.originalBytes)) : undefined,
          storageProvider: assetHit ? 'cloudflare_r2' : 'memory_preview',
          r2ObjectKey: assetHit?.r2ObjectKey || undefined,
        });
      }
    }

    const now = new Date().toISOString();
    const creatorEmail = req.authUser?.email || 'session@locale.privee';
    const ticket: SupportTicket = {
      id: crypto.randomUUID(),
      organizationId: orgId,
      subject: String(subject).trim(),
      category: normalizedCategory,
      professionTarget: cleanProfessionTarget,
      professionTargetType: cleanTargetType,
      priority: ['low', 'normal', 'high', 'urgent'].includes(priority) ? priority : 'normal',
      description: String(description).trim(),
      attachments: validatedAttachments,
      isReadByAdmin: false,
      isReadByUser: true,
      creatorEmail,
      status: 'open',
      adminResponse: null,
      createdAt: now,
      updatedAt: now,
    };

    adminPlatformStore.setTicketMetadata(ticket.id, {
      category: ticket.category,
      professionTarget: ticket.professionTarget ?? null,
      professionTargetType: ticket.professionTargetType ?? null,
      attachments: validatedAttachments,
      isReadByAdmin: false,
      isReadByUser: true,
      creatorEmail,
    });

    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('support_tickets').insert({
        id: ticket.id,
        organization_id: ticket.organizationId,
        created_by: userId === 'preview-user' ? null : userId,
        created_by_email: creatorEmail,
        subject: ticket.subject,
        category: ticket.category,
        profession_target: ticket.professionTarget,
        profession_target_type: ticket.professionTargetType,
        priority: ticket.priority,
        description: ticket.description,
        attachments: validatedAttachments,
        is_read_by_admin: false,
        is_read_by_user: true,
        status: ticket.status,
      });
      if (error) {
        if (isMissingSchemaTableError(error)) {
          adminPlatformStore.savePreviewTicket(ticket);
        } else {
          // Legacy schema fallback (columns or category check constraint not migrated yet)
          const { error: legacyErr } = await admin.from('support_tickets').insert({
            id: ticket.id,
            organization_id: ticket.organizationId,
            created_by: userId === 'preview-user' ? null : userId,
            subject: ticket.subject,
            category: ticket.category === 'profession' ? 'general' : ticket.category,
            priority: ticket.priority,
            description: ticket.description,
            status: ticket.status,
          });
          if (legacyErr) {
            adminPlatformStore.savePreviewTicket(ticket);
          }
        }
      }
    } else {
      adminPlatformStore.savePreviewTicket(ticket);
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
    const resolvedStatus: SupportTicket['status'] = ['open', 'in_progress', 'resolved', 'closed'].includes(status)
      ? status
      : 'resolved';
    adminPlatformStore.setTicketMetadata(req.params.id, {
      isReadByAdmin: true,
      isReadByUser: false,
    });
    const admin = getSupabaseAdmin();
    if (!admin) {
      const updated = adminPlatformStore.updatePreviewTicket(String(organizationId), req.params.id, {
        status: resolvedStatus,
        adminResponse: String(adminResponse),
        updatedAt: now,
      });
      if (!updated) {
        res.status(404).json({ error: 'Ticket introuvable.' });
        return;
      }
      updated.isReadByAdmin = true;
      updated.isReadByUser = false;
      res.json({ ticket: updated });
      return;
    }
    const { data, error } = await admin
      .from('support_tickets')
      .update({
        status: resolvedStatus,
        admin_response: String(adminResponse),
        is_read_by_admin: true,
        is_read_by_user: false,
        updated_at: now,
      })
      .eq('id', req.params.id)
      .eq('organization_id', String(organizationId))
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) {
      const updated = adminPlatformStore.updatePreviewTicket(String(organizationId), req.params.id, {
        status: resolvedStatus,
        adminResponse: String(adminResponse),
        updatedAt: now,
      });
      if (!updated) {
        res.status(404).json({ error: 'Ticket introuvable.' });
        return;
      }
      res.json({ ticket: updated });
      return;
    }
    if (error || !data) throw new Error(error?.message || 'Ticket introuvable.');
    res.json({
      ticket: {
        id: data.id,
        organizationId: data.organization_id,
        subject: data.subject,
        category: data.category,
        professionTarget: data.profession_target || null,
        professionTargetType: data.profession_target_type || null,
        priority: data.priority,
        description: data.description,
        attachments: Array.isArray(data.attachments) ? data.attachments : [],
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
    let tickets = adminPlatformStore.listPreviewTickets(orgId);
    if (admin) {
      const { data, error } = await admin
        .from('support_tickets')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });
      if (!error && data) {
        tickets = data.map((r: any) => ({
          id: r.id,
          organizationId: r.organization_id,
          subject: r.subject,
          category: r.category,
          professionTarget: r.profession_target || null,
          professionTargetType: r.profession_target_type || null,
          priority: r.priority,
          description: r.description,
          attachments: Array.isArray(r.attachments) ? r.attachments : [],
          status: r.status,
          adminResponse: r.admin_response,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    }
    const enrichedTickets = await adminPlatformStore.enrichTicketsWithReplies(tickets);
    res.json({
      pendingResources: p711.sharedResources.filter((r) => r.moderationStatus === 'pending_review'),
      pendingPayments: p711.paymentOrders.filter((o) => o.status !== 'confirmed'),
      tickets: enrichedTickets,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès Back-Office réservé aux administrateurs.' });
  }
});

export default router;
