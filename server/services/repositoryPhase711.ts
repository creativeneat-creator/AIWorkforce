import crypto from 'node:crypto';
import type {
  AgentPerformanceSummary,
  AgentRecord,
  AgentSchedule,
  DeskTaskStep,
  DigitalTwinDirectorView,
  DigitalTwinScenario,
  MissionRecord,
  PaymentOrder,
  SharedWorkforceResource,
  SoftwareActionLog,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';

const twinDebateCache = new Map<string, DigitalTwinDirectorView[]>();

function buildFallbackTwinDebate(
  name: string,
  weeklyHours: number,
  monthlyCredits: number,
): DigitalTwinDirectorView[] {
  return [
    {
      role: 'Directeur Financier (CFO IA)',
      directorName: 'Claire Moreau · Finance',
      stance: `Le scénario « ${name} » projette ${monthlyCredits} crédits/mois. Prévoir une réserve de +15% pour éviter tout blocage opérationnel.`,
      keyMetric: `${monthlyCredits} crédits / mois`,
    },
    {
      role: 'Directeur Marketing & Croissance (CMO IA)',
      directorName: 'Mehdi Benali · Croissance',
      stance: `Cette capacité permet d’accélérer l’acquisition et la cadence de production multi-canaux sans perte de qualité.`,
      keyMetric: 'Vélocité & portée',
    },
    {
      role: 'Directeur Technique & Opérations (CTO IA)',
      directorName: 'Nadia Okafor · Opérations',
      stance:
        weeklyHours < 40
          ? `Attention : capacité hebdomadaire modérée (${weeklyHours}h/semaine). Vérifier la répartition des workflows avant montée en charge.`
          : `Capacité estimée à ${weeklyHours}h/semaine. Répartition des workflows adaptée aux pics de charge.`,
      keyMetric: `${weeklyHours} h / semaine`,
    },
  ];
}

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

export interface AnnualRewardGrant {
  agentId: string;
  rewardLabel: string;
  rewardNote?: string;
  grantedAt: string;
}

const rewardStoreMem = new Map<string, AnnualRewardGrant[]>();

function isMissionCreditBlocked(m: MissionRecord): boolean {
  const hay = `${m.resultSummary || ''} ${(m.steps || []).map((s) => s.output || '').join(' ')}`.toLowerCase();
  return hay.includes('credit_exhausted') || hay.includes('crédits épuisés') || hay.includes('non pénalisé');
}

export function computeRealPerformance(
  agents: AgentRecord[],
  missions: MissionRecord[],
  softwareActions: SoftwareActionLog[],
  deskTasks: DeskTaskStep[] = [],
  schedules: AgentSchedule[] = [],
  rewardGrants: AnnualRewardGrant[] = [],
): AgentPerformanceSummary[] {
  const nowMs = Date.now();
  return agents.map((agent) => {
    const agentMissions = missions.filter((m) => m.agentId === agent.id);
    const agentDeskTasks = deskTasks.filter(
      (t) => t.agentId === agent.id && !t.title.startsWith('Point d’orientation du jour'),
    );

    const creditBlockedMissions = agentMissions.filter(isMissionCreditBlocked);
    const creditBlockedTasks = agentDeskTasks.filter(
      (t) => t.blockerCategory === 'credit_exhausted' || (t.status === 'blocked' && t.penalizeAgent === false),
    );
    const creditBlockedCount = creditBlockedMissions.length + creditBlockedTasks.length;

    const pausedForMeetingTasks = agentDeskTasks.filter((t) => t.status === 'paused_for_meeting').length;

    const completedMissions = agentMissions.filter((m) => m.status === 'completed').length;
    const completedDesk = agentDeskTasks.filter((t) => t.status === 'completed').length;
    const awaitingMissions = agentMissions.filter(
      (m) => m.status === 'awaiting_approval' && !isMissionCreditBlocked(m),
    ).length;
    const awaitingDesk = agentDeskTasks.filter((t) => t.status === 'awaiting_approval').length;
    const inProgressMissions = agentMissions.filter(
      (m) => (m.status === 'running' || m.status === 'queued') && !isMissionCreditBlocked(m),
    ).length;
    const inProgressDesk = agentDeskTasks.filter(
      (t) => t.status === 'in_progress' || t.status === 'planned' || t.status === 'paused_for_meeting',
    ).length;

    // Exclude user credit exhaustion from agent failure metrics!
    const failedMissions = agentMissions.filter(
      (m) => (m.status === 'failed' || m.status === 'cancelled') && !isMissionCreditBlocked(m),
    ).length;
    const failedDesk = agentDeskTasks.filter(
      (t) =>
        (t.status === 'rejected' || (t.status === 'blocked' && t.blockerCategory !== 'credit_exhausted' && t.penalizeAgent !== false)),
    ).length;

    const total = agentMissions.length + agentDeskTasks.length;
    const completed = completedMissions + completedDesk;
    const awaiting = awaitingMissions + awaitingDesk;
    const inProgressTasks = inProgressMissions + inProgressDesk;
    const failed = failedMissions + failedDesk;
    const remainingUnfinishedTasks = awaiting + inProgressTasks + creditBlockedCount;

    const creditsSpent = agentMissions.reduce((sum, m) => sum + Number(m.creditsSpent || 0), 0);
    const blockedSoftware = softwareActions.filter(
      (s) => s.agentId === agent.id && s.status === 'blocked',
    ).length;

    // Service hours logged
    const deskMinutes = agentDeskTasks.reduce((sum, t) => {
      if (t.blockerCategory === 'credit_exhausted') return sum;
      if (typeof t.loggedMinutes === 'number' && t.loggedMinutes > 0) return sum + t.loggedMinutes;
      return sum + (t.status === 'completed' ? 25 : 15);
    }, 0);
    const missionMinutes = agentMissions.reduce((sum, m) => {
      if (isMissionCreditBlocked(m)) return sum;
      return sum + (m.status === 'completed' ? 35 : 20);
    }, 0);
    const serviceHoursLogged = Number(((deskMinutes + missionMinutes) / 60).toFixed(1));

    const sched = schedules.find((s) => s.agentId === agent.id);
    const scheduleSummary = sched
      ? `${sched.startTime}–${sched.endTime} · ${sched.workDays.length || 5}j/sem`
      : '09:00–18:00 · 5j/sem';

    const activeDeskTask =
      agentDeskTasks.find((t) => t.status === 'in_progress') ||
      agentDeskTasks.find((t) => t.status === 'paused_for_meeting') ||
      agentDeskTasks.find((t) => t.status === 'awaiting_approval');
    const activeMission = agentMissions.find((m) => m.status === 'running' || m.status === 'awaiting_approval');
    const activeTaskTitle = activeDeskTask?.title || activeMission?.title || null;

    // SLA delay calculation (credit-blocked and paused-for-meeting tasks are NEVER penalized!)
    let overdueTasksCount = 0;
    let totalDelayMinutes = 0;
    let onTimeEligible = 0;
    let onTimeCompleted = 0;
    for (const t of agentDeskTasks) {
      if (t.blockerCategory === 'credit_exhausted' || t.status === 'paused_for_meeting' || t.penalizeAgent === false) {
        continue;
      }
      if (typeof t.delayMinutes === 'number' && t.delayMinutes > 0) {
        overdueTasksCount++;
        totalDelayMinutes += t.delayMinutes;
        onTimeEligible++;
      } else if (t.dueAt && !Number.isNaN(Date.parse(t.dueAt))) {
        const dueMs = Date.parse(t.dueAt);
        const endMs = t.completedAt && !Number.isNaN(Date.parse(t.completedAt)) ? Date.parse(t.completedAt) : nowMs;
        onTimeEligible++;
        if (endMs > dueMs && t.status !== 'completed') {
          const lagMin = Math.round((endMs - dueMs) / 60000);
          overdueTasksCount++;
          totalDelayMinutes += lagMin;
        } else if (t.completedAt && Date.parse(t.completedAt) > dueMs) {
          overdueTasksCount++;
          totalDelayMinutes += Math.round((Date.parse(t.completedAt) - dueMs) / 60000);
        } else {
          onTimeCompleted++;
        }
      } else if (t.status === 'completed') {
        onTimeEligible++;
        onTimeCompleted++;
      }
    }

    const evaluableTotal = Math.max(0, total - creditBlockedCount - pausedForMeetingTasks);
    const hasSufficientData = evaluableTotal > 0;
    const completionRatePercent = hasSufficientData
      ? Number(Math.min(100, (completed / evaluableTotal) * 100).toFixed(1))
      : null;
    const onTimeRatePercent =
      onTimeEligible > 0 ? Number(((onTimeCompleted / onTimeEligible) * 100).toFixed(1)) : hasSufficientData ? 100 : null;

    const verifiedCount = agentDeskTasks.filter((t) => t.verifiedByBoss).length;
    const verifiedBonus = completedDesk > 0 ? Math.min(15, Math.round((verifiedCount / completedDesk) * 15)) : 10;

    let globalScore: number | null = null;
    let annualRewardTier: AgentPerformanceSummary['annualRewardTier'] = 'non_evalue';
    if (hasSufficientData && completionRatePercent !== null) {
      const rawScore =
        completionRatePercent * 0.6 +
        (onTimeRatePercent ?? 100) * 0.25 +
        verifiedBonus -
        failed * 8 -
        blockedSoftware * 3;
      globalScore = Number(Math.max(10, Math.min(100, rawScore)).toFixed(1));
      annualRewardTier =
        globalScore >= 90
          ? 'or'
          : globalScore >= 78
            ? 'argent'
            : globalScore >= 65
              ? 'bronze'
              : 'encouragement';
    }

    const grant = rewardGrants.find((g) => g.agentId === agent.id);

    return {
      agentId: agent.id,
      agentName: agent.name,
      roleTitle: agent.roleTitle,
      department: agent.department,
      status: agent.status,
      totalMissions: total,
      completedMissions: completed,
      awaitingApprovalMissions: awaiting,
      inProgressTasks,
      remainingUnfinishedTasks,
      failedOrCancelledMissions: failed,
      softwareActionsBlocked: blockedSoftware,
      creditBlockedCount,
      creditsSpent: Number(creditsSpent.toFixed(2)),
      serviceHoursLogged,
      scheduleSummary,
      activeTaskTitle,
      overdueTasksCount,
      totalDelayMinutes,
      onTimeRatePercent,
      hasSufficientData,
      completionRatePercent,
      globalScore,
      annualRewardTier,
      grantedRewardLabel: grant?.rewardLabel || null,
      grantedRewardNote: grant?.rewardNote || null,
      grantedRewardAt: grant?.grantedAt || null,
    };
  });
}

export async function saveAnnualRewardGrant(
  organizationId: string,
  grant: AnnualRewardGrant,
): Promise<AnnualRewardGrant[]> {
  const existing = rewardStoreMem.get(organizationId) || [];
  const next = [grant, ...existing.filter((g) => g.agentId !== grant.agentId)];
  rewardStoreMem.set(organizationId, next);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('shared_workforce_resources')
        .delete()
        .eq('source_organization_id', organizationId)
        .eq('domain', `annual_reward:${grant.agentId}`);

      await admin.from('shared_workforce_resources').insert({
        id: crypto.randomUUID(),
        source_organization_id: organizationId,
        creator_attribution: 'Direction RH',
        resource_type: 'procedure',
        title: `Récompense annuelle : ${grant.rewardLabel}`,
        domain: `annual_reward:${grant.agentId}`,
        description: grant.rewardNote || grant.rewardLabel,
        payload: { kind: 'annual_reward', grant },
        version: 1,
        license_type: 'organization_share',
        moderation_status: 'approved',
        moderation_notes: 'granted',
      });
    } catch {
      // Fallback kept in rewardStoreMem
    }
  }
  return next;
}

export async function listAnnualRewardGrants(organizationId: string): Promise<AnnualRewardGrant[]> {
  const mem = rewardStoreMem.get(organizationId) || [];
  const byAgent = new Map<string, AnnualRewardGrant>(mem.map((g) => [g.agentId, g]));
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data } = await admin
        .from('shared_workforce_resources')
        .select('payload')
        .eq('source_organization_id', organizationId)
        .like('domain', 'annual_reward:%');
      for (const row of data || []) {
        const grant = (row.payload as any)?.grant as AnnualRewardGrant | undefined;
        if (grant && grant.agentId && !byAgent.has(grant.agentId)) {
          byAgent.set(grant.agentId, grant);
        }
      }
    } catch {
      // ignore
    }
  }
  return Array.from(byAgent.values());
}

export class Phase711Repository {
  async getState(organizationId: string) {
    const isPublicSharedDomain = (domain?: string | null) => {
      const d = String(domain || '');
      return !d.startsWith('memory:') && !d.startsWith('annual_reward:');
    };

    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        sharedResources: preview711.sharedResources.filter(
          (r) =>
            isPublicSharedDomain(r.domain) &&
            (r.moderationStatus === 'approved' || r.sourceOrganizationId === organizationId),
        ),
        paymentOrders: preview711.paymentOrders.filter((o) => o.organizationId === organizationId),
        twinScenarios: preview711.twinScenarios.filter((s) => s.organizationId === organizationId),
      };
    }

    const [resRes, payRes, twinRes, debateLogRes] = await Promise.all([
      admin
        .from('shared_workforce_resources')
        .select('*')
        .or(`moderation_status.eq.approved,source_organization_id.eq.${organizationId}`)
        .not('domain', 'like', 'memory:%')
        .not('domain', 'like', 'annual_reward:%')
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
      admin
        .from('audit_logs')
        .select('target_id, metadata')
        .eq('organization_id', organizationId)
        .eq('action', 'digital_twin.debate_saved')
        .order('created_at', { ascending: false })
        .limit(40),
    ]);
    if (!debateLogRes.error && Array.isArray(debateLogRes.data)) {
      for (const row of debateLogRes.data as any[]) {
        if (row.target_id && Array.isArray(row.metadata?.directorDebate)) {
          twinDebateCache.set(String(row.target_id), row.metadata.directorDebate);
        }
      }
    }

    const memResources = preview711.sharedResources.filter(
      (r) =>
        isPublicSharedDomain(r.domain) &&
        (r.moderationStatus === 'approved' || r.sourceOrganizationId === organizationId),
    );
    const memPayments = preview711.paymentOrders.filter((o) => o.organizationId === organizationId);
    const memTwin = preview711.twinScenarios.filter((s) => s.organizationId === organizationId);

    const dbResources =
      resRes.error && isMissingSchemaTableError(resRes.error)
        ? []
        : (resRes.data || [])
            .filter((r) => isPublicSharedDomain(r.domain))
            .map((r) => ({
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
            directorDebate:
              twinDebateCache.get(r.id) ||
              buildFallbackTwinDebate(
                r.name,
                Number(r.projected_weekly_hours || 0),
                Number(r.projected_monthly_credits || 0),
              ),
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
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.organizationId);
    if (!admin || !isUuid || input.organizationId === 'preview-org-default') return createMem();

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
    if (error && (isMissingSchemaTableError(error) || error.code === '22P02')) return createMem();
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
      if (preview711.paymentOrders[idx].status === 'confirmed') return null;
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
      .neq('status', 'confirmed')
      .select('*')
      .maybeSingle();
    if (error && isMissingSchemaTableError(error)) return confirmMem();
    if (error || !data) return null;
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
    const debate =
      input.directorDebate && input.directorDebate.length > 0
        ? input.directorDebate
        : buildFallbackTwinDebate(
            input.name,
            input.projectedWeeklyHours,
            input.projectedMonthlyCredits,
          );
    const createMem = (): DigitalTwinScenario => {
      const s: DigitalTwinScenario = {
        ...input,
        directorDebate: debate,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      twinDebateCache.set(s.id, debate);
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
    twinDebateCache.set(data.id, debate);
    await admin
      .from('audit_logs')
      .insert({
        organization_id: input.organizationId,
        actor_type: 'system',
        actor_id: 'digital-twin',
        action: 'digital_twin.debate_saved',
        target_type: 'digital_twin_scenario',
        target_id: data.id,
        risk_class: 'A',
        decision: 'allowed',
        metadata: { directorDebate: debate },
      })
      .then(() => undefined, () => undefined);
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
      directorDebate: debate,
      createdAt: data.created_at,
    };
  }
}

export const phase711Repo = new Phase711Repository();
