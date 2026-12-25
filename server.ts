import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  SUPPORTED_LANGUAGES,
  type AssetCategory,
  type SupportedLanguage,
} from './src/shared/types.ts';
import {
  getIntegrationReadiness,
  getSupabaseConfig,
  verifySupabaseAuth,
  type AuthenticatedRequest,
} from './server/services/supabase.ts';
import {
  createSignedReadUrlR2,
  deleteObjectFromR2,
  isR2Configured,
  uploadBufferToR2,
} from './server/services/r2.ts';
import {
  compileNaturalLanguagePermission,
  designAgentWithUAIE,
  generateProfessionWithUAIE,
  planAndRunMissionWithUAIE,
} from './server/services/gemini.ts';
import { repository } from './server/services/repository.ts';
import { phase23Repo } from './server/services/repositoryPhase23.ts';
import phase23Router, {
  buildOrganizationQuotaStatus,
  serveAvatar3dAsset,
  syncPlatformGrantsToPermissions,
} from './server/routes/phase23.ts';
import phase46Router from './server/routes/phase46.ts';
import phase711Router from './server/routes/phase711.ts';
import { authOAuthCallbackRouter, authSecurityApiRouter } from './server/routes/authSecurity.ts';
import { siteAndSeoApiRouter, sitePublicRouter } from './server/routes/siteAndSeo.ts';
import adminDatabaseRouter from './server/routes/adminDatabase.ts';
import { ensureSupabaseSchemaBootstrapped, recordServerHttpLatency } from './server/services/databaseSyncService.ts';
import {
  extractReadableTextFromBuffer,
  indexAssetFullText,
  searchIndexedFullTextAsync,
} from './server/services/deskFileStorage.ts';
import { adminAiModelsRouter } from './server/routes/adminAiModels.ts';
import agentDeskRouter from './server/routes/agentDesk.ts';
import adminSuperCenterRouter from './server/routes/adminSuperCenter.ts';
import { siteAutopilotRouter } from './server/routes/siteAutopilot.ts';
import { deviceAutopilotRouter } from './server/routes/deviceAutopilot.ts';
import { omnichannelRouter } from './server/routes/omnichannel.ts';
import sharedRagPacksRouter from './server/routes/sharedRagPacks.ts';
import { integrationsHubRouter } from './server/routes/integrationsHub.ts';
import { nextgenPlatformRouter } from './server/routes/nextgenPlatform.ts';
import {
  revenueHunterWhatsAdsRouter,
  whatsadsOAuthCallbackRouter,
} from './server/routes/revenueHunterWhatsAds.ts';
import fashionAtelierRouter from './server/routes/fashionAtelier.ts';
import verticalStudiosRouter from './server/routes/verticalStudios.ts';
import businessNetworkRouter from './server/routes/businessNetwork.ts';
import mediaStudioRouter from './server/routes/mediaStudio.ts';
import { genuisSeoBridgeRouter } from './server/routes/genuisSeoBridge.ts';
import { cutEngineRouter } from './server/routes/cutEngine.ts';
import {
  isGenuisSeoBridgeEnabled,
  startGenuisSeoOutboxWorker,
  stopGenuisSeoOutboxWorker,
} from './server/services/genuisSeoBridgeService.ts';
import { attachLiveVoiceWebSocketServer } from './server/services/liveVoiceEngine.ts';
import { recordFinanceSplitEntry } from './server/services/adminAiCatalogStore.ts';
import { detectBotName, injectSeoIntoHtml } from './server/services/htmlSeoInjector.ts';
import { runAutoAuditAndSelfHeal } from './server/services/genuisSeoLab.ts';
import { getAppBaseUrl } from './server/services/authSecurityStore.ts';
import { siteSeoStore } from './server/services/siteSeoStore.ts';
import {
  getSchedulerStatus,
  startWorkforceScheduler,
  stopWorkforceScheduler,
} from './server/services/schedulerEngine.ts';
import {
  ingestDeliverableAsGoldStandard,
  purgeAgentIntelligenceCache,
} from './server/services/grandRagAndCacheService.ts';
import { adminPlatformStore } from './server/services/adminPlatformStore.ts';
import {
  antiAbuseRequestMiddleware,
  recordOrganizationOrRoleDna,
} from './server/services/antiAbuseEngine.ts';
import {
  isConfiguredPlatformAdminEmail,
  isNonAdminDemoEmail,
  isOfficialDemoAdminEmail,
} from './server/services/adminIdentity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

function resolveAllowedOrigins(req: express.Request): Set<string> {
  const allowed = new Set<string>();
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const origin of envOrigins) allowed.add(origin);
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  if (host) {
    allowed.add(`${proto}://${host}`);
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }
  return allowed;
}

app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin) {
    const allowedOrigins = resolveAllowedOrigins(req);
    if (allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // Baseline security headers without X-Frame-Options so AI Studio iFrame remains supported
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(self)');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/system/public-config') {
    next();
    return;
  }
  const ip =
    (req.get('cf-connecting-ip') || req.get('x-forwarded-for')?.split(',')[0] || req.ip || 'unknown')
      .trim()
      .slice(0, 64);
  const isTightPublicForm =
    req.path === '/site/contact' ||
    req.path === '/site/track' ||
    req.path === '/site/translate-batch';
  const maxRequests = isTightPublicForm ? 45 : 300;
  const bucketKey = `${ip}:${isTightPublicForm ? 'pub' : 'api'}`;
  const now = Date.now();
  if (apiRateBuckets.size > 5000) {
    for (const [k, v] of apiRateBuckets.entries()) {
      if (v.resetAt <= now) apiRateBuckets.delete(k);
    }
  }
  const current = apiRateBuckets.get(bucketKey);
  if (!current || current.resetAt <= now) {
    apiRateBuckets.set(bucketKey, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  current.count += 1;
  if (current.count > maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({ error: 'Trop de requêtes sur cette interface. Réessayez dans quelques instants.' });
    return;
  }
  next();
});

app.use(
  express.json({
    limit: '6mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);
app.use(cookieParser());
app.use(antiAbuseRequestMiddleware);

app.use((_req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    recordServerHttpLatency(Date.now() - startedAt, res.statusCode >= 500);
  });
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function getActor(req: AuthenticatedRequest) {
  return {
    userId: req.authUser?.id || 'preview-user',
    email: req.authUser?.email || 'session@locale.privee',
  };
}

async function requireOrgAccess(req: AuthenticatedRequest, orgId: string) {
  if (req.isPreviewSession || !req.authUser) return;
  await repository.assertOrganizationAccess(req.authUser.id, orgId);
}

async function requirePlatformAdminActor(req: AuthenticatedRequest, orgId?: string) {
  const userId = req.authUser?.id || 'preview-user';
  const email = (req.authUser?.email || '').toLowerCase();
  const demoKey = req.platformSession?.demoKey;
  if (
    isNonAdminDemoEmail(email) ||
    demoKey === 'enterprise' ||
    demoKey === 'individual'
  ) {
    throw new Error('Action réservée exclusivement à l’administrateur de la plateforme.');
  }
  if (
    isOfficialDemoAdminEmail(email) ||
    isConfiguredPlatformAdminEmail(email) ||
    Boolean(req.platformSession?.isPlatformAdmin)
  ) {
    await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
    return;
  }
  if (req.isPreviewSession || !req.authUser) {
    throw new Error('Action réservée exclusivement à l’administrateur de la plateforme.');
  }
  await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
}

// Health check & system readiness
app.get('/api/health', (_req, res) => {
  const readiness = getIntegrationReadiness();
  const scheduler = getSchedulerStatus();
  res.json({
    ok: true,
    status: 'healthy',
    persistenceMode: readiness.persistenceMode,
    schedulerActive: scheduler.active,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Public non-secret configuration for client Supabase Auth initialization
app.get('/api/system/public-config', (_req, res) => {
  const readiness = getIntegrationReadiness();
  const { url, anonKey } = getSupabaseConfig();
  res.json({
    readiness,
    supabase: readiness.supabaseAuthReady ? { url, anonKey } : null,
  });
});

// Workspace bootstrap
app.get('/api/workspace/bootstrap', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId, email } = getActor(req);
    const orgId = typeof req.query.orgId === 'string' ? req.query.orgId : undefined;
    const data = await repository.getBootstrapData(userId, email, orgId);
    const sessionFullName =
      String(req.authUser?.user_metadata?.full_name || req.platformSession?.fullName || '').trim() ||
      data.userFullName ||
      undefined;
    const planRuntime = data.activeOrganization?.id
      ? await adminPlatformStore.getOrganizationPlanRuntime(data.activeOrganization.id).catch(() => undefined)
      : undefined;
    if (data.activeOrganization?.id) {
      void recordOrganizationOrRoleDna({
        organizationId: data.activeOrganization.id,
        organizationName: data.activeOrganization.name,
        userId,
        email,
        planTier: planRuntime?.planTier || data.activeOrganization.planTier || 'free',
        sector: data.activeOrganization.sector,
        country: data.activeOrganization.country,
      }).catch(() => undefined);
    }
    res.json({ ...data, userFullName: sessionFullName, planRuntime });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Impossible de charger l’espace de travail.' });
  }
});

// Organizations (Multi-tenant)
app.post('/api/organizations', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId, email } = getActor(req);
    const { name, sector, country, currency, timezone } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Nom d’organisation requis (2 caractères min).' });
      return;
    }
    const org = await repository.createOrganization(userId, {
      name: name.trim(),
      sector: String(sector || 'Polyvalent'),
      country: String(country || 'FR'),
      currency: String(currency || 'EUR'),
      timezone: String(timezone || 'Europe/Paris'),
    });
    void recordOrganizationOrRoleDna({
      organizationId: org.id,
      organizationName: org.name,
      userId,
      email,
      planTier: org.planTier || 'free',
      sector: org.sector,
      country: org.country,
    }).catch(() => undefined);
    res.status(201).json({ organization: org });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création organisation.' });
  }
});

app.patch('/api/organizations/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const orgId = String(req.params.id || '');
    if (!orgId) {
      res.status(400).json({ error: 'Identifiant d’organisation requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    const { name, sector, country, currency, timezone } = req.body || {};
    if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2)) {
      res.status(400).json({ error: 'Nom d’organisation requis (2 caractères min).' });
      return;
    }
    const org = await repository.updateOrganizationProfile(userId, orgId, {
      name: typeof name === 'string' ? name : undefined,
      sector: typeof sector === 'string' ? sector : undefined,
      country: typeof country === 'string' ? country : undefined,
      currency: typeof currency === 'string' ? currency : undefined,
      timezone: typeof timezone === 'string' ? timezone : undefined,
    });
    await purgeAgentIntelligenceCache(orgId).catch(() => undefined);
    res.json({ organization: org });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mise à jour organisation.' });
  }
});

// Universal Profession Engine (UAIE Gemini)
app.post('/api/professions/generate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const { organizationId, instruction, domain, language = 'fr', save = true } = req.body || {};
    if (!instruction || typeof instruction !== 'string' || instruction.trim().length < 5) {
      res.status(400).json({ error: 'Décrivez le métier souhaité (5 caractères minimum).' });
      return;
    }

    const { parsed, modelUsed } = await generateProfessionWithUAIE({
      organizationId: typeof organizationId === 'string' ? organizationId : undefined,
      instruction: instruction.trim(),
      domain: typeof domain === 'string' ? domain : undefined,
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });

    if (!save || !organizationId) {
      res.json({ profession: parsed, modelUsed, saved: false });
      return;
    }

    await requireOrgAccess(req, String(organizationId));
    const saved = await repository.saveProfession(userId, String(organizationId), {
      organizationId: String(organizationId),
      title: parsed.title,
      domain: parsed.domain,
      category: parsed.category,
      description: parsed.description,
      isRegulated: Boolean(parsed.isRegulated),
      guardrailPolicy: parsed.guardrailPolicy || null,
      responsibilities: parsed.responsibilities || [],
      tasks: parsed.tasks || [],
      skillsRequired: parsed.skillsRequired || [],
      toolsRequired: parsed.toolsRequired || [],
      softwareRequired: parsed.softwareRequired || [],
      defaultPermissions: parsed.defaultPermissions || [],
      expectedDeliverables: parsed.expectedDeliverables || [],
      workMethods: parsed.workMethods || [],
      visibility: 'private',
    });

    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.8,
      `Génération métier : ${saved.title}`,
      `prof-${saved.id}`,
    );

    res.status(201).json({ profession: saved, modelUsed, saved: true });
  } catch (err: any) {
    console.error('Profession generation error:', err);
    res.status(500).json({ error: err?.message || 'Échec de création du métier.' });
  }
});

// Admin-only Profession Catalog Governance (Edit / Delete / Restore)
app.patch('/api/professions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const body = req.body || {};
    await requirePlatformAdminActor(req, typeof body.organizationId === 'string' ? body.organizationId : undefined);
    const updated = await repository.updateProfession(userId, String(req.params.id), {
      title: typeof body.title === 'string' ? body.title.trim() : undefined,
      domain: typeof body.domain === 'string' ? body.domain.trim() : undefined,
      category: typeof body.category === 'string' ? body.category.trim() : undefined,
      description: typeof body.description === 'string' ? body.description.trim() : undefined,
      isRegulated: body.isRegulated !== undefined ? Boolean(body.isRegulated) : undefined,
      guardrailPolicy: body.guardrailPolicy !== undefined ? (body.guardrailPolicy || null) : undefined,
      responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : undefined,
      tasks: Array.isArray(body.tasks) ? body.tasks : undefined,
      skillsRequired: Array.isArray(body.skillsRequired) ? body.skillsRequired : undefined,
      toolsRequired: Array.isArray(body.toolsRequired) ? body.toolsRequired : undefined,
      softwareRequired: Array.isArray(body.softwareRequired) ? body.softwareRequired : undefined,
      defaultPermissions: Array.isArray(body.defaultPermissions) ? body.defaultPermissions : undefined,
      expectedDeliverables: Array.isArray(body.expectedDeliverables) ? body.expectedDeliverables : undefined,
      workMethods: Array.isArray(body.workMethods) ? body.workMethods : undefined,
    });
    res.json({ profession: updated });
  } catch (err: any) {
    const msg = err?.message || 'Erreur mise à jour fiche métier.';
    res.status(msg.includes('administrateur') ? 403 : 400).json({ error: msg });
  }
});

app.delete('/api/professions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requirePlatformAdminActor(req, orgId);
    await repository.deleteProfession(String(req.params.id));
    res.json({ deleted: true, professionId: req.params.id });
  } catch (err: any) {
    const msg = err?.message || 'Impossible de supprimer cette fiche métier.';
    res.status(msg.includes('administrateur') ? 403 : 400).json({ error: msg });
  }
});

app.post('/api/professions/restore-defaults', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requirePlatformAdminActor(req, typeof req.body?.organizationId === 'string' ? req.body.organizationId : undefined);
    const professions = await repository.restoreSystemProfessions();
    res.json({ restored: true, count: professions.length });
  } catch (err: any) {
    const msg = err?.message || 'Impossible de restaurer les fiches métiers système.';
    res.status(msg.includes('administrateur') ? 403 : 400).json({ error: msg });
  }
});

// UAIE Agent Builder (Design + Create)
app.post('/api/agents/design-and-create', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const { organizationId, prompt, professionId, professionTitle, language = 'fr' } = req.body || {};
    if (!organizationId || !prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Organisation et description de l’agent requises.' });
      return;
    }

    await requireOrgAccess(req, String(organizationId));
    const quota = await buildOrganizationQuotaStatus(String(organizationId));
    if (quota.remainingSlots < 1) {
      res.status(402).json({
        error: `Quota maximal d’agents atteint (${quota.activeAgentsCount}/${quota.totalMaxAgents} postes sur le plan ${quota.planName}). Ajoutez une place agent ou passez au forfait supérieur.`,
        code: 'QUOTA_EXCEEDED',
        quota,
      });
      return;
    }

    const designed = await designAgentWithUAIE({
      organizationId: String(organizationId),
      prompt: prompt.trim(),
      professionTitle: typeof professionTitle === 'string' ? professionTitle : undefined,
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });

    const created = await repository.createAgent(userId, {
      organizationId: String(organizationId),
      professionId: professionId ? String(professionId) : null,
      name: designed.name,
      roleTitle: designed.roleTitle,
      department: designed.department,
      missionSummary: designed.missionSummary,
      autonomyLevel: designed.autonomyLevel,
      riskCeiling: designed.riskCeiling,
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: {
        style: 'monogram',
        accentColor: '#0284C7',
      },
      agentOsMemory: {
        facts: designed.initialFacts || [],
        procedures: designed.initialProcedures || [],
        preferences: [],
      },
    });

    await phase23Repo.ensurePositionForAgent(userId, created.agent).catch(() => undefined);
    void recordOrganizationOrRoleDna({
      organizationId: String(organizationId),
      userId,
      roleTitle: created.agent.roleTitle,
      userInstructions: prompt.trim(),
    }).catch(() => undefined);

    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.6,
      `Création collaborateur IA : ${created.agent.name}`,
      `agent-${created.agent.id}`,
    );

    res.status(201).json({ ...created, modelUsed: designed.modelUsed });
  } catch (err: any) {
    console.error('Agent design error:', err);
    res.status(500).json({ error: err?.message || 'Échec de conception de l’agent.' });
  }
});

app.post('/api/agents', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const body = req.body || {};
    if (!body.organizationId || !body.name || !body.roleTitle) {
      res.status(400).json({ error: 'Organisation, nom et intitulé de poste requis.' });
      return;
    }
    await requireOrgAccess(req, String(body.organizationId));
    const quota = await buildOrganizationQuotaStatus(String(body.organizationId));
    if (quota.remainingSlots < 1) {
      res.status(402).json({
        error: `Quota maximal d’agents atteint (${quota.activeAgentsCount}/${quota.totalMaxAgents} postes sur le plan ${quota.planName}). Ajoutez une place agent ou passez au forfait supérieur.`,
        code: 'QUOTA_EXCEEDED',
        quota,
      });
      return;
    }
    const created = await repository.createAgent(userId, {
      organizationId: String(body.organizationId),
      professionId: body.professionId ? String(body.professionId) : null,
      name: String(body.name).trim(),
      roleTitle: String(body.roleTitle).trim(),
      department: String(body.department || 'Opérations').trim(),
      missionSummary: String(body.missionSummary || 'Agent opérationnel').trim(),
      autonomyLevel: Math.min(5, Math.max(1, Number(body.autonomyLevel) || 2)) as 1 | 2 | 3 | 4 | 5,
      riskCeiling: ['A', 'B', 'C', 'D', 'E'].includes(body.riskCeiling) ? body.riskCeiling : 'B',
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: {
        style: 'monogram',
        accentColor: '#0284C7',
      },
      agentOsMemory: {
        facts: Array.isArray(body.facts) ? body.facts : [],
        procedures: Array.isArray(body.procedures) ? body.procedures : [],
        preferences: [],
        ...(body.roleProfile && typeof body.roleProfile === 'object'
          ? { roleProfile: body.roleProfile }
          : {}),
      },
    });
    if (body.schedule && typeof body.schedule === 'object') {
      const sc = body.schedule;
      await repository
        .upsertSchedule(String(body.organizationId), created.agent.id, {
          timezone: String(sc.timezone || 'Europe/Paris'),
          workDays: Array.isArray(sc.workDays) && sc.workDays.length > 0
            ? sc.workDays
            : ['mon', 'tue', 'wed', 'thu', 'fri'],
          startTime: String(sc.startTime || '08:30'),
          endTime: String(sc.endTime || '17:30'),
          breakWindows:
            sc.breakStart && sc.breakEnd
              ? [{ start: String(sc.breakStart), end: String(sc.breakEnd) }]
              : Array.isArray(sc.breakWindows)
                ? sc.breakWindows
                : [],
          availabilityMode: sc.availabilityMode || 'business_hours',
          machineExecBudgetMin: Number(sc.machineExecBudgetMin || 180),
          exceptions: [],
          priority: 5,
        })
        .catch(() => undefined);
    }
    await phase23Repo.ensurePositionForAgent(userId, created.agent).catch(() => undefined);
    void recordOrganizationOrRoleDna({
      organizationId: String(body.organizationId),
      userId,
      roleTitle: created.agent.roleTitle,
      userInstructions: String(body.roleProfile?.userInstructions || body.missionSummary || ''),
      specificContextText: JSON.stringify(body.roleProfile?.specificContext || {}),
    }).catch(() => undefined);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création manuelle agent.' });
  }
});

app.patch('/api/agents/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, status, autonomyLevel, riskCeiling, agentOsMemory } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, String(organizationId));
    const updated = await repository.updateAgent(String(organizationId), req.params.id, {
      status,
      autonomyLevel,
      riskCeiling,
      agentOsMemory,
    });
    await purgeAgentIntelligenceCache(String(organizationId), req.params.id).catch(() => undefined);
    res.json({ agent: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mise à jour agent.' });
  }
});

// Org-user accessible customization of a recruited agent's Role DNA, context (class, level, etc.), and Shared RAG packs
app.patch('/api/agents/:id/role-profile', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const body = req.body || {};
    const orgId = String(body.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    const agentId = String(req.params.id);
    const existing = await repository.findAgentById(agentId, orgId);
    if (!existing) {
      res.status(404).json({ error: 'Agent introuvable dans cette organisation.' });
      return;
    }

    const existingMem = existing.agentOsMemory || { facts: [], procedures: [], preferences: [] };
    const existingProfile = existing.roleProfile || existingMem.roleProfile || {};
    const incomingProfile =
      body.roleProfile && typeof body.roleProfile === 'object' ? body.roleProfile : {};
    const mergedProfile = {
      ...existingProfile,
      ...incomingProfile,
    };

    const nextName =
      typeof body.name === 'string' && body.name.trim().length >= 2
        ? body.name.trim()
        : undefined;
    const nextRoleTitle =
      typeof body.roleTitle === 'string' && body.roleTitle.trim().length >= 2
        ? body.roleTitle.trim()
        : undefined;
    const nextDepartment =
      typeof body.department === 'string' && body.department.trim().length >= 2
        ? body.department.trim()
        : undefined;
    const nextMissionSummary =
      typeof body.missionSummary === 'string' && body.missionSummary.trim()
        ? body.missionSummary.trim()
        : undefined;
    const nextStatus =
      body.status && ['active', 'paused', 'suspended', 'draft'].includes(String(body.status))
        ? (String(body.status) as any)
        : undefined;
    const nextAutonomy =
      body.autonomyLevel !== undefined
        ? (Math.min(5, Math.max(1, Number(body.autonomyLevel) || 2)) as 1 | 2 | 3 | 4 | 5)
        : undefined;
    const nextRiskCeiling =
      body.riskCeiling && ['A', 'B', 'C', 'D', 'E'].includes(String(body.riskCeiling))
        ? (String(body.riskCeiling) as any)
        : undefined;

    const updated = await repository.updateAgent(orgId, agentId, {
      ...(nextName ? { name: nextName } : {}),
      ...(nextRoleTitle ? { roleTitle: nextRoleTitle } : {}),
      ...(nextDepartment ? { department: nextDepartment } : {}),
      ...(nextMissionSummary ? { missionSummary: nextMissionSummary } : {}),
      ...(nextStatus ? { status: nextStatus } : {}),
      ...(nextAutonomy ? { autonomyLevel: nextAutonomy } : {}),
      ...(nextRiskCeiling ? { riskCeiling: nextRiskCeiling } : {}),
      agentOsMemory: {
        ...existingMem,
        roleProfile: mergedProfile,
      },
    });

    if (incomingProfile.platformAccessGrants) {
      await syncPlatformGrantsToPermissions(
        userId,
        orgId,
        agentId,
        incomingProfile.platformAccessGrants,
      ).catch(() => undefined);
    }

    // Mirror onto linked deployed position if present
    try {
      const p2 = await phase23Repo.getPhase2State(orgId);
      const assign = p2.assignments.find((a) => a.agentId === agentId && a.status === 'active');
      if (assign?.positionId) {
        await phase23Repo.updatePosition(orgId, assign.positionId, {
          ...(nextRoleTitle ? { title: nextRoleTitle } : {}),
          ...(nextDepartment ? { department: nextDepartment } : {}),
          roleProfile: mergedProfile,
        });
      }
    } catch {
      // non-blocking mirror
    }

    // Optional schedule update alongside Role DNA / RAG customization
    let savedSchedule: any = undefined;
    if (body.schedule && typeof body.schedule === 'object') {
      const sc = body.schedule;
      savedSchedule = await repository.upsertSchedule(orgId, agentId, {
        timezone: String(sc.timezone || 'Europe/Paris'),
        workDays: Array.isArray(sc.workDays) && sc.workDays.length > 0
          ? sc.workDays
          : ['mon', 'tue', 'wed', 'thu', 'fri'],
        startTime: String(sc.startTime || '08:30'),
        endTime: String(sc.endTime || '17:30'),
        breakWindows:
          sc.breakStart && sc.breakEnd
            ? [{ start: String(sc.breakStart), end: String(sc.breakEnd) }]
            : Array.isArray(sc.breakWindows)
              ? sc.breakWindows
              : [],
        availabilityMode: sc.availabilityMode || 'business_hours',
        machineExecBudgetMin: Number(sc.machineExecBudgetMin || 180),
        exceptions: Array.isArray(sc.exceptions) ? sc.exceptions : [],
        priority: 5,
      });
    }

    await purgeAgentIntelligenceCache(orgId, agentId).catch(() => undefined);
    void recordOrganizationOrRoleDna({
      organizationId: orgId,
      userId,
      roleTitle: updated.roleTitle,
      userInstructions: String(mergedProfile.userInstructions || updated.missionSummary || ''),
      specificContextText: JSON.stringify(mergedProfile.specificContext || {}),
    }).catch(() => undefined);
    res.json({ agent: updated, ...(savedSchedule ? { schedule: savedSchedule } : {}) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la personnalisation du rôle.' });
  }
});

// Dismiss (licencier) a recruited agent & its deployed position instance from everywhere (catalog intact)
app.delete('/api/agents/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const orgId = String(req.query.organizationId || req.body?.organizationId || '');
    const positionId = req.query.positionId ? String(req.query.positionId) : undefined;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    const result = await repository.dismissAgentAndCascade(userId, orgId, String(req.params.id), {
      positionId,
      reason,
    });
    res.json({ dismissed: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du licenciement de l’agent.' });
  }
});

// Universal Work Schedule
app.put('/api/schedules/:agentId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, String(body.organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(body.organizationId),
        'schedulerAutopilotEnabled',
        'La planification automatique des agents n’est pas activée sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Planification automatique désactivée par votre forfait.' });
      return;
    }
    const saved = await repository.upsertSchedule(String(body.organizationId), req.params.agentId, {
      timezone: String(body.timezone || 'Europe/Paris'),
      workDays: Array.isArray(body.workDays) ? body.workDays : ['mon', 'tue', 'wed', 'thu', 'fri'],
      startTime: String(body.startTime || '09:00'),
      endTime: String(body.endTime || '18:00'),
      breakWindows: Array.isArray(body.breakWindows) ? body.breakWindows : [],
      availabilityMode: body.availabilityMode || 'business_hours',
      machineExecBudgetMin: Number(body.machineExecBudgetMin || 120),
      exceptions: Array.isArray(body.exceptions) ? body.exceptions : [],
      priority: Math.min(10, Math.max(1, Number(body.priority) || 5)),
    });
    res.json({ schedule: saved });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mise à jour horaire.' });
  }
});

// Universal Permission Center (NL Compiler + Risk Matrix)
app.post('/api/permissions/compile', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const { organizationId, agentId, agentRole, naturalLanguageRule, language = 'fr', save = true } =
      req.body || {};
    if (!organizationId || !agentId || !naturalLanguageRule) {
      res.status(400).json({ error: 'Organisation, agent et règle en langage naturel requis.' });
      return;
    }

    await requireOrgAccess(req, String(organizationId));
    const compiled = await compileNaturalLanguagePermission({
      organizationId: String(organizationId),
      naturalLanguageRule: String(naturalLanguageRule).trim(),
      agentRole: String(agentRole || 'Agent'),
      language: (['fr', 'en', 'es', 'pt', 'de'].includes(language) ? language : 'fr') as SupportedLanguage,
    });

    if (!save) {
      res.json({ compiled, saved: false });
      return;
    }

    const policy = await repository.createPermissionPolicy(userId, {
      organizationId: String(organizationId),
      agentId: String(agentId),
      naturalLanguageRule: String(naturalLanguageRule).trim(),
      compiledSummary: compiled.compiledSummary,
      accessLevels: compiled.accessLevels,
      scopeType: compiled.scopeType,
      scopeTarget: compiled.scopeTarget,
      riskClass: compiled.riskClass,
      requiresExplicitApproval: compiled.requiresExplicitApproval,
      expiresAt: null,
    });

    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.3,
      `Compilation règle sécurité : ${compiled.scopeTarget}`,
      `perm-${policy.id}`,
    );

    res.status(201).json({ policy, modelUsed: compiled.modelUsed });
  } catch (err: any) {
    console.error('Permission compile error:', err);
    res.status(500).json({ error: err?.message || 'Échec de compilation de permission.' });
  }
});

app.post('/api/permissions/:id/revoke', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, String(organizationId));
    const policy = await repository.revokePermissionPolicy(userId, String(organizationId), req.params.id);
    res.json({ policy });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur révocation.' });
  }
});

// Mission Autopilot & Approval Queue
app.post('/api/missions/run', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId, email } = getActor(req);
    const {
      organizationId,
      agentId,
      agentName,
      agentRole,
      agentAutonomy,
      agentRiskCeiling,
      title,
      objective,
      triggerType = 'one_off',
      language = 'fr',
      interventionCountry,
      deduplicationKey,
    } = req.body || {};

    if (!organizationId || !agentId || !title || !objective) {
      res.status(400).json({ error: 'Agent, titre et objectif de mission requis.' });
      return;
    }

    await requireOrgAccess(req, String(organizationId));
    const boot = await repository.getBootstrapData(userId, email, String(organizationId));
    const matchedAgent = boot.agents.find((a) => a.id === String(agentId));
    const roleProfile = matchedAgent?.roleProfile || matchedAgent?.agentOsMemory?.roleProfile;
    const effectiveCountry =
      (typeof interventionCountry === 'string' && interventionCountry.trim()) ||
      roleProfile?.interventionCountry ||
      boot.activeOrganization?.country ||
      'FR';

    const dedupKey =
      typeof deduplicationKey === 'string' && deduplicationKey.trim()
        ? deduplicationKey.trim()
        : crypto
            .createHash('sha256')
            .update(`${organizationId}:${agentId}:${title.trim()}:${objective.trim()}:${effectiveCountry}`)
            .digest('hex')
            .slice(0, 32);

    const safeLang = (
      SUPPORTED_LANGUAGES.includes(language as SupportedLanguage) ? language : 'fr'
    ) as SupportedLanguage;

    const availableCredits =
      Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

    if (availableCredits < 1 && roleProfile?.aiModelPreference?.mode !== 'user_byom') {
      const blockedResult = await repository.createMission(userId, {
        organizationId: String(organizationId),
        agentId: String(agentId),
        title: String(title).trim(),
        objective: String(objective).trim(),
        triggerType,
        status: 'paused',
        riskClass: 'A',
        deduplicationKey: `${dedupKey}-nocred`,
        steps: [
          {
            index: 1,
            title: 'Mise en attente — Crédits épuisés (Agent non pénalisé)',
            actionType: 'human_checkpoint',
            riskClass: 'A',
            requiresApproval: true,
            status: 'awaiting_approval',
            output: `CREDIT_EXHAUSTED: Solde insuffisant (${availableCredits.toFixed(2)} cr.). Aucune pénalité appliquée à l’agent ; la mission démarrera dès le rechargement ou l’activation d’une clé BYOM.`,
          },
        ],
        resultSummary: `CREDIT_EXHAUSTED: Crédits utilisateur épuisés (${availableCredits.toFixed(2)} cr.) — agent non pénalisé.`,
        deliverableAssetIds: [],
        modelUsed: null,
        creditsSpent: 0,
        interventionCountry: effectiveCountry,
      });
      res.status(200).json({ ...blockedResult, creditBlocked: true });
      return;
    }

    const planned = await planAndRunMissionWithUAIE({
      organizationId: String(organizationId),
      userId,
      availableCredits,
      agentId: matchedAgent?.id || String(agentId),
      title: String(title).trim(),
      objective: String(objective).trim(),
      agentName: matchedAgent?.name || String(agentName || 'Agent'),
      agentRole: matchedAgent?.roleTitle || String(agentRole || 'Opérateur'),
      agentDepartment: matchedAgent?.department,
      agentAutonomy: matchedAgent?.autonomyLevel || (Number(agentAutonomy || 2) as 1 | 2 | 3 | 4 | 5),
      agentRiskCeiling:
        matchedAgent?.riskCeiling ||
        (['A', 'B', 'C', 'D', 'E'].includes(agentRiskCeiling) ? agentRiskCeiling : 'B'),
      language: safeLang,
      interventionCountry: effectiveCountry,
      expertSystemPrompt: roleProfile?.expertSystemPrompt,
      userInstructions: roleProfile?.userInstructions,
      specificContext: roleProfile?.specificContext,
      customNeeds: roleProfile?.customNeeds,
      platformAccessGrants: roleProfile?.platformAccessGrants,
      aiModelPreference: roleProfile?.aiModelPreference,
      memoryFacts: matchedAgent?.agentOsMemory?.facts,
      memoryProcedures: matchedAgent?.agentOsMemory?.procedures,
    });

    const hasPendingApproval = planned.steps.some((s) => s.status === 'awaiting_approval');

    const result = await repository.createMission(userId, {
      organizationId: String(organizationId),
      agentId: String(agentId),
      title: String(title).trim(),
      objective: String(objective).trim(),
      triggerType,
      status: hasPendingApproval ? 'awaiting_approval' : 'completed',
      riskClass: planned.overallRiskClass,
      deduplicationKey: dedupKey,
      steps: planned.steps,
      resultSummary: planned.resultSummary,
      deliverableAssetIds: [],
      modelUsed: planned.modelUsed,
      creditsSpent: planned.creditsSpent,
      interventionCountry: effectiveCountry,
    });

    if (!result.deduplicated && planned.splitAccounting) {
      await recordFinanceSplitEntry({
        organizationId: String(organizationId),
        missionId: result.mission.id,
        agentName: matchedAgent?.name || String(agentName || 'Agent'),
        ...planned.splitAccounting,
      });
    }

    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err: any) {
    console.error('Mission run error:', err);
    const isPhoneStepUp =
      err?.code === 'PHONE_STEPUP_REQUIRED' ||
      String(err?.message || '').includes('PHONE_STEPUP_REQUIRED');
    const cleanMsg = String(err?.message || 'Erreur lors de l’exécution de la mission.').replace(
      /^PHONE_STEPUP_REQUIRED:\s*/,
      '',
    );
    res.status(isPhoneStepUp ? 403 : 500).json({
      error: cleanMsg,
      ...(isPhoneStepUp ? { code: 'PHONE_STEPUP_REQUIRED' } : {}),
    });
  }
});

app.patch('/api/missions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId, email } = getActor(req);
    const {
      organizationId,
      title,
      objective,
      agentId,
      triggerType,
      status,
      riskClass,
      steps,
      resultSummary,
      interventionCountry,
      replan = false,
      language = 'fr',
    } = req.body || {};

    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, String(organizationId));

    const existing = await repository.findMission(String(organizationId), req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Mission introuvable.' });
      return;
    }

    const nextTitle = typeof title === 'string' && title.trim() ? title.trim() : existing.title;
    const nextObjective =
      typeof objective === 'string' && objective.trim() ? objective.trim() : existing.objective;
    const nextAgentId = typeof agentId === 'string' && agentId.trim() ? agentId.trim() : existing.agentId;
    const nextTrigger = triggerType || existing.triggerType;

    let nextSteps = Array.isArray(steps) ? steps : existing.steps;
    let nextResultSummary = resultSummary !== undefined ? resultSummary : existing.resultSummary;
    let nextRisk = (['A', 'B', 'C', 'D', 'E'].includes(riskClass) ? riskClass : existing.riskClass) as
      | 'A'
      | 'B'
      | 'C'
      | 'D'
      | 'E';
    let nextStatus = status || existing.status;
    let nextModel = existing.modelUsed;
    let nextCountry =
      typeof interventionCountry === 'string' ? interventionCountry.trim() : existing.interventionCountry;

    if (replan) {
      const boot = await repository.getBootstrapData(userId, email, String(organizationId));
      const matchedAgent = boot.agents.find((a) => a.id === nextAgentId);
      const roleProfile = matchedAgent?.roleProfile || matchedAgent?.agentOsMemory?.roleProfile;
      const effectiveCountry =
        nextCountry || roleProfile?.interventionCountry || boot.activeOrganization?.country || 'FR';
      nextCountry = effectiveCountry;

      const safeLang = (
        SUPPORTED_LANGUAGES.includes(language as SupportedLanguage) ? language : 'fr'
      ) as SupportedLanguage;

      const availableCredits =
        Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

      const planned = await planAndRunMissionWithUAIE({
        organizationId: String(organizationId),
        userId,
        availableCredits,
        agentId: matchedAgent?.id || nextAgentId,
        title: nextTitle,
        objective: nextObjective,
        agentName: matchedAgent?.name || 'Agent',
        agentRole: matchedAgent?.roleTitle || 'Opérateur',
        agentDepartment: matchedAgent?.department,
        agentAutonomy: matchedAgent?.autonomyLevel || 2,
        agentRiskCeiling: matchedAgent?.riskCeiling || 'B',
        language: safeLang,
        interventionCountry: effectiveCountry,
        expertSystemPrompt: roleProfile?.expertSystemPrompt,
        userInstructions: roleProfile?.userInstructions,
        specificContext: roleProfile?.specificContext,
        customNeeds: roleProfile?.customNeeds,
        platformAccessGrants: roleProfile?.platformAccessGrants,
        aiModelPreference: roleProfile?.aiModelPreference,
        memoryFacts: matchedAgent?.agentOsMemory?.facts,
        memoryProcedures: matchedAgent?.agentOsMemory?.procedures,
      });

      nextSteps = planned.steps;
      nextResultSummary = planned.resultSummary;
      nextRisk = planned.overallRiskClass;
      nextStatus = planned.steps.some((s) => s.status === 'awaiting_approval')
        ? 'awaiting_approval'
        : 'completed';
      nextModel = planned.modelUsed;

      if (planned.creditsSpent > 0) {
        await repository.meterCredits(
          String(organizationId),
          'ai_reasoning',
          -planned.creditsSpent,
          `Re-planification mission : ${nextTitle}`,
          `replan-${existing.id}-${Date.now()}`,
        );
      }
      if (planned.splitAccounting) {
        await recordFinanceSplitEntry({
          organizationId: String(organizationId),
          missionId: existing.id,
          agentName: matchedAgent?.name || 'Agent',
          ...planned.splitAccounting,
        });
      }
    }

    const mission = await repository.updateMission(userId, String(organizationId), req.params.id, {
      title: nextTitle,
      objective: nextObjective,
      agentId: nextAgentId,
      triggerType: nextTrigger,
      status: nextStatus,
      riskClass: nextRisk,
      steps: nextSteps,
      resultSummary: nextResultSummary,
      modelUsed: nextModel,
      interventionCountry: nextCountry,
    });

    res.json({ mission });
  } catch (err: any) {
    console.error('Mission update error:', err);
    res.status(500).json({ error: err?.message || 'Erreur mise à jour mission.' });
  }
});

app.post('/api/missions/:id/rerun', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId, email } = getActor(req);
    const { organizationId, language = 'fr' } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, String(organizationId));
    const existing = await repository.findMission(String(organizationId), req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Mission introuvable.' });
      return;
    }

    const boot = await repository.getBootstrapData(userId, email, String(organizationId));
    const matchedAgent = boot.agents.find((a) => a.id === existing.agentId);
    const roleProfile = matchedAgent?.roleProfile || matchedAgent?.agentOsMemory?.roleProfile;
    const effectiveCountry =
      existing.interventionCountry ||
      roleProfile?.interventionCountry ||
      boot.activeOrganization?.country ||
      'FR';
    const safeLang = (
      SUPPORTED_LANGUAGES.includes(language as SupportedLanguage) ? language : 'fr'
    ) as SupportedLanguage;
    const availableCredits =
      Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

    const planned = await planAndRunMissionWithUAIE({
      organizationId: String(organizationId),
      userId,
      availableCredits,
      agentId: matchedAgent?.id || existing.agentId,
      title: existing.title,
      objective: existing.objective,
      agentName: matchedAgent?.name || 'Agent',
      agentRole: matchedAgent?.roleTitle || 'Opérateur',
      agentDepartment: matchedAgent?.department,
      agentAutonomy: matchedAgent?.autonomyLevel || 2,
      agentRiskCeiling: matchedAgent?.riskCeiling || 'B',
      language: safeLang,
      interventionCountry: effectiveCountry,
      expertSystemPrompt: roleProfile?.expertSystemPrompt,
      userInstructions: roleProfile?.userInstructions,
      specificContext: roleProfile?.specificContext,
      customNeeds: roleProfile?.customNeeds,
      platformAccessGrants: roleProfile?.platformAccessGrants,
      aiModelPreference: roleProfile?.aiModelPreference,
      memoryFacts: matchedAgent?.agentOsMemory?.facts,
      memoryProcedures: matchedAgent?.agentOsMemory?.procedures,
    });

    const hasPending = planned.steps.some((s) => s.status === 'awaiting_approval');
    const mission = await repository.updateMission(userId, String(organizationId), existing.id, {
      steps: planned.steps,
      resultSummary: planned.resultSummary,
      riskClass: planned.overallRiskClass,
      status: hasPending ? 'awaiting_approval' : 'completed',
      modelUsed: planned.modelUsed,
      interventionCountry: effectiveCountry,
    });

    if (planned.creditsSpent > 0) {
      await repository.meterCredits(
        String(organizationId),
        'ai_reasoning',
        -planned.creditsSpent,
        `Relance mission : ${existing.title}`,
        `rerun-${existing.id}-${Date.now()}`,
      );
    }
    if (planned.splitAccounting) {
      await recordFinanceSplitEntry({
        organizationId: String(organizationId),
        missionId: existing.id,
        agentName: matchedAgent?.name || 'Agent',
        ...planned.splitAccounting,
      });
    }

    res.json({ mission });
  } catch (err: any) {
    console.error('Mission rerun error:', err);
    res.status(500).json({ error: err?.message || 'Erreur lors de la relance.' });
  }
});

app.delete('/api/missions/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const orgId = String(req.query.orgId || req.body?.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'orgId requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    await repository.deleteMission(userId, orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur suppression mission.' });
  }
});

app.post('/api/missions/:id/resolve', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const { organizationId, decision } = req.body || {};
    if (!organizationId || !['approve', 'cancel'].includes(decision)) {
      res.status(400).json({ error: 'Décision invalide (approve ou cancel requis).' });
      return;
    }
    await requireOrgAccess(req, String(organizationId));
    const mission = await repository.resolveMissionApproval(
      userId,
      String(organizationId),
      req.params.id,
      decision,
    );
    if (decision === 'approve' && mission && (mission.resultSummary || '').trim().length >= 30) {
      void ingestDeliverableAsGoldStandard({
        organizationId: String(organizationId),
        agentId: mission.agentId,
        agentName: 'Collaborateur IA',
        deliverableTitle: mission.title,
        deliverableContent: mission.resultSummary || '',
        deliverableId: `mission-${mission.id}`,
      }).catch(() => undefined);
    }
    res.json({ mission });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur validation mission.' });
  }
});

// Cloudflare R2 Complete Media & PDF Storage Routes
app.post(
  '/api/assets/upload',
  verifySupabaseAuth,
  upload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      if (!isR2Configured()) {
        res.status(503).json({
          error: 'Le coffre de fichiers sécurisé est momentanément indisponible.',
        });
        return;
      }

      const file = req.file;
      const { organizationId, category = 'document', agentId, missionId, visibility = 'private' } =
        req.body || {};
      if (!file || !organizationId) {
        res.status(400).json({ error: 'Fichier et organisation requis.' });
        return;
      }

      await requireOrgAccess(req, String(organizationId));
      try {
        const ent = await adminPlatformStore.assertPlanFeature(
          String(organizationId),
          'vaultEnabled',
          'Le coffre documentaire chiffré n’est pas inclus dans votre forfait actuel.',
        );
        if (ent.storageQuotaMb > 0) {
          const boot = await repository.getBootstrapData(getActor(req).userId, getActor(req).email, String(organizationId));
          const usedBytes = (boot.assets || []).reduce((acc, a) => acc + Number(a.sizeBytes || 0), 0);
          const maxBytes = ent.storageQuotaMb * 1024 * 1024;
          if (usedBytes + file.buffer.byteLength > maxBytes) {
            res.status(403).json({
              error: `Quota de stockage du coffre atteint (${ent.storageQuotaMb} Mo max sur ce forfait). Supprimez des fichiers ou passez au forfait supérieur.`,
            });
            return;
          }
        }
      } catch (entErr: any) {
        res.status(403).json({ error: entErr?.message || 'Coffre documentaire désactivé sur ce forfait.' });
        return;
      }

      const validCategory = (
        ['media', 'pdf', 'avatar', 'document', 'deliverable', 'copy'].includes(category)
          ? category
          : 'document'
      ) as AssetCategory;

      const uploaded = await uploadBufferToR2({
        organizationId: String(organizationId),
        category: validCategory,
        filename: file.originalname,
        mimeType: file.mimetype,
        buffer: file.buffer,
      });

      const { userId } = getActor(req);
      const saved = await repository.registerAsset(userId, {
        organizationId: String(organizationId),
        agentId: agentId ? String(agentId) : null,
        missionId: missionId ? String(missionId) : null,
        category: validCategory,
        filename: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: uploaded.sizeBytes,
        r2Bucket: uploaded.r2Bucket,
        r2ObjectKey: uploaded.r2ObjectKey,
        sha256Checksum: uploaded.sha256Checksum,
        visibility: ['private', 'organization', 'public'].includes(visibility)
          ? visibility
          : 'private',
      });

      const extractedText = extractReadableTextFromBuffer(
        file.buffer,
        file.mimetype,
        file.originalname,
      );
      if (extractedText) {
        indexAssetFullText({
          id: saved.id,
          organizationId: String(organizationId),
          filename: saved.filename,
          category: validCategory,
          mimeType: file.mimetype,
          extractedText,
          viewUrl: uploaded.signedUrl,
          downloadUrl: uploaded.signedUrl,
          source: 'vault_asset',
          createdAt: saved.createdAt,
        });
      }

      await repository.meterCredits(
        String(organizationId),
        'storage_r2',
        -0.1,
        `Archivage sécurisé : ${saved.filename}`,
        `r2-${saved.id}`,
      );

      res.status(201).json({ asset: { ...saved, signedUrl: uploaded.signedUrl } });
    } catch (err: any) {
      console.error('R2 upload error:', err);
      res.status(500).json({ error: err?.message || 'Échec du téléversement dans le coffre sécurisé.' });
    }
  },
);

app.get('/api/assets/search', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const q = String(req.query.q || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    if (!q) {
      res.json({ query: '', count: 0, results: [] });
      return;
    }

    const indexedMatches = await searchIndexedFullTextAsync(orgId, q);
    const { userId, email } = getActor(req);
    const boot = await repository.getBootstrapData(userId, email, orgId);
    const lowerQ = q.toLowerCase();

    const merged = [...indexedMatches];
    for (const asset of boot.assets) {
      if (merged.some((m) => m.id === asset.id)) continue;
      const hay = `${asset.filename} ${asset.category} ${asset.mimeType}`.toLowerCase();
      if (hay.includes(lowerQ)) {
        let signedUrl = asset.signedUrl;
        if (!signedUrl && isR2Configured() && asset.r2ObjectKey) {
          signedUrl = await createSignedReadUrlR2(asset.r2ObjectKey, 1800).catch(() => undefined);
        }
        merged.push({
          id: asset.id,
          filename: asset.filename,
          category: asset.category,
          mimeType: asset.mimeType,
          snippet: `Fichier indexé dans le coffre (${asset.category}) · ${asset.filename}`,
          viewUrl: signedUrl,
          downloadUrl: signedUrl,
          source: 'vault_asset',
          createdAt: asset.createdAt,
        });
      }
    }

    res.json({ query: q, count: merged.length, results: merged.slice(0, 40) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la recherche documentaire.' });
  }
});

app.get('/api/assets/:id/signed-url', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isR2Configured()) {
      res.status(503).json({ error: 'Le coffre de fichiers sécurisé est momentanément indisponible.' });
      return;
    }
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    const asset = await repository.findAsset(orgId, req.params.id);
    if (!asset) {
      res.status(404).json({ error: 'Fichier introuvable dans cette organisation.' });
      return;
    }
    const signedUrl = await createSignedReadUrlR2(asset.r2ObjectKey, 3600);
    res.json({ signedUrl });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la génération du lien de téléchargement sécurisé.' });
  }
});

app.delete('/api/assets/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = getActor(req);
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireOrgAccess(req, orgId);
    const asset = await repository.findAsset(orgId, req.params.id);
    if (!asset) {
      res.status(404).json({ error: 'Fichier introuvable.' });
      return;
    }
    if (isR2Configured()) {
      await deleteObjectFromR2(asset.r2ObjectKey);
    }
    await repository.deleteAssetRecord(userId, orgId, asset.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la suppression du fichier.' });
  }
});

app.use('/assets/avatars3d', express.static(path.resolve(__dirname, 'public', 'assets', 'avatars3d'), { maxAge: '7d' }));
app.use((req, res, next) => {
  if (req.method === 'GET' && /^\/(src\/assets\/images|assets\/images|icon\.svg|pwa-.*\.png|apple-touch-icon\.png)/i.test(req.path)) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  next();
});
app.use('/', sitePublicRouter);
app.use('/', authOAuthCallbackRouter);
app.use('/', whatsadsOAuthCallbackRouter);
app.use('/api', authSecurityApiRouter);
app.use('/api', siteAndSeoApiRouter);
app.use('/api', phase23Router);
app.use('/api', phase46Router);
app.use('/api', phase711Router);
app.use('/api', adminDatabaseRouter);
app.use('/api', adminAiModelsRouter);
app.use('/api', agentDeskRouter);
app.use('/api', adminSuperCenterRouter);
app.use('/api', siteAutopilotRouter);
app.use('/api', deviceAutopilotRouter);
app.use('/api', omnichannelRouter);
app.use('/api', sharedRagPacksRouter);
app.use('/api', integrationsHubRouter);
app.use('/api', nextgenPlatformRouter);
app.use('/api', revenueHunterWhatsAdsRouter);
app.use('/api', fashionAtelierRouter);
app.use('/api', verticalStudiosRouter);
app.use('/api', businessNetworkRouter);
app.use('/api', mediaStudioRouter);
app.use('/api', genuisSeoBridgeRouter);
app.use('/api', cutEngineRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Point de terminaison API introuvable.' });
});

app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const statusCode = Number(err?.statusCode || err?.status || 500);
  const safeStatus = statusCode >= 400 && statusCode < 600 ? statusCode : 500;
  console.error('[HTTP Error]', err?.message || err);
  const clientMsg =
    safeStatus >= 500 && process.env.NODE_ENV === 'production'
      ? 'Erreur interne du serveur.'
      : err?.message || 'Erreur inattendue lors du traitement de la requête.';
  res.status(safeStatus).json({ error: clientMsg });
});

function isHtmlPageRequest(req: express.Request): boolean {
  if (req.method !== 'GET') return false;
  const p = req.path || '/';
  if (
    p.startsWith('/api') ||
    p.startsWith('/ws') ||
    p.startsWith('/auth') ||
    p.startsWith('/src') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules') ||
    p.startsWith('/assets') ||
    p === '/robots.txt' ||
    p === '/sitemap.xml' ||
    p === '/llms.txt' ||
    /\.[a-z0-9]{1,8}$/i.test(p)
  ) {
    return false;
  }
  const accept = req.headers.accept || '';
  return accept.includes('text/html') || accept.includes('*/*') || accept === '';
}

function resolveReqBaseUrl(req: express.Request): string {
  if (process.env.APP_URL?.trim()) return getAppBaseUrl();
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  return host ? `${proto}://${host}` : getAppBaseUrl();
}

function resolveListenPort(): number {
  const portIdx = process.argv.indexOf('--port');
  if (portIdx !== -1 && process.argv[portIdx + 1]) {
    const cliPort = Number(process.argv[portIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  if (process.env.NODE_ENV !== 'production') {
    return 3000;
  }
  return Number(process.env.PORT) || 3000;
}

async function startServer() {
  const PORT = resolveListenPort();
  app.get('/assets/avatars3d/:filename', serveAvatar3dAsset);
  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    vitePromise.catch((err) => {
      console.error('[Vite] Failed to initialize Vite middleware:', err);
    });

    const publicImagesDir = path.resolve(__dirname, 'public/images');
    app.use(
      '/images',
      express.static(publicImagesDir, {
        maxAge: '1d',
        etag: true,
      }),
    );

    let cachedDevIndexHtml: { mtimeMs: number; raw: string } | null = null;
    app.use(async (req, res, next) => {
      if (!isHtmlPageRequest(req)) {
        next();
        return;
      }
      const startMs = Date.now();
      try {
        const vite = await vitePromise;
        const idxPath = path.resolve(__dirname, 'index.html');
        const st = await fs.stat(idxPath);
        if (!cachedDevIndexHtml || cachedDevIndexHtml.mtimeMs !== st.mtimeMs) {
          cachedDevIndexHtml = {
            mtimeMs: st.mtimeMs,
            raw: await fs.readFile(idxPath, 'utf-8'),
          };
        }
        const viteHtml = await vite.transformIndexHtml(req.originalUrl, cachedDevIndexHtml.raw);
        const baseUrl = resolveReqBaseUrl(req);
        const { html } = await injectSeoIntoHtml(viteHtml, req.path, baseUrl);
        const bot = detectBotName(req.headers['user-agent']);
        if (bot) {
          const clientIp = (req.get('cf-connecting-ip') || req.get('x-forwarded-for')?.split(',')[0] || req.ip || '').trim().slice(0, 64) || undefined;
          void siteSeoStore.recordAnalyticsEvent({
            sessionId: `bot-${bot}`,
            path: req.path,
            isBot: true,
            botName: bot,
            ipAddress: clientIp,
            userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 220) : undefined,
            httpStatus: 200,
            responseMs: Date.now() - startMs,
          });
        }
        const acceptEncoding = String(req.headers['accept-encoding'] || '');
        if (acceptEncoding.includes('gzip') && Buffer.byteLength(html, 'utf-8') > 1024) {
          const gz = zlib.gzipSync(html, { level: 6 });
          res
            .status(200)
            .set({
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Encoding': 'gzip',
              Vary: 'Accept-Encoding',
              'Cache-Control': 'no-cache',
            })
            .end(gz);
        } else {
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).end(html);
        }
      } catch (err) {
        try {
          const vite = await vitePromise;
          vite.ssrFixStacktrace(err as Error);
        } catch {
          // ignore
        }
        next(err);
      }
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest') || filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', async (req, res) => {
      const startMs = Date.now();
      try {
        const rawHtml = await fs.readFile(path.join(distPath, 'index.html'), 'utf-8');
        const baseUrl = resolveReqBaseUrl(req);
        const { html } = await injectSeoIntoHtml(rawHtml, req.path, baseUrl);
        const bot = detectBotName(req.headers['user-agent']);
        if (bot) {
          const clientIp = (req.get('cf-connecting-ip') || req.get('x-forwarded-for')?.split(',')[0] || req.ip || '').trim().slice(0, 64) || undefined;
          void siteSeoStore.recordAnalyticsEvent({
            sessionId: `bot-${bot}`,
            path: req.path,
            isBot: true,
            botName: bot,
            ipAddress: clientIp,
            userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 220) : undefined,
            httpStatus: 200,
            responseMs: Date.now() - startMs,
          });
        }
        const acceptEncoding = String(req.headers['accept-encoding'] || '');
        if (acceptEncoding.includes('gzip') && Buffer.byteLength(html, 'utf-8') > 1024) {
          const gz = zlib.gzipSync(html, { level: 6 });
          res
            .status(200)
            .set({
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Encoding': 'gzip',
              Vary: 'Accept-Encoding',
              'Cache-Control': 'no-cache',
            })
            .end(gz);
        } else {
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).end(html);
        }
      } catch {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });
  }

  let seoHealTimer: NodeJS.Timeout | null = null;
  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Geniis Platform listening on http://0.0.0.0:${PORT}`);
    void siteSeoStore.warmPublicSiteCaches().catch(() => null);
    void import('./server/services/cloudflareStore.ts')
      .then((m) => m.hydrateStorageConfigFromVault())
      .catch(() => null);

    // Zero-waste defaults for Supabase 500MB Nano plans: disable heavy background polling & auto-writes unless explicitly opted in.
    if (process.env.ENABLE_BOOT_SCHEMA_SYNC === 'true') {
      setTimeout(() => {
        void ensureSupabaseSchemaBootstrapped();
      }, 2000).unref();
    }

    if (process.env.ENABLE_WORKFORCE_SCHEDULER === 'true') {
      const intervalMs = Math.max(60000, Number(process.env.WORKFORCE_SCHEDULER_INTERVAL_MS || 300000));
      startWorkforceScheduler(intervalMs);
    }

    if (process.env.ENABLE_AUTO_SEO_AUDIT === 'true') {
      const localBase = `http://127.0.0.1:${PORT}`;
      const seoIntervalMs = Math.max(15 * 60 * 1000, Number(process.env.AUTO_SEO_AUDIT_INTERVAL_MS || 6 * 60 * 60 * 1000));
      setTimeout(() => {
        void runAutoAuditAndSelfHeal(localBase, { trigger: 'scheduler' }).catch(() => null);
      }, 20000).unref();
      seoHealTimer = setInterval(() => {
        void runAutoAuditAndSelfHeal(localBase, { trigger: 'scheduler' }).catch(() => null);
      }, seoIntervalMs);
      seoHealTimer.unref();
    }
    if (isGenuisSeoBridgeEnabled()) {
      const outboxIntervalMs = Math.max(30_000, Number(process.env.GENUIS_SEO_OUTBOX_INTERVAL_MS || 60_000));
      startGenuisSeoOutboxWorker(outboxIntervalMs);
    }
  });
  attachLiveVoiceWebSocketServer(httpServer);

  const gracefulShutdown = (signal: string) => {
    console.log(`[Server] Signal ${signal} reçu, arrêt gracieux en cours...`);
    if (seoHealTimer) clearInterval(seoHealTimer);
    stopWorkforceScheduler();
    stopGenuisSeoOutboxWorker();
    httpServer.close(() => {
      console.log('[Server] Connexions HTTP fermées proprement.');
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(0);
    }, 8000).unref();
  };

  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer();
