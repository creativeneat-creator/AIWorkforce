import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { RenderReadinessReport } from '../../src/shared/types.ts';
import { verifySupabaseAuth, getIntegrationReadiness, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { executeCloudSandboxTask, listCloudSandboxRuns } from '../services/cloudSandboxEngine.ts';
import {
  SWARM_TEMPLATES,
  enqueueProactiveJob,
  listAgentSwarmRuns,
  listProactiveJobs,
  runAgentSwarm,
  runProactiveJobImmediately,
} from '../services/proactiveQueueAndSwarm.ts';
import {
  indexDocumentVectorChunk,
  searchSemanticRagVectors,
} from '../services/vectorRagEngine.ts';
import {
  createMemoryGraphRelation,
  getOrganizationMemoryGraph,
  upsertMemoryGraphNode,
} from '../services/memoryGraphEngine.ts';
import {
  installTalentListingAsAgent,
  listTalentStoreListings,
  publishTalentStoreListing,
} from '../services/talentStoreEngine.ts';
import {
  buildTwilioVoiceTwiml,
  isLiveVoiceWebSocketReady,
  listVoiceCallLogs,
  runEcoBrowserVoiceTurn,
  triggerTwilioOutboundVoiceCall,
} from '../services/liveVoiceEngine.ts';
import { getTwilioVoiceCredentials } from '../services/twilioPhoneOtp.ts';
import { getNextGenEconomyPolicy } from '../services/economyPolicy.ts';

const nextgenPlatformRouter = express.Router();

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!organizationId) {
    throw new Error('organizationId requis.');
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

function getReqBaseUrl(req: express.Request): string {
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

// ==================== 0. ECONOMY POLICY & ZERO-BURN GUARDRAILS ====================

nextgenPlatformRouter.get('/nextgen/economy-policy', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const policy = await getNextGenEconomyPolicy(orgId);
    res.json({ policy });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lecture politique économique.' });
  }
});

// ==================== 1. CLOUD SANDBOX 24/7 ====================

nextgenPlatformRouter.get('/nextgen/sandbox/runs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const runs = await listCloudSandboxRuns(orgId, 25);
    res.json({ runs });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement exécutions sandbox.' });
  }
});

nextgenPlatformRouter.post('/nextgen/sandbox/run', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const language = String(req.body?.language || 'javascript').trim() as 'javascript' | 'python' | 'web_probe';
    const codeOrUrl = String(req.body?.codeOrUrl || '').trim();
    if (!codeOrUrl) {
      res.status(400).json({ error: 'Fournissez un script ou une URL HTTPS à exécuter.' });
      return;
    }

    const run = await executeCloudSandboxTask({
      organizationId: orgId,
      agentId: typeof req.body?.agentId === 'string' ? req.body.agentId : null,
      language,
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      codeOrUrl,
      inputData: req.body?.inputData,
    });
    res.status(201).json({ run });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur exécution Cloud Sandbox.' });
  }
});

// ==================== 2. AGENTIC SWARMS & PROACTIVE QUEUE ====================

nextgenPlatformRouter.get('/nextgen/swarms/templates', verifySupabaseAuth, (_req, res) => {
  res.json({ templates: SWARM_TEMPLATES });
});

nextgenPlatformRouter.get('/nextgen/swarms/runs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const runs = await listAgentSwarmRuns(orgId, 20);
    res.json({ runs });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement historique essaims.' });
  }
});

nextgenPlatformRouter.post('/nextgen/swarms/run', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const templateId = String(req.body?.templateId || 'swarm-lead-to-cash').trim();
    const objective = typeof req.body?.objective === 'string' ? req.body.objective : undefined;
    const mode =
      req.body?.mode === 'eco_only' || req.body?.mode === 'standard_paid'
        ? (req.body.mode as 'eco_only' | 'standard_paid')
        : undefined;
    await ensureOrgAccess(req, orgId);
    const run = await runAgentSwarm({ organizationId: orgId, templateId, objective, mode });
    res.status(201).json({ run });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Échec lancement essaim multi-agents.' });
  }
});

nextgenPlatformRouter.get('/nextgen/queue', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const jobs = await listProactiveJobs(orgId);
    res.json({ jobs });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lecture file proactive.' });
  }
});

nextgenPlatformRouter.post('/nextgen/queue', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Titre de la tâche proactive requis.' });
      return;
    }
    await ensureOrgAccess(req, orgId);
    const executionMode =
      req.body?.executionMode === 'eco_only' || req.body?.executionMode === 'standard_paid'
        ? (req.body.executionMode as 'eco_only' | 'standard_paid')
        : undefined;
    const job = await enqueueProactiveJob({
      organizationId: orgId,
      agentId: typeof req.body?.agentId === 'string' ? req.body.agentId : null,
      jobType: req.body?.jobType || 'custom_mission',
      title,
      payload: req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : { prompt: req.body?.prompt || title },
      executionMode,
      cronMinutes: req.body?.cronMinutes ? Number(req.body.cronMinutes) : null,
      delaySeconds: req.body?.delaySeconds ? Number(req.body.delaySeconds) : 0,
    });
    res.status(201).json({ job });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de planifier la tâche proactive.' });
  }
});

nextgenPlatformRouter.post('/nextgen/queue/:id/run-now', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const jobId = String(req.params.id || '').trim();
    await ensureOrgAccess(req, orgId);
    const job = await runProactiveJobImmediately(orgId, jobId);
    res.json({ job });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’exécuter la tâche proactive.' });
  }
});

// ==================== 3. VECTOR RAG & LONG-TERM MEMORY GRAPH ====================

nextgenPlatformRouter.post('/nextgen/rag/index', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const title = String(req.body?.title || '').trim();
    const chunkText = String(req.body?.content || req.body?.chunkText || '').trim();
    if (!title || !chunkText) {
      res.status(400).json({ error: 'Titre et contenu requis pour l’indexation vectorielle.' });
      return;
    }
    await ensureOrgAccess(req, orgId);
    const mode = req.body?.mode === 'eco' || req.body?.mode === 'premium' ? req.body.mode : 'auto';
    const indexed = await indexDocumentVectorChunk({
      organizationId: orgId,
      sourceType: req.body?.sourceType || 'document',
      sourceRefId: String(req.body?.sourceRefId || `doc-${Date.now()}`),
      title,
      chunkText,
      mode,
    });
    res.status(201).json({
      id: indexed.id,
      title: indexed.title,
      vectorBackend: indexed.vectorBackend,
      billingMode: indexed.billingMode,
      dimensions: indexed.embeddingVector.length,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur indexation vectorielle.' });
  }
});

nextgenPlatformRouter.post('/nextgen/rag/search', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const queryText = String(req.body?.queryText || '').trim();
    if (!queryText) {
      res.status(400).json({ error: 'Requête sémantique requise.' });
      return;
    }
    await ensureOrgAccess(req, orgId);
    const mode = req.body?.mode === 'eco' || req.body?.mode === 'premium' ? req.body.mode : 'auto';
    const hits = await searchSemanticRagVectors({
      organizationId: orgId,
      queryText,
      topK: Number(req.body?.topK || 8),
      mode,
    });
    res.json({ hits });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur recherche vectorielle RAG.' });
  }
});

nextgenPlatformRouter.get('/nextgen/memory-graph', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const graph = await getOrganizationMemoryGraph(orgId);
    res.json(graph);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement graphe mémoire.' });
  }
});

nextgenPlatformRouter.post('/nextgen/memory-graph', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);

    if (req.body?.targetLabel && req.body?.relation) {
      const created = await createMemoryGraphRelation({
        organizationId: orgId,
        sourceLabel: String(req.body?.sourceLabel || ''),
        sourceType: req.body?.sourceType || 'client',
        relation: String(req.body?.relation || 'associe_a'),
        targetLabel: String(req.body?.targetLabel || ''),
        targetType: req.body?.targetType || 'topic',
        evidence: typeof req.body?.evidence === 'string' ? req.body.evidence : undefined,
      });
      res.status(201).json(created);
      return;
    }

    const node = await upsertMemoryGraphNode({
      organizationId: orgId,
      nodeType: req.body?.nodeType || 'topic',
      label: String(req.body?.label || ''),
      attributes: req.body?.attributes,
    });
    res.status(201).json({ node });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour graphe mémoire.' });
  }
});

// ==================== 4. TALENT STORE MARKETPLACE ====================

nextgenPlatformRouter.get('/nextgen/talent-store', verifySupabaseAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const listings = await listTalentStoreListings(q);
    res.json({ listings });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement Talent Store.' });
  }
});

nextgenPlatformRouter.post('/nextgen/talent-store', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const listing = await publishTalentStoreListing({
      authorOrgId: orgId,
      authorName: String(req.body?.authorName || 'Équipe Geniis'),
      authorLocation: typeof req.body?.authorLocation === 'string' ? req.body.authorLocation : undefined,
      title: String(req.body?.title || ''),
      roleTitle: String(req.body?.roleTitle || ''),
      department: String(req.body?.department || 'Opérations'),
      sector: String(req.body?.sector || 'Entreprise'),
      description: String(req.body?.description || ''),
      expertSystemPrompt: String(req.body?.expertSystemPrompt || ''),
      recommendedIntegrations: Array.isArray(req.body?.recommendedIntegrations)
        ? req.body.recommendedIntegrations.map(String)
        : [],
      monthlyPriceEur: Number(req.body?.monthlyPriceEur || 0),
    });
    res.status(201).json({ listing });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur publication Talent Store.' });
  }
});

nextgenPlatformRouter.post('/nextgen/talent-store/:id/install', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const listingId = String(req.params.id || '').trim();
    await ensureOrgAccess(req, orgId);
    const userId = req.authUser?.id || 'preview-user';
    const out = await installTalentListingAsAgent({
      organizationId: orgId,
      userId,
      listingId,
      customAgentName: typeof req.body?.customAgentName === 'string' ? req.body.customAgentName : undefined,
    });
    res.status(201).json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’embaucher ce profil du Talent Store.' });
  }
});

// ==================== 5. VOICE CALLS & TWILIO TELEPHONY ====================

nextgenPlatformRouter.get('/nextgen/voice/calls', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    await ensureOrgAccess(req, orgId);
    const calls = await listVoiceCallLogs(orgId, 30);
    res.json({ calls });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement historique appels.' });
  }
});

nextgenPlatformRouter.post('/nextgen/voice/eco-turn', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const transcript = String(req.body?.transcript || '').trim();
    await ensureOrgAccess(req, orgId);
    const out = await runEcoBrowserVoiceTurn({
      organizationId: orgId,
      agentId: typeof req.body?.agentId === 'string' ? req.body.agentId : undefined,
      transcript,
      userId: req.authUser?.id,
      preferredLanguage:
        typeof req.body?.preferredLanguage === 'string' ? (req.body.preferredLanguage as any) : undefined,
    });
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur tour vocal Mode Économie.' });
  }
});

nextgenPlatformRouter.post('/nextgen/voice/twilio-outbound', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const toPhoneNumber = String(req.body?.toPhoneNumber || '').trim();
    await ensureOrgAccess(req, orgId);

    const out = await triggerTwilioOutboundVoiceCall({
      organizationId: orgId,
      agentId: typeof req.body?.agentId === 'string' ? req.body.agentId : undefined,
      toPhoneNumber,
      openingMessage: typeof req.body?.openingMessage === 'string' ? req.body.openingMessage : undefined,
      requestBaseUrl: getReqBaseUrl(req),
    });
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de lancer l’appel Twilio.' });
  }
});

// Public Twilio TwiML webhook endpoint for real phone conversation turns
nextgenPlatformRouter.all('/nextgen/voice/twiml/:orgId/:agentId', async (req, res) => {
  try {
    const orgId = String(req.params.orgId || '').trim();
    const agentId = String(req.params.agentId || 'default').trim();
    const speechResult = typeof req.body?.SpeechResult === 'string' ? req.body.SpeechResult : undefined;
    const introMessage = typeof req.query.intro === 'string' ? req.query.intro : undefined;
    const actionUrl = `${getReqBaseUrl(req)}/api/nextgen/voice/twiml/${encodeURIComponent(orgId)}/${encodeURIComponent(agentId)}`;

    const xml = await buildTwilioVoiceTwiml({
      organizationId: orgId,
      agentId,
      speechResult,
      introMessage,
      actionUrl,
    });
    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    res.send(xml);
  } catch {
    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    res.send('<?xml version="1.0" encoding="UTF-8"?><Response><Say language="fr-FR">Erreur temporaire du serveur vocal Geniis.</Say></Response>');
  }
});

// ==================== 6. RENDER SERVER READINESS DIAGNOSTIC ====================

nextgenPlatformRouter.get('/nextgen/render-readiness', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const email = (req.authUser?.email || '').toLowerCase();
    const demoKey = req.platformSession?.demoKey;
    if (
      email === 'demo.entreprise@workforce.demo' ||
      email === 'demo.particulier@workforce.demo' ||
      demoKey === 'enterprise' ||
      demoKey === 'individual'
    ) {
      res.status(403).json({ error: 'Diagnostic serveur réservé aux administrateurs.' });
      return;
    }
    const orgId =
      typeof req.query.organizationId === 'string' && req.query.organizationId.trim()
        ? req.query.organizationId.trim()
        : 'preview-org-default';
    await repository.assertAdminAuthority(req.authUser?.id || 'preview-user', orgId);

    const readiness = getIntegrationReadiness();
    const twilioCreds = await getTwilioVoiceCredentials().catch(() => ({
      accountSid: '',
      authToken: '',
      fromNumber: '',
      configured: false,
    }));
    const envPort = Number(process.env.PORT);
    const effectivePort = envPort > 0 ? envPort : 3000;
    const renderBlueprintPresent = fs.existsSync(path.resolve(process.cwd(), 'render.yaml'));

    const warnings: string[] = [];
    if (!readiness.supabaseDbReady) {
      warnings.push('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY absents : la file proactive et le graphe mémoire tournent en RAM (réinitialisés lors d’un redémarrage serveur).');
    }
    if (!readiness.r2StorageReady) {
      warnings.push('Cloudflare R2 non configuré : configurez R2_* pour conserver durablement vos PDF/DOCX/médias.');
    }
    if (!readiness.geminiReady) {
      warnings.push('GEMINI_API_KEY absent : l’audio temps réel WebRTC/WebSocket et les embeddings sémantiques nécessitent cette clé.');
    }
    if (!twilioCreds.configured) {
      warnings.push('Twilio Voice non configuré : ajoutez TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN et TWILIO_FROM_NUMBER pour les appels téléphoniques PSTN.');
    }

    const report: RenderReadinessReport = {
      portBoundEnv: true,
      effectivePort,
      nodeVersion: process.version,
      websocketServerReady: isLiveVoiceWebSocketReady(),
      durableQueueBackend: readiness.supabaseDbReady ? 'supabase_postgres' : 'in_memory_fallback',
      r2ObjectStorageReady: readiness.r2StorageReady,
      geminiLiveReady: readiness.geminiReady,
      embeddingsReady: readiness.geminiReady,
      twilioVoiceReady: twilioCreds.configured,
      renderBlueprintPresent,
      warnings,
    };

    res.json({ report });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès administrateur requis.' });
  }
});

export { nextgenPlatformRouter };
