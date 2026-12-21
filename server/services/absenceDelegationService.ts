import crypto from 'node:crypto';
import type {
  AbsenceIntendanceReport,
  AbsenceMissionAccessGrant,
  AbsenceRedLineKey,
  AccessLevel,
  AgentRecord,
  AuditLogRecord,
  CmsConnection,
  CompanionDevice,
  DeviceDelegationMandate,
  OrgAbsenceDelegationMandate,
  RiskClass,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { repository } from './repository.ts';
import { phase46Repo } from './repositoryPhase46.ts';
import { deviceAutopilotEngine } from './deviceAutopilotEngine.ts';

export const memOrgAbsenceMandates = new Map<string, OrgAbsenceDelegationMandate>();

export const DEFAULT_ABSENCE_ACCESS_MODULES: AbsenceMissionAccessGrant[] = [
  {
    domain: 'proactive_missions',
    label: 'Missions Proactives & Essaims 24/7',
    description: 'Veille, analyses quotidiennes, synthèses, comptes-rendus et coordination multi-agents automatiques.',
    enabled: true,
    level: 'full_execute',
    riskCap: 'B',
    examples: ['Point du jour automatique', 'Veille concurrence & opportunités', 'Relances internes'],
  },
  {
    domain: 'vault_documents',
    label: 'Coffre Documentaire, Factures & Devis',
    description: 'Lecture des factures/PDF, génération de devis, tableaux Excel, rapports Word et dossiers PDF scellés.',
    enabled: true,
    level: 'full_execute',
    riskCap: 'B',
    examples: ['Calcul devis client', 'Imputation reçus', 'Export PDF/Word/Excel'],
  },
  {
    domain: 'cms_websites',
    label: 'Sites Web, Blogs & Boutiques (CMS)',
    description: 'Rédaction, mise à jour de fiches produits, gestion de stock WooCommerce/Shopify et publication d’articles.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Publier un article de presse', 'Mettre à jour un tarif ou stock', 'Corriger une page'],
  },
  {
    domain: 'social_publishing',
    label: 'Réseaux Sociaux & Communautés',
    description: 'Publication programmée et modération sur Facebook, Instagram, TikTok, LinkedIn et canaux Telegram.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Poster les visuels planifiés', 'Répondre aux commentaires', 'Animer le canal presse'],
  },
  {
    domain: 'messaging_crm',
    label: 'Messagerie Client (WhatsApp & E-mails)',
    description: 'Réponse directe aux demandes entrantes des clients, envoi de devis chiffrés et prise de rendez-vous.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Répondre sur WhatsApp Business', 'Envoyer un devis par e-mail', 'Qualifier un prospect'],
  },
  {
    domain: 'whatsads_campaigns',
    label: 'Publicités WhatsAds & Budget Wallet',
    description: 'Création de créatifs Studio IA, lancement d’annonces et approbation Autopilot dans la limite du plafond fixé.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Lancer une promo Flash 48h', 'Approuver une hausse de budget Autopilot', 'Reciblage SEO'],
  },
  {
    domain: 'pc_mobile_software',
    label: 'Logiciels PC, Mac & Appareils Compagnons',
    description: 'Manipulation encadrée de vos logiciels de bureau et dossiers locaux autorisés avec point de restauration.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Saisir dans Excel/Sage', 'Organiser les dossiers locaux', 'Capturer l’état avant action'],
  },
  {
    domain: 'seo_dev_patches',
    label: 'Atelier SEO & Correctifs Techniques',
    description: 'Audits techniques en 32 points, optimisation de balises JSON-LD et préparation de correctifs en staging.',
    enabled: true,
    level: 'draft_and_prepare',
    riskCap: 'B',
    examples: ['Audit visibilité Google', 'Préparer un diff SEO en staging', 'Corriger balises méta'],
  },
];

export const DEFAULT_BLACKOUT_RED_LINES: AbsenceRedLineKey[] = [
  'no_account_deletion',
  'no_password_change',
  'no_bulk_client_export',
  'no_irreversible_bank_wire',
];

function sanitizeMandateFromDb(orgId: string, raw: any): OrgAbsenceDelegationMandate | null {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  return {
    id: String(raw.id),
    organizationId: String(raw.organizationId || orgId),
    active: Boolean(raw.active),
    targetScope: raw.targetScope === 'single_agent' || raw.targetScope === 'selected_agents' ? raw.targetScope : 'all_agents',
    agentId: raw.agentId ? String(raw.agentId) : null,
    agentName: raw.agentName ? String(raw.agentName) : null,
    selectedAgentIds: Array.isArray(raw.selectedAgentIds) ? raw.selectedAgentIds.map(String) : [],
    delegationType:
      raw.delegationType === 'full_autopilot' || raw.delegationType === 'hybrid_risk'
        ? raw.delegationType
        : 'supervisor_agent',
    supervisorAgentId: raw.supervisorAgentId ? String(raw.supervisorAgentId) : null,
    supervisorAgentName: raw.supervisorAgentName ? String(raw.supervisorAgentName) : null,
    deviceScope:
      raw.deviceScope === 'full_workspace' || raw.deviceScope === 'selected_apps' ? raw.deviceScope : 'none',
    syncDevices: raw.syncDevices !== false,
    cmsAutopilotMode:
      raw.cmsAutopilotMode === 'autopilot' || raw.cmsAutopilotMode === 'semi_autonomous'
        ? raw.cmsAutopilotMode
        : 'keep',
    grantedAccessModules:
      Array.isArray(raw.grantedAccessModules) && raw.grantedAccessModules.length > 0
        ? raw.grantedAccessModules
        : DEFAULT_ABSENCE_ACCESS_MODULES,
    allowVaultUploadAndExport: raw.allowVaultUploadAndExport !== false,
    allowWhatsAdsSpend: Boolean(raw.allowWhatsAdsSpend),
    blackoutRedLines: Array.isArray(raw.blackoutRedLines) ? raw.blackoutRedLines : DEFAULT_BLACKOUT_RED_LINES,
    durationLabel: String(raw.durationLabel || '4 heures'),
    durationMinutes: Number(raw.durationMinutes || 240),
    startsAt: String(raw.startsAt || new Date().toISOString()),
    expiresAt: String(raw.expiresAt || new Date(Date.now() + 240 * 60_000).toISOString()),
    maxBudgetMinor: Math.max(0, Number(raw.maxBudgetMinor || 0)),
    reason: String(raw.reason || 'Absence du patron'),
    emergencyFreezeKey: String(raw.emergencyFreezeKey || 'HALT-LOCKED'),
    grantedByUserId: raw.grantedByUserId ? String(raw.grantedByUserId) : null,
    revokedAt: raw.revokedAt ? String(raw.revokedAt) : null,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : null,
  };
}

async function persistMandateToOrgDb(orgId: string, mandate: OrgAbsenceDelegationMandate): Promise<void> {
  memOrgAbsenceMandates.set(orgId, mandate);
  const admin = getSupabaseAdmin();
  if (!admin) return;
  try {
    const { error } = await admin
      .from('organizations')
      .update({
        absence_mandate: mandate,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orgId);
    if (error) {
      console.warn('[AbsenceDelegation] Échec sauvegarde absence_mandate:', error.message);
    }
  } catch (err: any) {
    console.warn('[AbsenceDelegation] Erreur réseau sauvegarde absence_mandate:', err?.message || err);
  }
}

export async function getOrgAbsenceMandate(
  orgId: string,
  includeInactive = false,
): Promise<OrgAbsenceDelegationMandate | null> {
  let mandate = memOrgAbsenceMandates.get(orgId) || null;

  if (!mandate) {
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const { data, error } = await admin
          .from('organizations')
          .select('absence_mandate')
          .eq('id', orgId)
          .maybeSingle();
        if (!error && data?.absence_mandate) {
          mandate = sanitizeMandateFromDb(orgId, data.absence_mandate);
          if (mandate) memOrgAbsenceMandates.set(orgId, mandate);
        }
      } catch {
        // ignore if column missing
      }
    }
  }

  if (
    mandate?.active &&
    mandate.expiresAt &&
    !Number.isNaN(Date.parse(mandate.expiresAt)) &&
    Date.parse(mandate.expiresAt) <= Date.now()
  ) {
    await revokeOrExpireOrgAbsenceMandate(orgId, 'scheduler-engine', true);
    mandate = memOrgAbsenceMandates.get(orgId) || null;
  }

  if (!includeInactive && mandate && !mandate.active) {
    return null;
  }
  return mandate;
}

function doesAgentMatchMandate(agentId: string | null | undefined, mandate: OrgAbsenceDelegationMandate): boolean {
  if (mandate.targetScope === 'all_agents') return true;
  if (mandate.targetScope === 'single_agent') return Boolean(agentId && mandate.agentId === agentId);
  if (mandate.targetScope === 'selected_agents') {
    return Boolean(agentId && (mandate.selectedAgentIds || []).includes(agentId));
  }
  return false;
}

async function syncMandateToConnectedPlatforms(params: {
  orgId: string;
  userId: string;
  mandate: OrgAbsenceDelegationMandate;
  agents: AgentRecord[];
}): Promise<{ syncedDevices: number; syncedConnectors: number; policiesCreated: number }> {
  const { orgId, userId, mandate, agents } = params;
  let syncedDevices = 0;
  let syncedConnectors = 0;
  let policiesCreated = 0;

  // 1. Synchronize PC / Mac / Mobile Companion Devices & 2. Website / CMS Connectors
  const state46 = await phase46Repo
    .getState(orgId)
    .catch(() => ({ devices: [] as CompanionDevice[], cmsConnections: [] as CmsConnection[] }));

  try {
    const devices: CompanionDevice[] = state46.devices || [];
    const shouldActivateDevices =
      mandate.active &&
      mandate.syncDevices !== false &&
      mandate.deviceScope &&
      mandate.deviceScope !== 'none';

    for (const dev of devices) {
      const matchesAgent = !dev.assignedAgentId || doesAgentMatchMandate(dev.assignedAgentId, mandate);
      if (!matchesAgent && mandate.active) continue;

      const nextDeviceMandate: DeviceDelegationMandate = shouldActivateDevices
        ? {
            active: true,
            scope: mandate.deviceScope === 'full_workspace' ? 'full_workspace' : 'selected_apps',
            grantedAt: mandate.startsAt,
            expiresAt: mandate.expiresAt,
            durationLabel: mandate.durationLabel,
            autoSnapshotEnabled: true,
            emergencyFreezeKey: mandate.emergencyFreezeKey,
            reason: `Synchronisé avec le Mandat d’Absence : ${mandate.reason}`,
          }
        : {
            active: false,
            scope: 'selected_apps',
            autoSnapshotEnabled: true,
            emergencyFreezeKey: mandate.emergencyFreezeKey,
            revokedAt: new Date().toISOString(),
            reason: 'Mandat d’absence désactivé ou révoqué',
          };

      await phase46Repo.updateDevice(orgId, dev.id, {
        autonomyMode: shouldActivateDevices ? 'absence_delegation' : 'assistant',
        delegationMandate: nextDeviceMandate,
            actionTimeline: [
          {
            id: `tl-${crypto.randomUUID().slice(0, 8)}`,
            softwareName: 'Synchronisation Mandat Absence',
            actionSummary: shouldActivateDevices
              ? `Mandat synchronisé (${mandate.durationLabel} · ${mandate.deviceScope === 'full_workspace' ? 'Carte blanche espace' : 'Logiciels autorisés'})`
              : 'Retour automatique au mode assistant encadré',
            status: 'completed' as const,
            snapshotAvailable: false,
            duringAbsence: Boolean(shouldActivateDevices),
            createdAt: new Date().toISOString(),
          },
          ...(dev.actionTimeline || []),
        ].slice(0, 50),
      });
      syncedDevices++;

      if (dev.assignedAgentId) {
        await deviceAutopilotEngine
          .notifyAgentDeskDelegationChanged({
            organizationId: orgId,
            agentId: dev.assignedAgentId,
            deviceName: dev.deviceName,
            mandate: nextDeviceMandate,
          })
          .catch(() => null);
      }
    }
  } catch {
    // non-blocking
  }

  // 2. Synchronize Website / CMS / Social / Messaging Connectors
  try {
    const connections: CmsConnection[] = state46.cmsConnections || [];
    const admin = getSupabaseAdmin();
    const targetMode =
      !mandate.active
        ? 'assistant'
        : mandate.cmsAutopilotMode && mandate.cmsAutopilotMode !== 'keep'
          ? mandate.cmsAutopilotMode
          : mandate.delegationType === 'full_autopilot'
            ? 'autopilot'
            : 'semi_autonomous';

    for (const conn of connections) {
      if (conn.assignedAgentId && !doesAgentMatchMandate(conn.assignedAgentId, mandate) && mandate.active) {
        continue;
      }
      if (admin) {
        await admin
          .from('cms_connections')
          .update({ autonomy_level: targetMode })
          .eq('id', conn.id)
          .eq('organization_id', orgId);
      }
      syncedConnectors++;
    }
  } catch {
    // non-blocking
  }

  // 3. Synchronize explicit PermissionPolicies for enabled Mission Access Modules
  if (mandate.active) {
    try {
      const enabledModules = (mandate.grantedAccessModules || []).filter((m) => m.enabled);
      const targetAgents = agents.filter((a) => doesAgentMatchMandate(a.id, mandate));
      let existingPolicies: Array<{ agentId: string; compiledSummary: string }> = [];
      const admin = getSupabaseAdmin();
      if (admin) {
        const { data: dbPerms } = await admin
          .from('permission_policies')
          .select('agent_id, compiled_summary')
          .eq('organization_id', orgId);
        if (Array.isArray(dbPerms) && dbPerms.length > 0) {
          existingPolicies = dbPerms.map((r: any) => ({
            agentId: String(r.agent_id || ''),
            compiledSummary: String(r.compiled_summary || ''),
          }));
        }
      }

      for (const ag of targetAgents.slice(0, 12)) {
        // Avoid duplicating identical active absence policy per turn
        const summaryTag = `[ABSENCE-${mandate.id.slice(0, 8)}]`;
        const already = existingPolicies.some((p) => p.agentId === ag.id && p.compiledSummary.includes(summaryTag));
        if (already || enabledModules.length === 0) continue;

        const accessLevels: AccessLevel[] = ['read', 'create'];
        if (enabledModules.some((m) => m.level === 'full_execute')) {
          accessLevels.push('update', 'execute', 'publish');
        }
        const highestRisk: RiskClass = enabledModules.some((m) => m.riskCap === 'D' || m.riskCap === 'E')
          ? 'D'
          : enabledModules.some((m) => m.riskCap === 'C')
            ? 'C'
            : 'B';

        await repository.createPermissionPolicy(userId, {
          organizationId: orgId,
          agentId: ag.id,
          naturalLanguageRule: `Mandat d’absence (${mandate.durationLabel}) : ${enabledModules.map((m) => m.label).join(', ')}`,
          compiledSummary: `${summaryTag} Accès missions en absence : ${enabledModules
            .map((m) => `${m.label} (${m.level})`)
            .join(' | ')}`,
          accessLevels,
          scopeType: 'organization',
          scopeTarget: `absence_${mandate.targetScope}`,
          riskClass: highestRisk,
          requiresExplicitApproval: mandate.delegationType !== 'full_autopilot',
          expiresAt: mandate.expiresAt,
        });
        policiesCreated++;
      }
    } catch {
      // non-blocking
    }
  }

  return { syncedDevices, syncedConnectors, policiesCreated };
}

export async function saveOrgAbsenceMandate(input: {
  organizationId: string;
  userId: string;
  agents: AgentRecord[];
  targetScope?: 'single_agent' | 'selected_agents' | 'all_agents';
  agentId?: string | null;
  selectedAgentIds?: string[];
  delegationType?: 'supervisor_agent' | 'full_autopilot' | 'hybrid_risk';
  supervisorAgentId?: string | null;
  deviceScope?: 'none' | 'selected_apps' | 'full_workspace';
  syncDevices?: boolean;
  cmsAutopilotMode?: 'keep' | 'semi_autonomous' | 'autopilot';
  grantedAccessModules?: AbsenceMissionAccessGrant[];
  allowVaultUploadAndExport?: boolean;
  allowWhatsAdsSpend?: boolean;
  blackoutRedLines?: AbsenceRedLineKey[];
  durationMinutes?: number;
  durationLabel?: string;
  maxBudgetMinor?: number;
  reason?: string;
}): Promise<{
  mandate: OrgAbsenceDelegationMandate;
  syncStats: { syncedDevices: number; syncedConnectors: number; policiesCreated: number };
}> {
  const targetScope =
    input.targetScope === 'single_agent' || input.targetScope === 'selected_agents'
      ? input.targetScope
      : 'all_agents';
  const agentId = input.agentId ? String(input.agentId) : null;
  const selectedAgentIds = Array.isArray(input.selectedAgentIds)
    ? input.selectedAgentIds.map(String)
    : [];
  const delegationType =
    input.delegationType === 'full_autopilot' || input.delegationType === 'hybrid_risk'
      ? input.delegationType
      : 'supervisor_agent';
  const supervisorAgentId = input.supervisorAgentId ? String(input.supervisorAgentId) : null;
  const durationMinutes = Math.max(15, Math.min(43200, Number(input.durationMinutes || 240))); // 15 min up to 30 days
  const durationLabel = String(
    input.durationLabel || `${Math.round(durationMinutes / 60)} heure(s)`,
  ).trim();
  const reason = String(input.reason || 'Déplacement ou absence du patron').trim();
  const maxBudgetMinor = Math.max(0, Number(input.maxBudgetMinor || 0));

  const targetAgent = agentId ? input.agents.find((a) => a.id === agentId) : null;
  const supervisorAgent = supervisorAgentId
    ? input.agents.find((a) => a.id === supervisorAgentId)
    : null;

  const startsAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
  const emergencyFreezeKey = `HALT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  const grantedAccessModules =
    Array.isArray(input.grantedAccessModules) && input.grantedAccessModules.length > 0
      ? input.grantedAccessModules
      : DEFAULT_ABSENCE_ACCESS_MODULES;

  const mandate: OrgAbsenceDelegationMandate = {
    id: `mnd-${crypto.randomUUID()}`,
    organizationId: input.organizationId,
    active: true,
    targetScope,
    agentId: targetAgent ? targetAgent.id : null,
    agentName: targetAgent ? targetAgent.name : null,
    selectedAgentIds,
    delegationType,
    supervisorAgentId: supervisorAgent ? supervisorAgent.id : null,
    supervisorAgentName: supervisorAgent
      ? `${supervisorAgent.name} (${supervisorAgent.roleTitle})`
      : null,
    deviceScope: input.deviceScope || 'selected_apps',
    syncDevices: input.syncDevices !== false,
    cmsAutopilotMode: input.cmsAutopilotMode || 'semi_autonomous',
    grantedAccessModules,
    allowVaultUploadAndExport: input.allowVaultUploadAndExport !== false,
    allowWhatsAdsSpend: Boolean(input.allowWhatsAdsSpend),
    blackoutRedLines:
      Array.isArray(input.blackoutRedLines) && input.blackoutRedLines.length > 0
        ? input.blackoutRedLines
        : DEFAULT_BLACKOUT_RED_LINES,
    durationLabel,
    durationMinutes,
    startsAt,
    expiresAt,
    maxBudgetMinor,
    reason,
    emergencyFreezeKey,
    grantedByUserId: input.userId,
    revokedAt: null,
    updatedAt: startsAt,
  };

  await persistMandateToOrgDb(input.organizationId, mandate);

  const syncStats = await syncMandateToConnectedPlatforms({
    orgId: input.organizationId,
    userId: input.userId,
    mandate,
    agents: input.agents,
  });

  await repository
    .recordAudit(input.organizationId, {
      actorType: 'human',
      actorId: input.userId,
      action: 'org.absence_delegation.granted',
      targetType: 'agent_desk',
      targetId: mandate.id,
      riskClass: delegationType === 'full_autopilot' ? 'D' : 'C',
      decision: 'approved',
      metadata: {
        mandateId: mandate.id,
        durationMinutes,
        expiresAt,
        delegationType,
        supervisorAgentName: mandate.supervisorAgentName,
        maxBudgetMinor,
        enabledAccessDomains: grantedAccessModules.filter((m) => m.enabled).map((m) => `${m.domain}:${m.level}`),
        syncedDevices: syncStats.syncedDevices,
        syncedConnectors: syncStats.syncedConnectors,
        freezeKey: emergencyFreezeKey,
      },
    })
    .catch(() => null);

  return { mandate, syncStats };
}

export async function revokeOrExpireOrgAbsenceMandate(
  orgId: string,
  actorId: string,
  isAutoExpiry = false,
): Promise<void> {
  const current = memOrgAbsenceMandates.get(orgId) || (await getOrgAbsenceMandate(orgId, true));
  const nowIso = new Date().toISOString();

  if (current) {
    const updated: OrgAbsenceDelegationMandate = {
      ...current,
      active: false,
      revokedAt: nowIso,
      updatedAt: nowIso,
    };
    await persistMandateToOrgDb(orgId, updated);

    const agents = await repository.listAgents(orgId).catch(() => []);
    await syncMandateToConnectedPlatforms({
      orgId,
      userId: actorId,
      mandate: updated,
      agents,
    });

    await repository
      .recordAudit(orgId, {
        actorType: isAutoExpiry ? 'system' : 'human',
        actorId,
        action: isAutoExpiry ? 'org.absence_delegation.auto_expired' : 'org.absence_delegation.revoked',
        targetType: 'agent_desk',
        targetId: current.id,
        riskClass: 'B',
        decision: 'approved',
        metadata: {
          mandateId: current.id,
          revokedAt: nowIso,
          reason: isAutoExpiry ? 'Expiration automatique du minuteur d’absence' : 'Révocation manuelle par le patron',
        },
      })
      .catch(() => null);
  }
}

export async function checkAndExpireOrgAbsenceMandates(): Promise<number> {
  const now = Date.now();
  let expiredCount = 0;

  // Check active Supabase org mandates too so even after server restart, elapsed mandates expire
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('organizations')
        .select('id, absence_mandate')
        .not('absence_mandate', 'is', null)
        .limit(100);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const parsed = sanitizeMandateFromDb(String(row.id), row.absence_mandate);
          if (parsed && !memOrgAbsenceMandates.has(String(row.id))) {
            memOrgAbsenceMandates.set(String(row.id), parsed);
          }
        }
      }
    } catch {
      // ignore if column pending
    }
  }

  for (const [orgId, mandate] of memOrgAbsenceMandates.entries()) {
    if (
      mandate.active &&
      mandate.expiresAt &&
      !Number.isNaN(Date.parse(mandate.expiresAt)) &&
      Date.parse(mandate.expiresAt) <= now
    ) {
      await revokeOrExpireOrgAbsenceMandate(orgId, 'scheduler-engine', true);
      expiredCount++;
    }
  }
  return expiredCount;
}

export async function getAbsenceIntendanceReport(orgId: string): Promise<AbsenceIntendanceReport> {
  const mandate = await getOrgAbsenceMandate(orgId, true);
  const periodStart = mandate?.startsAt || new Date(Date.now() - 7 * 86400_000).toISOString();
  const periodEnd = new Date().toISOString();

  const [snapshot, state46] = await Promise.all([
    repository.getOrganizationSchedulerSnapshot(orgId).catch(() => null),
    phase46Repo
      .getState(orgId)
      .catch(() => ({ devices: [] as CompanionDevice[], cmsConnections: [] as CmsConnection[] })),
  ]);

  let auditLogs: AuditLogRecord[] = [];
  let allMissions: Array<{ status: string; creditsSpent: number; createdAt: string }> = (
    snapshot?.missions || []
  ).map((m) => ({
    status: m.status,
    creditsSpent: Number(m.creditsSpent || 0),
    createdAt: m.createdAt,
  }));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const [auditRes, missRes] = await Promise.all([
        admin
          .from('audit_logs')
          .select('*')
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
          .limit(60),
        admin
          .from('missions')
          .select('status, credits_spent, created_at')
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
          .limit(80),
      ]);
      if (!auditRes.error && Array.isArray(auditRes.data) && auditRes.data.length > 0) {
        auditLogs = auditRes.data.map((r: any) => ({
          id: String(r.id),
          organizationId: String(r.organization_id || orgId),
          actorType: (r.actor_type || 'system') as AuditLogRecord['actorType'],
          actorId: String(r.actor_id || 'system'),
          action: String(r.action || ''),
          targetType: String(r.target_type || ''),
          targetId: String(r.target_id || ''),
          riskClass: (r.risk_class || 'B') as RiskClass,
          decision: (r.decision || 'approved') as AuditLogRecord['decision'],
          metadata: (r.metadata || {}) as Record<string, unknown>,
          createdAt: String(r.created_at || new Date().toISOString()),
        }));
      }
      if (!missRes.error && Array.isArray(missRes.data) && missRes.data.length > 0) {
        allMissions = missRes.data.map((r: any) => ({
          status: String(r.status || 'completed'),
          creditsSpent: Number(r.credits_spent || 0),
          createdAt: String(r.created_at || new Date().toISOString()),
        }));
      }
    } catch {
      // keep fallback
    }
  }

  const devices: CompanionDevice[] = state46.devices || [];
  const connectors: CmsConnection[] = state46.cmsConnections || [];

  const startMs = Date.parse(periodStart) || 0;
  const recentAudit = auditLogs
    .filter((a: AuditLogRecord) => (Date.parse(a.createdAt) || 0) >= startMs)
    .slice(0, 25);

  const recentMissions = allMissions.filter((m) => (Date.parse(m.createdAt) || 0) >= startMs);

  return {
    mandateId: mandate?.id || null,
    periodStart,
    periodEnd,
    actionsCount: recentAudit.length,
    approvedByDelegationCount: recentAudit.filter(
      (a: AuditLogRecord) => a.action.includes('absence') || a.action.includes('approved') || a.decision === 'approved',
    ).length,
    softwareActionsCount: recentAudit.filter(
      (a: AuditLogRecord) => a.action.includes('device') || a.action.includes('software'),
    ).length,
    missionsCompletedCount: recentMissions.filter((m) => m.status === 'completed').length,
    campaignsPreparedCount: recentAudit.filter(
      (a: AuditLogRecord) => a.action.includes('whatsads') || a.action.includes('campaign'),
    ).length,
    estimatedCreditsUsed: recentMissions.reduce(
      (acc: number, m) => acc + Number(m.creditsSpent || 0),
      0,
    ),
    syncedDevicesCount: devices.filter((d: CompanionDevice) => d.delegationMandate?.active).length,
    syncedConnectorsCount: connectors.filter(
      (c: CmsConnection) => c.autonomyLevel === 'autopilot' || c.autonomyLevel === 'semi_autonomous',
    ).length,
    recentEvents: recentAudit.slice(0, 12).map((a: AuditLogRecord) => ({
      id: a.id,
      action: a.action,
      actorId: a.actorId,
      riskClass: a.riskClass,
      decision: a.decision,
      createdAt: a.createdAt,
      summary:
        typeof a.metadata?.reason === 'string'
          ? a.metadata.reason
          : typeof a.metadata?.scopeTarget === 'string'
            ? `Portée : ${a.metadata.scopeTarget}`
            : a.action,
    })),
  };
}

export async function buildActiveAbsencePromptDirectives(
  organizationId: string,
  agentId?: string | null,
): Promise<string> {
  const mandate = await getOrgAbsenceMandate(organizationId, false);
  if (!mandate || !mandate.active) return '';
  if (agentId && !doesAgentMatchMandate(agentId, mandate)) return '';

  const enabledModules = (mandate.grantedAccessModules || []).filter((m) => m.enabled);
  const blockedModules = (mandate.grantedAccessModules || []).filter((m) => !m.enabled);

  return [
    `⚠️ MANDAT D'ABSENCE & DÉLÉGATION ACTIF (${mandate.durationLabel} · jusqu'au ${new Date(mandate.expiresAt).toLocaleString('fr-FR')}) :`,
    `- Motif : ${mandate.reason}`,
    `- Mode de décision : ${
      mandate.delegationType === 'full_autopilot'
        ? 'PLEINS POUVOIRS AUTONOMES (Autopilot 5/5) — tu exécutes et finalises les actions autorisées sans attendre.'
        : mandate.delegationType === 'hybrid_risk'
          ? `MODE ÉQUILIBRÉ — tu exécutes directement jusqu'au risque C et soumets les actions D/E à ${mandate.supervisorAgentName || 'ton superviseur'}.`
          : `DÉLÉGATION HIÉRARCHIQUE — soumets les validations sensibles à ${mandate.supervisorAgentName || 'l’Agent Superviseur'}.`
    }`,
    enabledModules.length > 0
      ? `- ACCÈS MISSIONS EXPLICITEMENT ACCORDÉS EN ABSENCE : ${enabledModules
          .map((m) => `${m.label} [${m.level === 'full_execute' ? 'EXÉCUTION AUTONOME' : m.level === 'draft_and_prepare' ? 'PRÉPARER/BROUILLON' : 'LECTURE SEULE'}]`)
          .join(' ; ')}`
      : '- Aucun accès externe accordé : prépare uniquement des brouillons internes.',
    blockedModules.length > 0
      ? `- DOMAINES NON AUTORISÉS (NE PAS AGIR DESSUS) : ${blockedModules.map((m) => m.label).join(', ')}`
      : '',
    `- Plafond financier autorisé : ${mandate.maxBudgetMinor} (strictement infranchissable).`,
    `- Lignes rouges absolues : ${(mandate.blackoutRedLines || []).join(', ')}.`,
  ]
    .filter(Boolean)
    .join('\n');
}
