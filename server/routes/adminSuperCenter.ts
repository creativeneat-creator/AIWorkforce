import express from 'express';
import { getSupabaseAdmin, verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';
import { phase711Repo } from '../services/repositoryPhase711.ts';
import {
  deleteGlobalTier1Rule,
  listGlobalTier1Rules,
  upsertGlobalTier1Rule,
} from '../services/grandRagAndCacheService.ts';
import type { AdminSuperOverviewStats } from '../../src/shared/types.ts';

const router = express.Router();

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function requireSuperAdmin(req: AuthenticatedRequest, orgId?: string) {
  const userId = getActorId(req);
  const email = (req.authUser?.email || '').toLowerCase();
  const demoKey = req.platformSession?.demoKey;

  if (
    email === 'demo.entreprise@workforce.demo' ||
    email === 'demo.particulier@workforce.demo' ||
    demoKey === 'enterprise' ||
    demoKey === 'individual'
  ) {
    throw new Error('Espace réservé exclusivement aux administrateurs de la plateforme.');
  }

  await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
}

// ==================== GLOBAL OVERVIEW ====================

router.get('/admin/super/overview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireSuperAdmin(req, orgId);

    const [
      users,
      organizations,
      tickets,
      contactMessages,
      paymentOrders,
      resources,
      plans,
      extensions,
      software,
      invoices,
    ] = await Promise.all([
      adminPlatformStore.listAllUsers(),
      adminPlatformStore.listAllOrganizations(),
      adminPlatformStore.listAllTicketsCrossOrg(),
      adminPlatformStore.listAllContactMessages(),
      adminPlatformStore.listAllPaymentOrders(),
      adminPlatformStore.listAllSharedResources(),
      adminPlatformStore.listPlans(true),
      adminPlatformStore.listExtensions(true),
      adminPlatformStore.listSoftware(true),
      adminPlatformStore.listInvoices(),
    ]);

    const totalActiveAgents = organizations.reduce((acc, o) => acc + o.activeAgentsCount, 0);
    const totalInvoicesPaidAmountEur = invoices
      .filter((i) => i.status === 'paid' && i.type === 'invoice')
      .reduce((acc, i) => acc + Number(i.totalAmount || 0), 0);

    const stats: AdminSuperOverviewStats = {
      totalUsers: users.length,
      totalOrganizations: organizations.length,
      totalActiveAgents,
      openTicketsCount: tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
      unreadContactMessagesCount: contactMessages.filter((m) => m.status === 'new').length,
      pendingPaymentsCount: paymentOrders.filter((p) => p.status !== 'confirmed' && p.status !== 'cancelled').length,
      pendingResourcesCount: resources.filter((r) => r.moderationStatus === 'pending_review').length,
      activePlansCount: plans.filter((p) => p.isActive).length,
      activeExtensionsCount: extensions.filter((e) => e.isActive).length,
      activeSoftwareCount: software.filter((sw) => sw.isActive).length,
      totalInvoicesPaidAmountEur: Number(totalInvoicesPaidAmountEur.toFixed(2)),
    };

    res.json({
      stats,
      recentTickets: tickets.slice(0, 6),
      recentPayments: paymentOrders.slice(0, 6),
      pendingResources: resources.filter((r) => r.moderationStatus === 'pending_review'),
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès Super-Admin refusé.' });
  }
});

// ==================== PLANS & CREDIT PACKS ====================

router.get('/admin/super/plans', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const [plans, creditPacks] = await Promise.all([
      adminPlatformStore.listPlans(true),
      adminPlatformStore.listCreditPacks(true),
    ]);
    res.json({ plans, creditPacks });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.post('/admin/super/plans', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...plan } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!plan.name || String(plan.name).trim().length < 2) {
      res.status(400).json({ error: 'Nom du forfait requis.' });
      return;
    }
    const saved = await adminPlatformStore.upsertPlan(plan);
    res.status(201).json({ plan: saved });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde forfait.' });
  }
});

router.post('/admin/super/plans/:id/duplicate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, req.body?.organizationId);
    const plan = await adminPlatformStore.duplicatePlan(req.params.id);
    res.status(201).json({ plan });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur duplication forfait.' });
  }
});

router.delete('/admin/super/plans/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    await adminPlatformStore.deletePlan(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de supprimer ce forfait.' });
  }
});

router.post('/admin/super/packs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...pack } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!pack.label || String(pack.label).trim().length < 2) {
      res.status(400).json({ error: 'Libellé du pack requis.' });
      return;
    }
    const saved = await adminPlatformStore.upsertCreditPack(pack);
    res.status(201).json({ pack: saved });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde pack.' });
  }
});

router.post('/admin/super/packs/:id/duplicate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, req.body?.organizationId);
    const pack = await adminPlatformStore.duplicateCreditPack(req.params.id);
    res.status(201).json({ pack });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur duplication pack.' });
  }
});

router.get('/admin/super/studio-pricing', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const pricing = await adminPlatformStore.getStudioPricingMatrix();
    res.json({ pricing });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.post('/admin/super/studio-pricing', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, pricing } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const current = await adminPlatformStore.getStudioPricingMatrix();
    const { sanitizeStudioPricingInput } = await import('../services/verticalStudiosService.ts');
    const clean = sanitizeStudioPricingInput(
      { ...(pricing && typeof pricing === 'object' ? pricing : {}), workshopAttribution: current.workshopAttribution },
      current,
    );
    const saved = await adminPlatformStore.saveStudioPricingMatrix(clean);
    res.json({ pricing: saved });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de sauvegarder les tarifs ateliers.' });
  }
});

router.get('/admin/super/workshop-attribution', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const [pricing, organizations, agents] = await Promise.all([
      adminPlatformStore.getStudioPricingMatrix(),
      adminPlatformStore.listAllOrganizations(),
      adminPlatformStore.listAgentsForWorkshopAttribution(),
    ]);
    res.json({
      attribution: pricing.workshopAttribution,
      organizations: organizations.map((o) => ({
        id: o.id,
        name: o.name,
        sector: o.sector,
        country: o.country,
        planTier: o.planTier,
      })),
      agents,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.post('/admin/super/workshop-attribution', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, attribution } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const current = await adminPlatformStore.getStudioPricingMatrix();
    const { sanitizeStudioPricingInput } = await import('../services/verticalStudiosService.ts');
    const clean = sanitizeStudioPricingInput(
      { ...current, workshopAttribution: attribution },
      current,
    );
    const saved = await adminPlatformStore.saveStudioPricingMatrix(clean);
    res.json({ attribution: saved.workshopAttribution, pricing: saved });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de sauvegarder la matrice d’attribution des ateliers.' });
  }
});

router.delete('/admin/super/packs/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    await adminPlatformStore.deleteCreditPack(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de supprimer ce pack.' });
  }
});

router.get('/admin/super/economy-config', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const economyConfig = await adminPlatformStore.getEconomyConfig();
    res.json({ economyConfig });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.put('/admin/super/economy-config', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const economyConfig = await adminPlatformStore.saveEconomyConfig(patch);
    res.json({ economyConfig });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde configuration économique.' });
  }
});

// ==================== USERS & TEAMS / ORGANIZATIONS ====================

router.get('/admin/super/users', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const users = await adminPlatformStore.listAllUsers();
    res.json({ users });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.get('/admin/super/users/:id/details', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const targetUserId = String(req.params.id || '').trim();
    if (!targetUserId) {
      res.status(400).json({ error: 'Identifiant utilisateur requis.' });
      return;
    }
    const details = await adminPlatformStore.getUserFullDetails(targetUserId);
    res.json({ details });
  } catch (err: any) {
    const msg = err?.message || 'Impossible de charger la fiche utilisateur.';
    res.status(msg.includes('introuvable') ? 404 : 400).json({ error: msg });
  }
});

router.patch('/admin/super/users/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      isPlatformAdmin,
      isSuspended,
      fullName,
      email,
      phone,
      country,
      city,
      jobTitle,
      companyName,
      bio,
      notifyMissions,
      notifySecurity,
      notifyApprovals,
      resetTwoFactor,
      targetOrganizationId,
      planTier,
      extraAgentSlots,
      creditDelta,
      creditReason,
    } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const targetUserId = String(req.params.id || '').trim();
    if (!targetUserId) {
      res.status(400).json({ error: 'Identifiant utilisateur requis.' });
      return;
    }
    if (email !== undefined && String(email).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      res.status(400).json({ error: 'Adresse e-mail invalide.' });
      return;
    }
    if (creditDelta !== undefined && !Number.isFinite(Number(creditDelta))) {
      res.status(400).json({ error: 'Montant de crédits invalide.' });
      return;
    }
    if (extraAgentSlots !== undefined && (!Number.isFinite(Number(extraAgentSlots)) || Number(extraAgentSlots) < 0)) {
      res.status(400).json({ error: 'Nombre de slots agents invalide.' });
      return;
    }

    await adminPlatformStore.updateUserFullProfile(getActorId(req), targetUserId, {
      isPlatformAdmin,
      isSuspended,
      fullName,
      email,
      phone,
      country,
      city,
      jobTitle,
      companyName,
      bio,
      notifyMissions,
      notifySecurity,
      notifyApprovals,
      resetTwoFactor,
      targetOrganizationId,
      planTier,
      extraAgentSlots: extraAgentSlots !== undefined ? Number(extraAgentSlots) : undefined,
      creditDelta: creditDelta !== undefined ? Number(creditDelta) : undefined,
      creditReason,
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour utilisateur.' });
  }
});

router.delete('/admin/super/users/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const targetUserId = String(req.params.id || '').trim();
    if (!targetUserId) {
      res.status(400).json({ error: 'Identifiant utilisateur requis.' });
      return;
    }
    await adminPlatformStore.deleteUserAdmin(getActorId(req), targetUserId);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de supprimer cet utilisateur.' });
  }
});

router.post('/admin/super/users/:id/reset-2fa', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, req.body?.organizationId);
    await adminPlatformStore.resetUserTwoFactor(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur réinitialisation 2FA.' });
  }
});

router.get('/admin/super/organizations', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const organizations = await adminPlatformStore.listAllOrganizations();
    res.json({ organizations });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.patch('/admin/super/organizations/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, name, planTier, extraAgentSlots, creditDelta, creditReason } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    await adminPlatformStore.updateOrganizationAdmin(getActorId(req), req.params.id, {
      name,
      planTier,
      extraAgentSlots,
      creditDelta,
      creditReason,
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour organisation.' });
  }
});

// ==================== BILLING, TAXES, INVOICES & GATEWAYS ====================

router.get('/admin/super/billing', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const [config, invoices, paymentOrders, effective] = await Promise.all([
      adminPlatformStore.getBillingConfig(),
      adminPlatformStore.listInvoices(),
      adminPlatformStore.listAllPaymentOrders(),
      adminPlatformStore.getEffectiveTreasuryAndReadiness(),
    ]);
    res.json({
      ...config,
      invoices,
      paymentOrders,
      effectiveReadiness: effective.readiness,
      effectiveTreasury: effective.treasury,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.put('/admin/super/billing/issuer', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const billingIssuer = await adminPlatformStore.updateBillingIssuer(patch);
    res.json({ billingIssuer });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde émetteur.' });
  }
});

router.put('/admin/super/billing/gateways', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const gatewayOverrides = await adminPlatformStore.updateGatewayOverrides(patch);
    res.json({ gatewayOverrides });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde passerelles.' });
  }
});

router.post('/admin/super/taxes', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...rule } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!rule.countryCode || !rule.taxName) {
      res.status(400).json({ error: 'Code pays et nom de la taxe requis.' });
      return;
    }
    const taxRule = await adminPlatformStore.upsertTaxRule(rule);
    res.status(201).json({ taxRule });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur enregistrement taxe.' });
  }
});

router.delete('/admin/super/taxes/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    await adminPlatformStore.deleteTaxRule(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression taxe.' });
  }
});

router.post('/admin/super/invoices', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...payload } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!payload.targetOrganizationId || !payload.description) {
      res.status(400).json({ error: 'Organisation cible et description requises.' });
      return;
    }
    const orgs = await adminPlatformStore.listAllOrganizations();
    const targetOrg = orgs.find((o) => o.id === payload.targetOrganizationId);
    const invoice = await adminPlatformStore.createInvoice({
      organizationId: payload.targetOrganizationId,
      organizationName: targetOrg?.name || payload.organizationName || 'Organisation client',
      customerEmail: targetOrg?.ownerEmail || payload.customerEmail,
      paymentOrderId: payload.paymentOrderId || null,
      type: payload.type === 'credit_note' ? 'credit_note' : 'invoice',
      description: payload.description,
      subtotal: Number(payload.subtotal || 0),
      taxRatePercent: Number(payload.taxRatePercent || 0),
      taxName: payload.taxName,
      currency: payload.currency || targetOrg?.currency || 'EUR',
      status: payload.status || 'issued',
      notes: payload.notes,
    });
    res.status(201).json({ invoice });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur création facture.' });
  }
});

router.patch('/admin/super/invoices/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, status, notes } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const invoice = await adminPlatformStore.updateInvoiceStatus(req.params.id, status, notes);
    let emailResult: any = null;
    if (status === 'paid') {
      emailResult = await adminPlatformStore.sendInvoiceDuplicatePdfEmail(invoice).catch(() => null);
    }
    res.json({ invoice, emailResult });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour facture.' });
  }
});

router.post('/admin/super/invoices/:id/send-duplicate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, targetEmail } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const invoices = await adminPlatformStore.listInvoices();
    const invoice = invoices.find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    const emailResult = await adminPlatformStore.sendInvoiceDuplicatePdfEmail(invoice, targetEmail);
    const updated = (await adminPlatformStore.listInvoices()).find((inv) => inv.id === invoice.id) || invoice;
    res.json({ invoice: updated, emailResult });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur envoi duplicata facture.' });
  }
});

// ==================== EXTENSIONS & SOFTWARE CATALOG ====================

router.get('/admin/super/catalog', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const [extensions, software] = await Promise.all([
      adminPlatformStore.listExtensions(true),
      adminPlatformStore.listSoftware(true),
    ]);
    res.json({ extensions, software });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.post('/admin/super/extensions', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...ext } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!ext.label || !ext.provider) {
      res.status(400).json({ error: 'Libellé et identifiant technique requis.' });
      return;
    }
    const extension = await adminPlatformStore.upsertExtension(ext);
    res.status(201).json({ extension });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde extension.' });
  }
});

router.post('/admin/super/extensions/:id/duplicate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, req.body?.organizationId);
    const extension = await adminPlatformStore.duplicateExtension(req.params.id);
    res.status(201).json({ extension });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur duplication extension.' });
  }
});

router.delete('/admin/super/extensions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    await adminPlatformStore.deleteExtension(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression extension.' });
  }
});

router.post('/admin/super/software', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...sw } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!sw.name || !sw.category) {
      res.status(400).json({ error: 'Nom et catégorie du logiciel requis.' });
      return;
    }
    const software = await adminPlatformStore.upsertSoftware(sw);
    res.status(201).json({ software });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde logiciel.' });
  }
});

router.post('/admin/super/software/:id/duplicate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, req.body?.organizationId);
    const software = await adminPlatformStore.duplicateSoftware(req.params.id);
    res.status(201).json({ software });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur duplication logiciel.' });
  }
});

router.delete('/admin/super/software/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    await adminPlatformStore.deleteSoftware(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression logiciel.' });
  }
});

// ==================== SUPPORT HUB (TICKETS, CONTACTS & HELP ARTICLES) ====================

router.get('/admin/super/support', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    const [tickets, contactMessages, helpArticles] = await Promise.all([
      adminPlatformStore.listAllTicketsCrossOrg(),
      adminPlatformStore.listAllContactMessages(),
      adminPlatformStore.listHelpArticles(false),
    ]);
    res.json({ tickets, contactMessages, helpArticles });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.post('/admin/super/support/tickets/bulk-action', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  const { organizationId, ticketIds, action, status, priority } = req.body || {};
  try {
    await requireSuperAdmin(req, organizationId);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
    return;
  }

  try {
    if (!Array.isArray(ticketIds) || ticketIds.length === 0) {
      res.status(400).json({ error: 'Sélectionnez au moins un ticket.' });
      return;
    }
    const act = String(action || '');
    if (act === 'mark_read') {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'admin',
        isRead: true,
      });
      res.json(result);
      return;
    }
    if (act === 'mark_unread') {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'admin',
        isRead: false,
      });
      res.json(result);
      return;
    }
    if (act === 'set_status' && ['open', 'in_progress', 'resolved', 'closed'].includes(String(status))) {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'admin',
        status,
        isRead: true,
      });
      res.json(result);
      return;
    }
    if (act === 'set_priority' && ['low', 'normal', 'high', 'urgent'].includes(String(priority))) {
      const result = await adminPlatformStore.bulkUpdateTickets({
        ticketIds,
        scope: 'admin',
        priority,
      });
      res.json(result);
      return;
    }
    res.status(400).json({ error: 'Action groupée non reconnue.' });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur action groupée.' });
  }
});

router.post('/admin/super/support/tickets/:id/reply', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, content, isInternalNote, status, priority } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!content || !String(content).trim()) {
      res.status(400).json({ error: 'Contenu de réponse requis.' });
      return;
    }
    const reply = await adminPlatformStore.addTicketReply({
      ticketId: req.params.id,
      authorName: req.authUser?.email || 'Support Admin',
      authorRole: 'admin',
      content: String(content),
      isInternalNote: Boolean(isInternalNote),
      nextStatus: status,
      nextPriority: priority,
    });
    res.status(201).json({ reply });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur envoi réponse ticket.' });
  }
});

router.patch('/admin/super/support/contacts/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, status, adminNotes } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    await adminPlatformStore.updateContactMessage(req.params.id, { status, adminNotes });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour message contact.' });
  }
});

router.post('/admin/super/help-articles', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...article } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!article.title || !article.body) {
      res.status(400).json({ error: 'Titre et contenu de l’article requis.' });
      return;
    }
    const saved = await adminPlatformStore.upsertHelpArticle(article);
    res.status(201).json({ article: saved });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde article d’aide.' });
  }
});

router.delete('/admin/super/help-articles/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireSuperAdmin(req, typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined);
    await adminPlatformStore.deleteHelpArticle(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression article.' });
  }
});

// ==================== MODERATION CROSS-ORG ====================

router.post('/admin/super/moderation/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, targetOrganizationId, decision, notes } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin
        .from('shared_workforce_resources')
        .update({
          moderation_status: decision,
          moderation_notes: notes || (decision === 'approved' ? 'Validé par Super-Admin' : 'Refusé'),
        })
        .eq('id', req.params.id);
    } else if (targetOrganizationId) {
      await phase711Repo.moderateSharedResource(targetOrganizationId, req.params.id, decision, notes || 'Vérifié');
    }
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur modération ressource.' });
  }
});

// ==================== GLOBAL ADMIN RAG (PALIER 1) ====================

router.get('/admin/super/global-rag', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireSuperAdmin(req, orgId);
    const rules = await listGlobalTier1Rules(false);
    res.json({ rules });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé.' });
  }
});

router.post('/admin/super/global-rag', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, id, title, domain, content, priority, isActive } = req.body || {};
    await requireSuperAdmin(req, organizationId);
    if (!title || !String(title).trim() || !content || !String(content).trim()) {
      res.status(400).json({ error: 'Titre et contenu de la directive globale requis.' });
      return;
    }
    const rule = await upsertGlobalTier1Rule({
      id: typeof id === 'string' ? id : undefined,
      title: String(title),
      domain: typeof domain === 'string' ? domain : 'Tous secteurs',
      content: String(content),
      priority: priority === 2 ? 2 : priority === 3 ? 3 : 1,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });
    res.status(201).json({ rule });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde règle RAG général.' });
  }
});

router.delete('/admin/super/global-rag/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireSuperAdmin(req, orgId);
    await deleteGlobalTier1Rule(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression règle RAG général.' });
  }
});

export default router;

