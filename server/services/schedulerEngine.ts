import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { phase46Repo } from './repositoryPhase46.ts';
import { deviceAutopilotEngine } from './deviceAutopilotEngine.ts';
import { repository } from './repository.ts';
import {
  activateDueScheduledMeetings,
  autoResumeDueDeskTasks,
  ensureDirectThreadForAgent,
  postSiteAutopilotWelcomeToDesk,
} from './agentDeskEngine.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';
import { processDueProactiveJobs } from './proactiveQueueAndSwarm.ts';

export interface SchedulerStatus {
  active: boolean;
  intervalMs: number;
  lastTickAt: string | null;
  totalTicks: number;
  delegationsExpiredCount: number;
  scheduledMissionsCount: number;
  briefingsDispatchedCount: number;
  lastError: string | null;
}

let schedulerInterval: NodeJS.Timeout | null = null;
let isTickInProgress = false;

const state: SchedulerStatus = {
  active: false,
  intervalMs: 60000,
  lastTickAt: null,
  totalTicks: 0,
  delegationsExpiredCount: 0,
  scheduledMissionsCount: 0,
  briefingsDispatchedCount: 0,
  lastError: null,
};

const dailyBriefingKeys = new Set<string>();

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function runSchedulerTick(): Promise<{
  delegationsExpired: number;
  briefingsDispatched: number;
  missionsEvaluated: number;
}> {
  if (isTickInProgress) {
    return { delegationsExpired: 0, briefingsDispatched: 0, missionsEvaluated: 0 };
  }
  isTickInProgress = true;
  state.lastTickAt = new Date().toISOString();
  state.totalTicks++;

  let delegationsExpired = 0;
  let briefingsDispatched = 0;
  let missionsEvaluated = 0;

  try {
    const admin = getSupabaseAdmin();
    const now = Date.now();
    const todayStr = getTodayKey();

    // 1. Scan and auto-expire delegation mandates on companion devices (both Supabase & in-memory)
    const expiredDeviceIds = new Set<string>();

    if (admin) {
      const { data: devices, error } = await admin
        .from('companion_devices')
        .select('*')
        .eq('autonomy_mode', 'absence_delegation');

      if (!error && Array.isArray(devices)) {
        for (const row of devices) {
          const mandate = row.delegation_mandate;
          if (
            mandate?.active &&
            mandate.expiresAt &&
            !Number.isNaN(Date.parse(mandate.expiresAt)) &&
            Date.parse(mandate.expiresAt) <= now
          ) {
            const orgId = row.organization_id;
            const deviceId = row.id;
            expiredDeviceIds.add(deviceId);
            const updatedMandate = {
              ...mandate,
              active: false,
              revokedAt: new Date().toISOString(),
              reason: 'Expiration automatique du minuteur d’absence (Ordonnanceur système)',
            };

            await admin
              .from('companion_devices')
              .update({
                autonomy_mode: 'assistant',
                delegation_mandate: updatedMandate,
              })
              .eq('id', deviceId)
              .eq('organization_id', orgId);

            await repository.recordAudit(orgId, {
              actorType: 'system',
              actorId: 'scheduler-engine',
              action: 'device.delegation.auto_expired',
              targetType: 'companion_device',
              targetId: deviceId,
              riskClass: 'B',
              decision: 'approved',
              metadata: {
                reason: updatedMandate.reason,
                expiredAt: mandate.expiresAt,
              },
            });

            if (row.assigned_agent_id) {
              await deviceAutopilotEngine.notifyAgentDeskDelegationChanged({
                organizationId: orgId,
                agentId: row.assigned_agent_id,
                deviceName: row.device_name,
                mandate: updatedMandate,
              });
            }

            delegationsExpired++;
            state.delegationsExpiredCount++;
          }
        }
      }
    }

    // Also scan in-memory companion devices (fallback mode or preview session)
    const memDevices = phase46Repo.getMemoryDevices();
    for (const dev of memDevices) {
      if (dev.autonomyMode === 'absence_delegation' && !expiredDeviceIds.has(dev.id)) {
        const mandate = dev.delegationMandate;
        if (
          mandate?.active &&
          mandate.expiresAt &&
          !Number.isNaN(Date.parse(mandate.expiresAt)) &&
          Date.parse(mandate.expiresAt) <= now
        ) {
          const orgId = dev.organizationId;
          const updatedMandate = {
            ...mandate,
            active: false,
            revokedAt: new Date().toISOString(),
            reason: 'Expiration automatique du minuteur d’absence (Ordonnanceur système)',
          };

          await phase46Repo.updateDevice(orgId, dev.id, {
            autonomyMode: 'assistant',
            delegationMandate: updatedMandate,
          });

          if (dev.assignedAgentId) {
            await deviceAutopilotEngine.notifyAgentDeskDelegationChanged({
              organizationId: orgId,
              agentId: dev.assignedAgentId,
              deviceName: dev.deviceName,
              mandate: updatedMandate,
            });
          }

          delegationsExpired++;
          state.delegationsExpiredCount++;
        }
      }
    }

    // 2. Evaluate active agents, schedules, scheduled meetings, task auto-resume & Morning Briefings
    const activeOrgs = await repository.getAllKnownOrganizations();

    for (const org of activeOrgs) {
      const orgId = org.id;
      const planRuntime = await adminPlatformStore.getOrganizationPlanRuntime(orgId).catch(() => null);
      if (planRuntime && !planRuntime.entitlements.schedulerAutopilotEnabled) {
        continue;
      }
      const snapshot = await repository.getOrganizationSchedulerSnapshot(orgId).catch(() => null);
      if (!snapshot || !Array.isArray(snapshot.agents)) continue;

      // Activate scheduled meetings whose start time has arrived & pause participant tasks automatically
      await activateDueScheduledMeetings(orgId, snapshot.agents).catch(() => 0);
      // Auto-resume temporarily paused tasks whose resumeAt timestamp has elapsed
      await autoResumeDueDeskTasks(orgId, snapshot.agents).catch(() => 0);

      const getDatePartsInTz = (tz?: string) => {
        try {
          const safeTz = tz || 'Europe/Paris';
          const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: safeTz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            weekday: 'short',
          }).formatToParts(new Date());
          const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
          const wd = String(map.weekday || '').toLowerCase().slice(0, 3);
          const idxMap: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
          return {
            dateStr: `${map.year}-${map.month}-${map.day}`,
            dayIdx: idxMap[wd] ?? new Date().getDay(),
          };
        } catch {
          return { dateStr: todayStr, dayIdx: new Date().getDay() };
        }
      };

      const frenchDays = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
      const frenchShort = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
      const englishShort = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      const englishDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

      for (const agent of snapshot.agents) {
        if (agent.status === 'archived') continue;
        // Do not flood newly created or existing agent chats with unsolicited "Point du jour / #68 Livrable à vérifier" cards.
        // Only dispatch automated daily briefings if explicitly opted-in via ENABLE_AUTO_DAILY_BRIEFINGS=true.
        if (process.env.ENABLE_AUTO_DAILY_BRIEFINGS !== 'true') continue;
        const sched = (snapshot.schedules || []).find((s) => s.agentId === agent.id);
        const tzParts = getDatePartsInTz(sched?.timezone);
        const briefingKey = `${orgId}:${agent.id}:${tzParts.dateStr}`;
        if (dailyBriefingKeys.has(briefingKey)) continue;

        const matchesToday = (dStr: string) => {
          const clean = dStr.trim().toLowerCase();
          return (
            clean === frenchDays[tzParts.dayIdx] ||
            clean === frenchShort[tzParts.dayIdx] ||
            clean === englishShort[tzParts.dayIdx] ||
            clean === englishDays[tzParts.dayIdx]
          );
        };

        const isScheduledToday =
          !sched || sched.workDays.length === 0 || sched.workDays.some(matchesToday);

        if (isScheduledToday) {
          dailyBriefingKeys.add(briefingKey);
          const existingThread = await ensureDirectThreadForAgent(orgId, agent).catch(() => null);
          const alreadyPostedToday = Boolean(
            existingThread?.messages?.some(
              (m) =>
                m.senderType === 'agent' &&
                m.createdAt?.slice(0, 10) === todayStr &&
                m.content?.startsWith('Point du jour'),
            ),
          );
          if (alreadyPostedToday) continue;

          await postSiteAutopilotWelcomeToDesk({
            organizationId: orgId,
            agent,
            messageContent: `Point du jour (${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}) : Prêt à exécuter vos consignes prioritaires. Horaires de service : ${sched ? `${sched.startTime} à ${sched.endTime}` : '09:00 - 18:00'}.`,
            taskTitle: `Prise de poste : ${agent.roleTitle}`,
            taskDescription: `Prise de poste selon les horaires configurés.`,
            taskJustification: `Ordonnancement automatique du Bureau IA selon les horaires de travail configurés.`,
            createTask: false,
          }).catch(() => undefined);

          briefingsDispatched++;
          state.briefingsDispatchedCount++;
        }
      }

      // Check active missions
      const missions = (snapshot.missions || []).filter((m) => m.status === 'running');
      missionsEvaluated += missions.length;
      state.scheduledMissionsCount = missionsEvaluated;
    }

    // 3. Process durable multi-instance Render-safe proactive job queue
    const proactiveProcessed = await processDueProactiveJobs(6).catch(() => 0);
    missionsEvaluated += proactiveProcessed;

    // 4. Auto-expire workspace absence & delegation mandates whose duration has elapsed
    try {
      const { checkAndExpireOrgAbsenceMandates } = await import('./absenceDelegationService.ts');
      const orgAbsenceExpired = await checkAndExpireOrgAbsenceMandates();
      delegationsExpired += orgAbsenceExpired;
      state.delegationsExpiredCount += orgAbsenceExpired;
    } catch {
      // non-blocking
    }

    state.lastError = null;
    return { delegationsExpired, briefingsDispatched, missionsEvaluated };
  } catch (err: any) {
    state.lastError = err?.message || 'Erreur exécution ordonnanceur.';
    return { delegationsExpired, briefingsDispatched, missionsEvaluated };
  } finally {
    isTickInProgress = false;
  }
}

export function startWorkforceScheduler(intervalMs = 300000): void {
  if (schedulerInterval) return;
  const safeIntervalMs = Math.max(60000, intervalMs);
  state.active = true;
  state.intervalMs = safeIntervalMs;
  // Run first tick after 15s to allow server initialization
  setTimeout(() => {
    void runSchedulerTick();
  }, 15000).unref();
  schedulerInterval = setInterval(() => {
    void runSchedulerTick();
  }, safeIntervalMs);
  schedulerInterval.unref();
}

export function stopWorkforceScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
  state.active = false;
}

export function getSchedulerStatus(): SchedulerStatus {
  return { ...state };
}

export async function runSchedulerTickManually(): Promise<{
  status: SchedulerStatus;
  tickResult: { delegationsExpired: number; briefingsDispatched: number; missionsEvaluated: number };
}> {
  const tickResult = await runSchedulerTick();
  return { status: getSchedulerStatus(), tickResult };
}
