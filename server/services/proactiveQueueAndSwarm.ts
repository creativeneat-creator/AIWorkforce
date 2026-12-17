import crypto from 'node:crypto';
import type {
  AgentSwarmRunRecord,
  ProactiveJobRecord,
  SwarmStepTrace,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { repository } from './repository.ts';
import { generateUnifiedAiTextOrJson } from './unifiedAiBrain.ts';
import { ensureDirectThreadForAgent, postSiteAutopilotWelcomeToDesk } from './agentDeskEngine.ts';
import {
  PROACTIVE_MAX_ACTIVE_FREE,
  PROACTIVE_MIN_CRON_FREE,
  PROACTIVE_MIN_CRON_PAID,
  SWARMS_DAILY_FREE_LIMIT,
  getNextGenEconomyPolicy,
} from './economyPolicy.ts';

const INSTANCE_ID = `render-${process.env.RENDER_INSTANCE_ID || crypto.randomUUID().slice(0, 8)}`;
const memJobs = new Map<string, ProactiveJobRecord>();
const memSwarms = new Map<string, AgentSwarmRunRecord[]>();

export interface SwarmTemplateSpec {
  id: string;
  title: string;
  category: string;
  description: string;
  defaultObjective: string;
  steps: Array<{ roleTitle: string; taskPrompt: string; riskClass: 'A' | 'B' | 'C' }>;
}

export const SWARM_TEMPLATES: SwarmTemplateSpec[] = [
  {
    id: 'swarm-lead-to-cash',
    title: 'Essaim Commercial → Juridique → Finance',
    category: 'Ventes & Croissance',
    description:
      'Qualification du prospect, rédaction de la proposition commerciale, vérification des clauses CGV et préparation de la facture/lien de paiement.',
    defaultObjective: 'Préparer une offre commerciale complète et un plan d’encaissement client.',
    steps: [
      {
        roleTitle: 'Directeur Commercial & Growth',
        taskPrompt: 'Analyse le besoin client et structure une offre commerciale convaincante avec arguments ROI.',
        riskClass: 'A',
      },
      {
        roleTitle: 'Juriste Contrats & Conformité',
        taskPrompt: 'Vérifie les clauses de garantie, délais de livraison, responsabilité et modalités de paiement.',
        riskClass: 'B',
      },
      {
        roleTitle: 'Expert-Comptable & Finance',
        taskPrompt: 'Calcule la ventilation HT/TVA, l’échéancier de paiement et prépare le récapitulatif de facturation.',
        riskClass: 'B',
      },
    ],
  },
  {
    id: 'swarm-seo-content-factory',
    title: 'Essaim SEO → Rédaction → Publication Web',
    category: 'Marketing & SEO',
    description:
      'Recherche de mots-clés à forte intention, rédaction structurée SEO/E-E-A-T, métadonnées JSON-LD et plan de diffusion omnicanal.',
    defaultObjective: 'Produire un dossier éditorial SEO prêt à publier avec posts sociaux associés.',
    steps: [
      {
        roleTitle: 'Architecte SEO & Analytics',
        taskPrompt: 'Définis les mots-clés principaux/secondaires, la structure H1/H2/H3 et les balises Schema.org.',
        riskClass: 'A',
      },
      {
        roleTitle: 'Rédacteur Web & Copywriter',
        taskPrompt: 'Rédige le contenu complet, clair et orienté conversion selon l’architecture validée.',
        riskClass: 'A',
      },
      {
        roleTitle: 'Community Manager Omnicanal',
        taskPrompt: 'Prépare les déclinaisons LinkedIn, WhatsApp Broadcast et newsletter de lancement.',
        riskClass: 'B',
      },
    ],
  },
  {
    id: 'swarm-edu-pedagogy',
    title: 'Essaim Enseignant → Répétiteur → Suivi Parent',
    category: 'Éducation & Écoles',
    description:
      'Conception de fiche de cours alignée au programme, création d’exercices gradués et rédaction du compte rendu bienveillant pour les parents.',
    defaultObjective: 'Préparer une séance pédagogique complète sur les équations du 2nd degré.',
    steps: [
      {
        roleTitle: 'Enseignant Titulaire',
        taskPrompt: 'Élabore le plan de séance pédagogique, les notions clés et le barème de correction.',
        riskClass: 'A',
      },
      {
        roleTitle: 'Répétiteur Pédagogique',
        taskPrompt: 'Crée 3 exercices progressifs (facile, intermédiaire, défi) avec corrigés détaillés étape par étape.',
        riskClass: 'A',
      },
      {
        roleTitle: 'Conseiller Pédagogique',
        taskPrompt: 'Rédige le message de synthèse clair et motivant destiné aux parents sur WhatsApp/e-mail.',
        riskClass: 'B',
      },
    ],
  },
  {
    id: 'swarm-audit-security-ops',
    title: 'Essaim Audit Technique → Cybersécurité → Plan Action',
    category: 'Tech & Opérations',
    description:
      'Revue d’architecture, détection des risques OWASP/RGPD et feuille de route priorisée avec estimations de charge.',
    defaultObjective: 'Auditer la robustesse d’une API ou boutique en ligne avant lancement.',
    steps: [
      {
        roleTitle: 'Architecte Logiciel Senior',
        taskPrompt: 'Évalue la scalabilité, la tolérance aux pannes et les goulots d’étranglement.',
        riskClass: 'A',
      },
      {
        roleTitle: 'Ingénieur Cybersécurité SOC',
        taskPrompt: 'Liste les contrôles critiques (auth, chiffrement, SSRF, webhooks, sauvegardes).',
        riskClass: 'B',
      },
      {
        roleTitle: 'Chef de Projet Tech',
        taskPrompt: 'Consolide le plan d’action en sprints priorisés (P0, P1, P2) prêts pour l’équipe.',
        riskClass: 'A',
      },
    ],
  },
];

function mapJobRow(row: any): ProactiveJobRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    agentId: row.agent_id ?? null,
    jobType: row.job_type as ProactiveJobRecord['jobType'],
    title: String(row.title || ''),
    payload: row.payload && typeof row.payload === 'object' ? row.payload : {},
    executionMode: (row.execution_mode || row.payload?.executionMode || 'eco_only') as ProactiveJobRecord['executionMode'],
    cronMinutes: row.cron_minutes !== null && row.cron_minutes !== undefined ? Number(row.cron_minutes) : null,
    nextRunAt: String(row.next_run_at || new Date().toISOString()),
    lastRunAt: row.last_run_at ?? null,
    lockedByInstance: row.locked_by_instance ?? null,
    lockedUntil: row.locked_until ?? null,
    status: row.status as ProactiveJobRecord['status'],
    retryCount: Number(row.retry_count || 0),
    lastResultSummary: row.last_result_summary ?? null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapSwarmRow(row: any): AgentSwarmRunRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    templateId: String(row.template_id || ''),
    title: String(row.title || ''),
    objective: String(row.objective || ''),
    status: row.status as AgentSwarmRunRecord['status'],
    steps: Array.isArray(row.steps) ? row.steps : [],
    finalDeliverableMarkdown: String(row.final_deliverable_markdown || ''),
    dispatchedChannels: Array.isArray(row.dispatched_channels) ? row.dispatched_channels : [],
    billingMode: (row.billing_mode || 'eco_zero_cost') as AgentSwarmRunRecord['billingMode'],
    creditsCharged: Number(row.credits_charged || 0),
    totalDurationMs: Number(row.total_duration_ms || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function enqueueProactiveJob(input: {
  organizationId: string;
  agentId?: string | null;
  jobType: ProactiveJobRecord['jobType'];
  title: string;
  payload?: Record<string, unknown>;
  executionMode?: 'eco_only' | 'standard_paid';
  cronMinutes?: number | null;
  delaySeconds?: number;
}): Promise<ProactiveJobRecord> {
  const policy = await getNextGenEconomyPolicy(input.organizationId);
  const requestedMode: 'eco_only' | 'standard_paid' =
    input.executionMode || (policy.isFreePlan ? 'eco_only' : 'standard_paid');

  if (requestedMode === 'standard_paid' && policy.isFreePlan && policy.availableCredits < 1 && !policy.hasAnyByomConnector) {
    throw new Error(
      'Le mode Standard (Crédits) pour les tâches de fond nécessite un forfait payant ou des crédits. Sélectionnez « Mode Économie (Gratuit / BYOM) ».',
    );
  }

  const cronVal = input.cronMinutes ? Number(input.cronMinutes) : null;
  if (cronVal && cronVal > 0) {
    const minCron = policy.isFreePlan ? PROACTIVE_MIN_CRON_FREE : PROACTIVE_MIN_CRON_PAID;
    if (cronVal < minCron) {
      throw new Error(
        policy.isFreePlan
          ? `Sur le forfait Découverte gratuit, la fréquence minimale d’une tâche proactive est de ${PROACTIVE_MIN_CRON_FREE} minutes (pour économiser vos ressources). Passez au forfait Starter/Pro pour 15 minutes.`
          : `Fréquence minimale autorisée : ${minCron} minutes.`,
      );
    }
  }

  if (policy.isFreePlan) {
    const existing = await listProactiveJobs(input.organizationId);
    const activeCount = existing.filter((j) => j.status === 'pending' || j.status === 'running').length;
    if (activeCount >= PROACTIVE_MAX_ACTIVE_FREE) {
      throw new Error(
        `Plafond gratuit atteint (${PROACTIVE_MAX_ACTIVE_FREE} tâches proactives actives maximum). Exécutez/supprimez une tâche ou passez à un forfait supérieur.`,
      );
    }
  }

  const now = Date.now();
  const nextRunAt = new Date(now + Math.max(0, Number(input.delaySeconds || 0)) * 1000).toISOString();
  const nowIso = new Date(now).toISOString();

  const mergedPayload = {
    ...(input.payload || {}),
    executionMode: requestedMode,
  };

  const job: ProactiveJobRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    agentId: input.agentId ?? null,
    jobType: input.jobType,
    title: input.title.trim().slice(0, 160),
    payload: mergedPayload,
    executionMode: requestedMode,
    cronMinutes: cronVal,
    nextRunAt,
    lastRunAt: null,
    lockedByInstance: null,
    lockedUntil: null,
    status: 'pending',
    retryCount: 0,
    lastResultSummary: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  memJobs.set(job.id, job);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('proactive_job_queue').insert({
        id: job.id,
        organization_id: job.organizationId,
        agent_id: job.agentId,
        job_type: job.jobType,
        title: job.title,
        payload: job.payload,
        execution_mode: requestedMode,
        cron_minutes: job.cronMinutes,
        next_run_at: job.nextRunAt,
        status: job.status,
        retry_count: 0,
        created_at: job.createdAt,
        updated_at: job.updatedAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        // fallback attempt without execution_mode if older table lacks column
        await admin.from('proactive_job_queue').insert({
          id: job.id,
          organization_id: job.organizationId,
          agent_id: job.agentId,
          job_type: job.jobType,
          title: job.title,
          payload: job.payload,
          cron_minutes: job.cronMinutes,
          next_run_at: job.nextRunAt,
          status: job.status,
          retry_count: 0,
          created_at: job.createdAt,
          updated_at: job.updatedAt,
        });
      }
    } catch {
      // non-blocking
    }
  }

  return job;
}

export async function listProactiveJobs(
  organizationId: string,
): Promise<ProactiveJobRecord[]> {
  if (!organizationId) return [];
  const byId = new Map<string, ProactiveJobRecord>();
  for (const job of memJobs.values()) {
    if (job.organizationId === organizationId) byId.set(job.id, job);
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('proactive_job_queue')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (!error && Array.isArray(data)) {
        for (const row of data) byId.set(String(row.id), mapJobRow(row));
      }
    } catch {
      // fallback
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

async function executeSingleProactiveJob(job: ProactiveJobRecord): Promise<string> {
  const promptText =
    typeof job.payload?.prompt === 'string' && job.payload.prompt.trim()
      ? job.payload.prompt.trim()
      : `Exécute la tâche proactive planifiée : "${job.title}". Produis un compte rendu opérationnel structuré.`;

  const execMode = (job.executionMode || job.payload?.executionMode || 'eco_only') as 'eco_only' | 'standard_paid';
  const ecoOnly = execMode === 'eco_only';

  if (job.jobType === 'swarm_workflow') {
    const templateId = String(job.payload?.templateId || 'swarm-lead-to-cash');
    const swarm = await runAgentSwarm({
      organizationId: job.organizationId,
      templateId,
      objective: promptText,
      mode: execMode,
    });
    return `Essaim « ${swarm.title} » terminé (${swarm.steps.length} étapes · ${swarm.creditsCharged || 0} cr.).`;
  }

  const aiOut = await generateUnifiedAiTextOrJson({
    organizationId: job.organizationId,
    agentId: job.agentId || undefined,
    ecoOnly,
    prompt: promptText,
    operationLabel: `Tâche proactive (${ecoOnly ? 'Mode Éco 0€' : 'Standard'}) : ${job.title}`,
  });

  if (job.agentId) {
    const ag = await repository.findAgentById(job.agentId, job.organizationId).catch(() => null);
    if (ag) {
      await ensureDirectThreadForAgent(job.organizationId, ag).catch(() => undefined);
      await postSiteAutopilotWelcomeToDesk({
        organizationId: job.organizationId,
        agent: ag,
        messageContent: `[Veille Proactive · ${job.title}]\n\n${aiOut.text.slice(0, 1800)}`,
        taskTitle: job.title,
        taskDescription: promptText,
        taskJustification: 'Exécution distribuée par la file proactive durable (Render-safe).',
        createTask: false,
      }).catch(() => undefined);
    }
  }

  return aiOut.text.slice(0, 320);
}

export async function runProactiveJobImmediately(
  organizationId: string,
  jobId: string,
): Promise<ProactiveJobRecord> {
  const jobs = await listProactiveJobs(organizationId);
  const job = jobs.find((j) => j.id === jobId);
  if (!job) throw new Error('Tâche proactive introuvable.');

  const nowIso = new Date().toISOString();
  let summary = '';
  let nextStatus: ProactiveJobRecord['status'] = 'completed';
  try {
    summary = await executeSingleProactiveJob(job);
  } catch (err: any) {
    summary = err?.message || 'Erreur lors de l’exécution proactive.';
    nextStatus = 'failed';
  }

  const nextRunAt =
    job.cronMinutes && job.cronMinutes > 0
      ? new Date(Date.now() + job.cronMinutes * 60_000).toISOString()
      : job.nextRunAt;

  const updated: ProactiveJobRecord = {
    ...job,
    status: job.cronMinutes && job.cronMinutes > 0 ? 'pending' : nextStatus,
    lastRunAt: nowIso,
    nextRunAt,
    lockedByInstance: null,
    lockedUntil: null,
    lastResultSummary: summary,
    updatedAt: nowIso,
  };
  memJobs.set(updated.id, updated);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('proactive_job_queue')
        .update({
          status: updated.status,
          last_run_at: updated.lastRunAt,
          next_run_at: updated.nextRunAt,
          locked_by_instance: null,
          locked_until: null,
          last_result_summary: updated.lastResultSummary,
          updated_at: updated.updatedAt,
        })
        .eq('id', updated.id);
    } catch {
      // non-blocking
    }
  }

  return updated;
}

/**
 * Distributed DB-backed polling worker safe across Render restarts and horizontal scaling.
 * Uses optimistic instance leases (`locked_by_instance` + `locked_until`) so two instances never double-run the same job.
 */
export async function processDueProactiveJobs(limit = 5): Promise<number> {
  const nowIso = new Date().toISOString();
  const lockUntilIso = new Date(Date.now() + 180_000).toISOString();
  let processed = 0;

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('proactive_job_queue')
        .select('*')
        .eq('status', 'pending')
        .lte('next_run_at', nowIso)
        .or(`locked_until.is.null,locked_until.lt.${nowIso}`)
        .order('next_run_at', { ascending: true })
        .limit(limit);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const job = mapJobRow(row);
          // Claim atomic lease
          const { data: claimed } = await admin
            .from('proactive_job_queue')
            .update({
              status: 'running',
              locked_by_instance: INSTANCE_ID,
              locked_until: lockUntilIso,
              updated_at: nowIso,
            })
            .eq('id', job.id)
            .eq('status', 'pending')
            .select('*')
            .maybeSingle();

          if (!claimed) continue;
          await runProactiveJobImmediately(job.organizationId, job.id).catch(() => undefined);
          processed++;
        }
        return processed;
      }
    } catch {
      // fall through to memory jobs
    }
  }

  const nowMs = Date.now();
  for (const job of memJobs.values()) {
    if (processed >= limit) break;
    if (job.status === 'pending' && Date.parse(job.nextRunAt) <= nowMs) {
      await runProactiveJobImmediately(job.organizationId, job.id).catch(() => undefined);
      processed++;
    }
  }
  return processed;
}

export async function runAgentSwarm(input: {
  organizationId: string;
  templateId: string;
  objective?: string;
  mode?: 'eco_only' | 'standard_paid';
}): Promise<AgentSwarmRunRecord> {
  const startedMs = Date.now();
  const orgSwarms = memSwarms.get(input.organizationId) || [];
  const policy = await getNextGenEconomyPolicy(input.organizationId, orgSwarms);

  const requestedMode: 'eco_only' | 'standard_paid' =
    input.mode || (policy.isFreePlan ? 'eco_only' : 'standard_paid');
  const ecoOnly = requestedMode === 'eco_only';

  if (!ecoOnly && policy.isFreePlan && policy.availableCredits < 1 && !policy.hasAnyByomConnector) {
    throw new Error(
      'Le mode Standard (Crédits) pour les essaims nécessite des crédits, un Pass 24h ou un connecteur BYOM. Utilisez le Mode Économie (Gratuit).',
    );
  }

  if (policy.isFreePlan && policy.swarmsUsedToday >= SWARMS_DAILY_FREE_LIMIT && ecoOnly) {
    throw new Error(
      `Quota quotidien du forfait Découverte atteint (${SWARMS_DAILY_FREE_LIMIT} essaims gratuits / jour). Revenez demain, activez un Pass 24h ou passez au mode Standard avec crédits.`,
    );
  }

  const tpl = SWARM_TEMPLATES.find((t) => t.id === input.templateId) || SWARM_TEMPLATES[0];
  const objective = (input.objective || tpl.defaultObjective).trim();
  const agents = await repository.listAgents(input.organizationId).catch(() => []);

  const steps: SwarmStepTrace[] = [];
  let accumContext = `Objectif de l'Essaim : ${objective}`;
  let totalCreditsCharged = 0;
  let usedByom = false;

  for (let i = 0; i < tpl.steps.length; i++) {
    const stepSpec = tpl.steps[i];
    const stepStart = Date.now();
    const matchedAgent =
      agents.find((a) =>
        a.roleTitle.toLowerCase().includes(stepSpec.roleTitle.split(' ')[0].toLowerCase()),
      ) || agents[i % Math.max(1, agents.length)];

    const agentName = matchedAgent?.name || `Spécialiste ${stepSpec.roleTitle}`;
    const aiResp = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      agentId: matchedAgent?.id,
      agentName,
      agentRole: stepSpec.roleTitle,
      ecoOnly,
      availableCredits: policy.availableCredits,
      prompt: [
        `Tu es l'étape ${i + 1}/${tpl.steps.length} d'un Essaim Multi-Agents Geniis.`,
        `Ton rôle : ${stepSpec.roleTitle}.`,
        `Consigne de l'étape : ${stepSpec.taskPrompt}`,
        `Contexte accumulé des étapes précédentes :\n${accumContext.slice(-2800)}`,
        'Produis un livrable précis, actionnable et structuré en Markdown.',
      ].join('\n\n'),
      operationLabel: `Essaim ${tpl.title} · Étape ${i + 1} (${ecoOnly ? 'Éco Gratuit' : 'Standard'})`,
    });

    if (aiResp.provider === 'byom') usedByom = true;
    totalCreditsCharged += Number(aiResp.creditsCharged || 0);

    const outputText = (aiResp.text || 'Étape analysée.').trim();
    accumContext += `\n\n--- RÉSULTAT ÉTAPE ${i + 1} (${stepSpec.roleTitle}) ---\n${outputText.slice(0, 1200)}`;

    steps.push({
      stepIndex: i + 1,
      roleTitle: stepSpec.roleTitle,
      agentName,
      status: stepSpec.riskClass === 'C' ? 'awaiting_approval' : 'completed',
      summary: `${agentName} (${stepSpec.roleTitle}) a produit son livrable.`,
      outputExcerpt: outputText.slice(0, 1200),
      durationMs: Date.now() - stepStart,
      riskClass: stepSpec.riskClass,
      creditsCharged: Number(aiResp.creditsCharged || 0),
      modelDisplayName: aiResp.modelDisplayName,
    });
  }

  const billingMode: AgentSwarmRunRecord['billingMode'] =
    totalCreditsCharged > 0 ? 'paid_credits' : usedByom ? 'byom_zero_cost' : 'eco_zero_cost';

  const finalDeliverableMarkdown = [
    `# ${tpl.title}`,
    `**Objectif :** ${objective}`,
    `**Mode de facturation :** ${billingMode === 'eco_zero_cost' ? 'Mode Économie (Gratuit · 0 crédit)' : billingMode === 'byom_zero_cost' ? 'Clé BYOM (0 crédit plateforme)' : `Standard (${totalCreditsCharged} crédits)`}`,
    '',
    ...steps.map(
      (s) => `## Étape ${s.stepIndex} — ${s.roleTitle} (${s.agentName})\n\n${s.outputExcerpt}`,
    ),
  ].join('\n\n');

  const record: AgentSwarmRunRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    templateId: tpl.id,
    title: tpl.title,
    objective,
    status: steps.some((s) => s.status === 'awaiting_approval') ? 'awaiting_approval' : 'completed',
    steps,
    finalDeliverableMarkdown,
    dispatchedChannels: ['bureau_agents'],
    billingMode,
    creditsCharged: Number(totalCreditsCharged.toFixed(2)),
    totalDurationMs: Date.now() - startedMs,
    createdAt: new Date().toISOString(),
  };

  const list = memSwarms.get(input.organizationId) || [];
  list.unshift(record);
  memSwarms.set(input.organizationId, list.slice(0, 40));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('agent_swarm_runs').insert({
        id: record.id,
        organization_id: record.organizationId,
        template_id: record.templateId,
        title: record.title,
        objective: record.objective,
        status: record.status,
        steps: record.steps,
        final_deliverable_markdown: record.finalDeliverableMarkdown.slice(0, 16000),
        dispatched_channels: record.dispatchedChannels,
        billing_mode: record.billingMode,
        credits_charged: record.creditsCharged,
        total_duration_ms: record.totalDurationMs,
        created_at: record.createdAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        await admin.from('agent_swarm_runs').insert({
          id: record.id,
          organization_id: record.organizationId,
          template_id: record.templateId,
          title: record.title,
          objective: record.objective,
          status: record.status,
          steps: record.steps,
          final_deliverable_markdown: record.finalDeliverableMarkdown.slice(0, 16000),
          dispatched_channels: record.dispatchedChannels,
          total_duration_ms: record.totalDurationMs,
          created_at: record.createdAt,
        });
      }
    } catch {
      // memory fallback keeps run
    }
  }

  return record;
}

export async function listAgentSwarmRuns(
  organizationId: string,
  limit = 20,
): Promise<AgentSwarmRunRecord[]> {
  if (!organizationId) return [];
  const local = memSwarms.get(organizationId) || [];
  const byId = new Map<string, AgentSwarmRunRecord>(local.map((s) => [s.id, s]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('agent_swarm_runs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        for (const row of data) byId.set(String(row.id), mapSwarmRow(row));
      }
    } catch {
      // fallback
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}
