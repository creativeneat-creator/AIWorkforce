import crypto from 'node:crypto';
import type {
  AgentPerformanceSummary,
  AgentRecord,
  DigitalTwinScenario,
  MissionRecord,
  PaymentOrder,
  SharedWorkforceResource,
  SoftwareActionLog,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';

interface Phase711PreviewState {
  sharedResources: SharedWorkforceResource[];
  paymentOrders: PaymentOrder[];
  twinScenarios: DigitalTwinScenario[];
}

const preview711: Phase711PreviewState = {
  sharedResources: [
    {
      id: 'comm-res-seo-wp',
      sourceOrganizationId: 'system-network',
      creatorAttribution: 'Communauté · Équipe Web',
      resourceType: 'skill',
      title: 'Checklist Audit WordPress & SEO Sémantique',
      domain: 'Web & SEO',
      description: 'Procédure complète en 6 étapes pour préparer balises Title, Meta, H1-H3 et Schema.org avant publication WordPress.',
      payload: {
        category: 'Web & SEO',
        riskClass: 'A',
        executionSteps: ['Extraire structure H1-H3', 'Vérifier balises Meta', 'Générer JSON-LD valide'],
      },
      version: 1,
      licenseType: 'free_community',
      moderationStatus: 'approved',
      moderationNotes: 'Vérifiée par la modération réseau',
      installCount: 0,
      createdAt: '2026-01-15T00:00:00.000Z',
    },
  ],
  paymentOrders: [],
  twinScenarios: [],
};

export function computeRealPerformance(
  agents: AgentRecord[],
  missions: MissionRecord[],
  softwareActions: SoftwareActionLog[],
): AgentPerformanceSummary[] {
  return agents.map((agent) => {
    const agentMissions = missions.filter((m) => m.agentId === agent.id);
    const total = agentMissions.length;
    const completed = agentMissions.filter((m) => m.status === 'completed').length;
    const awaiting = agentMissions.filter((m) => m.status === 'awaiting_approval').length;
    const failed = agentMissions.filter((m) => m.status === 'failed' || m.status === 'cancelled').length;
    const creditsSpent = agentMissions.reduce((sum, m) => sum + Number(m.creditsSpent || 0), 0);
    const blockedSoftware = softwareActions.filter(
      (s) => s.agentId === agent.id && s.status === 'blocked',
    ).length;

    const hasSufficientData = total > 0;
    const completionRatePercent = hasSufficientData
      ? Number(((completed / total) * 100).toFixed(1))
      : null;

    return {
      agentId: agent.id,
      agentName: agent.name,
      roleTitle: agent.roleTitle,
      status: agent.status,
      totalMissions: total,
      completedMissions: completed,
      awaitingApprovalMissions: awaiting,
      failedOrCancelledMissions: failed,
      softwareActionsBlocked: blockedSoftware,
      creditsSpent: Number(creditsSpent.toFixed(2)),
      hasSufficientData,
      completionRatePercent,
    };
  });
}

export class Phase711Repository {
  async getState(organizationId: string) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        sharedResources: preview711.sharedResources.filter(
          (r) => r.moderationStatus === 'approved' || r.sourceOrganizationId === organizationId,
        ),
        paymentOrders: preview711.paymentOrders.filter((o) => o.organizationId === organizationId),
        twinScenarios: preview711.twinScenarios.filter((s) => s.organizationId === organizationId),
      };
    }

    const [resRes, payRes, twinRes] = await Promise.all([
      admin
        .from('shared_workforce_resources')
        .select('*')
        .or(`moderation_status.eq.approved,source_organization_id.eq.${organizationId}`)
        .order('created_at', { ascending: false }),
      admin
        .from('payment_orders')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false }),
      admin
        .from('digital_twin_scenarios')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const memResources = preview711.sharedResources.filter(
      (r) => r.moderationStatus === 'approved' || r.sourceOrganizationId === organizationId,
    );
    const memPayments = preview711.paymentOrders.filter((o) => o.organizationId === organizationId);
    const memTwin = preview711.twinScenarios.filter((s) => s.organizationId === organizationId);

    const dbResources =
      resRes.error && isMissingSchemaTableError(resRes.error)
        ? []
        : (resRes.data || []).map((r) => ({
            id: r.id,
            sourceOrganizationId: r.source_organization_id,
            creatorAttribution: r.creator_attribution,
            resourceType: r.resource_type,
            title: r.title,
            domain: r.domain,
            description: r.description,
            payload: r.payload || {},
            version: r.version,
            licenseType: r.license_type,
            moderationStatus: r.moderation_status,
            moderationNotes: r.moderation_notes,
            installCount: r.install_count,
            createdAt: r.created_at,
          }));
    const dbPayments =
      payRes.error && isMissingSchemaTableError(payRes.error)
        ? []
        : (payRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            rail: r.rail,
            planOrPack: r.plan_or_pack,
            creditsToGrant: Number(r.credits_to_grant),
            amount: Number(r.amount),
            currency: r.currency,
            referenceCode: r.reference_code,
            gatewayTransactionId: r.gateway_transaction_id,
            cryptoNetwork: r.crypto_network,
            cryptoTxHash: r.crypto_tx_hash,
            proofR2AssetId: r.proof_r2_asset_id,
            status: r.status,
            statusNotes: r.status_notes,
            verifiedAt: r.verified_at,
            createdAt: r.created_at,
          }));
    const dbTwin =
      twinRes.error && isMissingSchemaTableError(twinRes.error)
        ? []
        : (twinRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            name: r.name,
            targetMissionVolume: r.target_mission_volume,
            simulatedHeadcountDelta: r.simulated_headcount_delta,
            projectedWeeklyHours: Number(r.projected_weekly_hours),
            projectedMonthlyCredits: Number(r.projected_monthly_credits),
            advisorSummary: r.advisor_summary,
            bottlenecks: r.bottlenecks || [],
            createdAt: r.created_at,
          }));

    return {
      sharedResources: [
        ...memResources.filter((m) => !dbResources.some((d) => d.id === m.id)),
        ...dbResources,
      ],
      paymentOrders: [
        ...memPayments.filter((m) => !dbPayments.some((d) => d.id === m.id)),
        ...dbPayments,
      ],
      twinScenarios: [
        ...memTwin.filter((m) => !dbTwin.some((d) => d.id === m.id)),
        ...dbTwin,
      ],
    };
  }

  async shareResource(
    input: Omit<SharedWorkforceResource, 'id' | 'installCount' | 'createdAt'>,
  ): Promise<SharedWorkforceResource> {
    const createMem = (): SharedWorkforceResource => {
      const record: SharedWorkforceResource = {
        ...input,
        id: crypto.randomUUID(),
        installCount: 0,
        createdAt: new Date().toISOString(),
      };
      preview711.sharedResources.unshift(record);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('shared_workforce_resources')
      .insert({
        source_organization_id: input.sourceOrganizationId,
        creator_attribution: input.creatorAttribution,
        resource_type: input.resourceType,
        title: input.title,
        domain: input.domain,
        description: input.description,
        payload: input.payload,
        version: input.version,
        license_type: input.licenseType,
        moderation_status: input.moderationStatus,
        moderation_notes: input.moderationNotes || null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur partage ressource.');
    return {
      id: data.id,
      sourceOrganizationId: data.source_organization_id,
      creatorAttribution: data.creator_attribution,
      resourceType: data.resource_type,
      title: data.title,
      domain: data.domain,
      description: data.description,
      payload: data.payload || {},
      version: data.version,
      licenseType: data.license_type,
      moderationStatus: data.moderation_status,
      moderationNotes: data.moderation_notes,
      installCount: data.install_count,
      createdAt: data.created_at,
    };
  }

  async moderateSharedResource(
    organizationId: string,
    resourceId: string,
    status: 'approved' | 'rejected',
    notes: string,
  ): Promise<SharedWorkforceResource> {
    const modMem = (): SharedWorkforceResource => {
      const idx = preview711.sharedResources.findIndex(
        (r) => r.id === resourceId && r.sourceOrganizationId === organizationId,
      );
      if (idx === -1) throw new Error('Ressource introuvable dans cette organisation.');
      preview711.sharedResources[idx].moderationStatus = status;
      preview711.sharedResources[idx].moderationNotes = notes;
      return preview711.sharedResources[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return modMem();

    const { data, error } = await admin
      .from('shared_workforce_resources')
      .update({ moderation_status: status, moderation_notes: notes })
      .eq('id', resourceId)
      .eq('source_organization_id', organizationId)
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return modMem();
    if (error || !data) throw new Error(error?.message || 'Erreur modération ressource.');
    return {
      id: data.id,
      sourceOrganizationId: data.source_organization_id,
      creatorAttribution: data.creator_attribution,
      resourceType: data.resource_type,
      title: data.title,
      domain: data.domain,
      description: data.description,
      payload: data.payload || {},
      version: data.version,
      licenseType: data.license_type,
      moderationStatus: data.moderation_status,
      moderationNotes: data.moderation_notes,
      installCount: data.install_count,
      createdAt: data.created_at,
    };
  }

  async findSharedResource(resourceId: string): Promise<SharedWorkforceResource | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return preview711.sharedResources.find((r) => r.id === resourceId) || null;
    }
    const { data, error } = await admin
      .from('shared_workforce_resources')
      .select('*')
      .eq('id', resourceId)
      .maybeSingle();
    if ((error && isMissingSchemaTableError(error)) || !data) {
      return preview711.sharedResources.find((r) => r.id === resourceId) || null;
    }
    return {
      id: data.id,
      sourceOrganizationId: data.source_organization_id,
      creatorAttribution: data.creator_attribution,
      resourceType: data.resource_type,
      title: data.title,
      domain: data.domain,
      description: data.description,
      payload: data.payload || {},
      version: data.version,
      licenseType: data.license_type,
      moderationStatus: data.moderation_status,
      moderationNotes: data.moderation_notes,
      installCount: data.install_count,
      createdAt: data.created_at,
    };
  }

  async incrementInstallCount(resourceId: string) {
    const idx = preview711.sharedResources.findIndex((r) => r.id === resourceId);
    if (idx !== -1) preview711.sharedResources[idx].installCount += 1;
    const admin = getSupabaseAdmin();
    if (!admin) return;
    const { data } = await admin
      .from('shared_workforce_resources')
      .select('install_count')
      .eq('id', resourceId)
      .maybeSingle();
    if (data) {
      await admin
        .from('shared_workforce_resources')
        .update({ install_count: Number(data.install_count || 0) + 1 })
        .eq('id', resourceId);
    }
  }

  async createPaymentOrder(
    userId: string,
    input: Omit<PaymentOrder, 'id' | 'createdAt'>,
  ): Promise<PaymentOrder> {
    const createMem = (): PaymentOrder => {
      const order: PaymentOrder = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview711.paymentOrders.unshift(order);
      return order;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('payment_orders')
      .insert({
        organization_id: input.organizationId,
        created_by: userId === 'preview-user' ? null : userId,
        rail: input.rail,
        plan_or_pack: input.planOrPack,
        credits_to_grant: input.creditsToGrant,
        amount: input.amount,
        currency: input.currency,
        reference_code: input.referenceCode,
        gateway_transaction_id: input.gatewayTransactionId || null,
        crypto_network: input.cryptoNetwork || null,
        crypto_tx_hash: input.cryptoTxHash || null,
        proof_r2_asset_id: input.proofR2AssetId || null,
        status: input.status,
        status_notes: input.statusNotes || null,
        verified_at: input.verifiedAt || null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur création commande paiement.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      rail: data.rail,
      planOrPack: data.plan_or_pack,
      creditsToGrant: Number(data.credits_to_grant),
      amount: Number(data.amount),
      currency: data.currency,
      referenceCode: data.reference_code,
      gatewayTransactionId: data.gateway_transaction_id,
      cryptoNetwork: data.crypto_network,
      cryptoTxHash: data.crypto_tx_hash,
      proofR2AssetId: data.proof_r2_asset_id,
      status: data.status,
      statusNotes: data.status_notes,
      verifiedAt: data.verified_at,
      createdAt: data.created_at,
    };
  }

  async findPaymentOrder(organizationId: string, orderId: string): Promise<PaymentOrder | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return (
        preview711.paymentOrders.find((o) => o.organizationId === organizationId && o.id === orderId) || null
      );
    }
    const { data, error } = await admin
      .from('payment_orders')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', orderId)
      .maybeSingle();
    if ((error && isMissingSchemaTableError(error)) || !data) {
      return preview711.paymentOrders.find((o) => o.organizationId === organizationId && o.id === orderId) || null;
    }
    return {
      id: data.id,
      organizationId: data.organization_id,
      rail: data.rail,
      planOrPack: data.plan_or_pack,
      creditsToGrant: Number(data.credits_to_grant),
      amount: Number(data.amount),
      currency: data.currency,
      referenceCode: data.reference_code,
      gatewayTransactionId: data.gateway_transaction_id,
      cryptoNetwork: data.crypto_network,
      cryptoTxHash: data.crypto_tx_hash,
      proofR2AssetId: data.proof_r2_asset_id,
      status: data.status,
      statusNotes: data.status_notes,
      verifiedAt: data.verified_at,
      createdAt: data.created_at,
    };
  }

  async findPaymentByReference(referenceCode: string): Promise<PaymentOrder | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return preview711.paymentOrders.find((o) => o.referenceCode === referenceCode) || null;
    }
    const { data, error } = await admin
      .from('payment_orders')
      .select('*')
      .eq('reference_code', referenceCode)
      .maybeSingle();
    if ((error && isMissingSchemaTableError(error)) || !data) {
      return preview711.paymentOrders.find((o) => o.referenceCode === referenceCode) || null;
    }
    return {
      id: data.id,
      organizationId: data.organization_id,
      rail: data.rail,
      planOrPack: data.plan_or_pack,
      creditsToGrant: Number(data.credits_to_grant),
      amount: Number(data.amount),
      currency: data.currency,
      referenceCode: data.reference_code,
      gatewayTransactionId: data.gateway_transaction_id,
      cryptoNetwork: data.crypto_network,
      cryptoTxHash: data.crypto_tx_hash,
      proofR2AssetId: data.proof_r2_asset_id,
      status: data.status,
      statusNotes: data.status_notes,
      verifiedAt: data.verified_at,
      createdAt: data.created_at,
    };
  }

  async markPaymentConfirmed(orderId: string, notes: string): Promise<PaymentOrder | null> {
    const now = new Date().toISOString();
    const confirmMem = (): PaymentOrder | null => {
      const idx = preview711.paymentOrders.findIndex((o) => o.id === orderId);
      if (idx === -1) return null;
      preview711.paymentOrders[idx] = {
        ...preview711.paymentOrders[idx],
        status: 'confirmed',
        statusNotes: notes,
        verifiedAt: now,
      };
      return preview711.paymentOrders[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return confirmMem();

    const { data, error } = await admin
      .from('payment_orders')
      .update({ status: 'confirmed', status_notes: notes, verified_at: now })
      .eq('id', orderId)
      .select('*')
      .single();
    if ((error && isMissingSchemaTableError(error)) || !data) return confirmMem();
    return {
      id: data.id,
      organizationId: data.organization_id,
      rail: data.rail,
      planOrPack: data.plan_or_pack,
      creditsToGrant: Number(data.credits_to_grant),
      amount: Number(data.amount),
      currency: data.currency,
      referenceCode: data.reference_code,
      gatewayTransactionId: data.gateway_transaction_id,
      cryptoNetwork: data.crypto_network,
      cryptoTxHash: data.crypto_tx_hash,
      proofR2AssetId: data.proof_r2_asset_id,
      status: data.status,
      statusNotes: data.status_notes,
      verifiedAt: data.verified_at,
      createdAt: data.created_at,
    };
  }

  async attachPaymentProof(organizationId: string, orderId: string, assetId: string) {
    const idx = preview711.paymentOrders.findIndex(
      (o) => o.organizationId === organizationId && o.id === orderId,
    );
    if (idx !== -1) {
      preview711.paymentOrders[idx].proofR2AssetId = assetId;
      preview711.paymentOrders[idx].status = 'pending_admin_verification';
    }
    const admin = getSupabaseAdmin();
    if (!admin) return;
    await admin
      .from('payment_orders')
      .update({ proof_r2_asset_id: assetId, status: 'pending_admin_verification' })
      .eq('id', orderId)
      .eq('organization_id', organizationId);
  }

  async createTwinScenario(
    input: Omit<DigitalTwinScenario, 'id' | 'createdAt'>,
  ): Promise<DigitalTwinScenario> {
    const createMem = (): DigitalTwinScenario => {
      const s: DigitalTwinScenario = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview711.twinScenarios.unshift(s);
      return s;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('digital_twin_scenarios')
      .insert({
        organization_id: input.organizationId,
        name: input.name,
        target_mission_volume: input.targetMissionVolume,
        simulated_headcount_delta: input.simulatedHeadcountDelta,
        projected_weekly_hours: input.projectedWeeklyHours,
        projected_monthly_credits: input.projectedMonthlyCredits,
        advisor_summary: input.advisorSummary,
        bottlenecks: input.bottlenecks,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur sauvegarde Jumeau Numérique.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      targetMissionVolume: data.target_mission_volume,
      simulatedHeadcountDelta: data.simulated_headcount_delta,
      projectedWeeklyHours: Number(data.projected_weekly_hours),
      projectedMonthlyCredits: Number(data.projected_monthly_credits),
      advisorSummary: data.advisor_summary,
      bottlenecks: data.bottlenecks || [],
      createdAt: data.created_at,
    };
  }
}

export const phase711Repo = new Phase711Repository();
