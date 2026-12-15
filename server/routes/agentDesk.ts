import express from 'express';
import multer from 'multer';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
  type WorkHorizon,
} from '../../src/shared/types.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  activateDueScheduledMeetings,
  addGoalForAgent,
  autoResumeDueDeskTasks,
  closeMeetingWithMinutes,
  createMeetingThread,
  decideOnDeskTask,
  deleteGoalForAgent,
  ensureDirectThreadForAgent,
  getOrSeedGoalsForAgent,
  getThreadById,
  listAllOrganizationGoals,
  listThreadsForOrganization,
  processUploadedDeskFiles,
  reviseDeskTaskDeliverable,
  rollbackDeskTaskSiteAction,
  runAgentDeskMessageTurn,
  updateGoalForAgent,
  updateMeetingReportReaders,
  updateMeetingThread,
} from '../services/agentDeskEngine.ts';
import {
  resolveDeskFilePreview,
  resolveDeskStoredFile,
  verifyDeskFileSignature,
} from '../services/deskFileStorage.ts';

const agentDeskRouter = express.Router();

const deskUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getActor(req: AuthenticatedRequest) {
  return {
    userId: req.authUser?.id || 'preview-user',
    email: req.authUser?.email || 'session@locale.privee',
  };
}

async function resolveOrgData(req: AuthenticatedRequest, orgId: string) {
  if (!orgId) {
    throw new Error('Identifiant d’organisation requis.');
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
  const { userId, email } = getActor(req);
  return repository.getBootstrapData(userId, email, orgId);
}

// Serve uploaded media, PDF, Office, visual, ZIP, and text files from external storage (R2 or disk, never Postgres)
agentDeskRouter.get('/desk/files/:fileKey', async (req, res) => {
  try {
    const fileKey = String(req.params.fileKey || '').trim();
    const sig = String(req.query.sig || '').trim();
    if (!verifyDeskFileSignature(fileKey, sig)) {
      res.status(403).json({ error: 'Signature de fichier invalide ou expirée.' });
      return;
    }

    const resolved = await resolveDeskStoredFile(fileKey);
    if (!resolved) {
      res.status(404).json({ error: 'Fichier introuvable dans le stockage externe.' });
      return;
    }

    if (resolved.kind === 'r2_redirect') {
      res.redirect(302, resolved.signedUrl);
      return;
    }

    const isDownload = req.query.download === '1' || req.query.download === 'true';
    const safeFilename = resolved.filename.replace(/[\r\n"]/g, '_');
    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(resolved.buffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la lecture du fichier.' });
  }
});

// Return structured preview JSON for the "Voir" Deliverable Preview Modal before download
agentDeskRouter.get('/desk/files/:fileKey/preview', async (req, res) => {
  try {
    const fileKey = String(req.params.fileKey || '').trim();
    const sig = String(req.query.sig || '').trim();
    if (!verifyDeskFileSignature(fileKey, sig)) {
      res.status(403).json({ error: 'Signature de prévisualisation invalide ou expirée.' });
      return;
    }
    const preview = await resolveDeskFilePreview(fileKey);
    if (!preview) {
      res.status(404).json({ error: 'Aperçu structuré introuvable pour ce fichier.' });
      return;
    }
    res.json({ preview });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lecture aperçu fichier.' });
  }
});

// Get all direct + meeting threads and all J/S/M/A goals for the organization
agentDeskRouter.get('/desk/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const boot = await resolveOrgData(req, orgId);
    await activateDueScheduledMeetings(orgId, boot.agents).catch(() => undefined);
    await autoResumeDueDeskTasks(orgId, boot.agents).catch(() => undefined);
    const [threads, goals] = await Promise.all([
      listThreadsForOrganization(orgId, boot.agents),
      listAllOrganizationGoals(orgId, boot.agents),
    ]);
    res.json({ threads, goals });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de charger le bureau des agents.' });
  }
});

// Ensure/open direct 1-on-1 desk thread for a specific agent
agentDeskRouter.post('/desk/threads/direct', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const agentId = String(req.body?.agentId || '').trim();
    const boot = await resolveOrgData(req, orgId);
    const agent = boot.agents.find((a) => a.id === agentId);
    if (!agent) {
      res.status(404).json({ error: 'Employé IA introuvable dans cette organisation.' });
      return;
    }
    const [thread, goals] = await Promise.all([
      ensureDirectThreadForAgent(orgId, agent),
      getOrSeedGoalsForAgent(orgId, agent),
    ]);
    res.json({ thread, goals });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’ouvrir la conversation.' });
  }
});

// Create a group meeting room with selected AI employees (instant or scheduled)
agentDeskRouter.post('/desk/threads/meeting', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const title = String(req.body?.title || '').trim();
    const topic = typeof req.body?.topic === 'string' ? req.body.topic : undefined;
    const participantAgentIds = Array.isArray(req.body?.participantAgentIds)
      ? req.body.participantAgentIds.map(String)
      : [];
    const scheduledAt = typeof req.body?.scheduledAt === 'string' && req.body.scheduledAt.trim()
      ? req.body.scheduledAt.trim()
      : null;
    const agendaItems = Array.isArray(req.body?.agendaItems)
      ? req.body.agendaItems.map(String).filter(Boolean)
      : [];
    const reportReaderAgentIds = Array.isArray(req.body?.reportReaderAgentIds)
      ? req.body.reportReaderAgentIds.map(String).filter(Boolean)
      : [];

    if (title.length < 2) {
      res.status(400).json({ error: 'Donnez un titre clair à la réunion (2 caractères minimum).' });
      return;
    }

    const boot = await resolveOrgData(req, orgId);
    const thread = await createMeetingThread({
      organizationId: orgId,
      title,
      topic,
      participantAgentIds,
      scheduledAt,
      agendaItems,
      reportReaderAgentIds,
      agents: boot.agents,
    });
    res.status(201).json({ thread });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de créer la réunion.' });
  }
});

// Update meeting participants, title, topic, schedule, agenda, or authorized readers
agentDeskRouter.patch('/desk/threads/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const threadId = String(req.params.id || '').trim();
    const boot = await resolveOrgData(req, orgId);
    const thread = await updateMeetingThread({
      organizationId: orgId,
      threadId,
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      topic: typeof req.body?.topic === 'string' ? req.body.topic : undefined,
      participantAgentIds: Array.isArray(req.body?.participantAgentIds)
        ? req.body.participantAgentIds.map(String)
        : undefined,
      scheduledAt: req.body?.scheduledAt !== undefined ? req.body.scheduledAt : undefined,
      agendaItems: Array.isArray(req.body?.agendaItems)
        ? req.body.agendaItems.map(String)
        : undefined,
      reportReaderAgentIds: Array.isArray(req.body?.reportReaderAgentIds)
        ? req.body.reportReaderAgentIds.map(String)
        : undefined,
      agents: boot.agents,
    });
    res.json({ thread });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de mettre à jour la réunion.' });
  }
});

// Explicitly close a meeting and generate automatic PDF + DOCX minutes + persistent active memory
agentDeskRouter.post('/desk/threads/:id/close-meeting', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const threadId = String(req.params.id || '').trim();
    const conclusionNote = typeof req.body?.conclusionNote === 'string' ? req.body.conclusionNote : undefined;
    const reportReaderAgentIds = Array.isArray(req.body?.reportReaderAgentIds)
      ? req.body.reportReaderAgentIds.map(String)
      : undefined;

    const boot = await resolveOrgData(req, orgId);
    const result = await closeMeetingWithMinutes({
      organizationId: orgId,
      threadId,
      agents: boot.agents,
      reportReaderAgentIds,
      conclusionNote,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de clôturer la réunion.' });
  }
});

// Update which absent agents are authorized to read the closed meeting minutes & memory
agentDeskRouter.post('/desk/threads/:id/report-readers', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const threadId = String(req.params.id || '').trim();
    const reportReaderAgentIds = Array.isArray(req.body?.reportReaderAgentIds)
      ? req.body.reportReaderAgentIds.map(String)
      : [];

    const boot = await resolveOrgData(req, orgId);
    const thread = await updateMeetingReportReaders({
      organizationId: orgId,
      threadId,
      reportReaderAgentIds,
      agents: boot.agents,
    });
    res.json({ thread });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de mettre à jour les droits de lecture.' });
  }
});

// Request deliverable corrections ("Demander des corrections") -> agent revises and regenerates files
agentDeskRouter.post('/desk/tasks/:taskId/request-revision', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const taskId = String(req.params.taskId || '').trim();
    const correctionRequest = String(req.body?.correctionRequest || '').trim();
    if (correctionRequest.length < 3) {
      res.status(400).json({ error: 'Décrivez la correction souhaitée (3 caractères minimum).' });
      return;
    }

    const boot = await resolveOrgData(req, orgId);
    const result = await reviseDeskTaskDeliverable({
      organizationId: orgId,
      taskId,
      correctionRequest,
      agents: boot.agents,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de demander la correction.' });
  }
});

// Send chat message with optional multimodal files (images, PDF, Word, Excel, PowerPoint, txt, csv, audio, video)
agentDeskRouter.post(
  '/desk/threads/:id/messages',
  verifySupabaseAuth,
  deskUpload.array('files', 8),
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || '').trim();
      const threadId = String(req.params.id || '').trim();
      const rawContent = String(req.body?.content || '').trim();
      const rawHorizon = String(req.body?.horizonHint || '').trim();
      const rawLang = String(req.body?.language || 'fr').trim();

      const boot = await resolveOrgData(req, orgId);
      const threads = await listThreadsForOrganization(orgId, boot.agents);
      const thread = (await getThreadById(orgId, threadId)) || threads.find((t) => t.id === threadId);
      if (!thread) {
        res.status(404).json({ error: 'Conversation introuvable.' });
        return;
      }

      const files = Array.isArray(req.files) ? req.files : [];
      if (!rawContent && files.length === 0) {
        res.status(400).json({ error: 'Saisissez un message ou joignez au moins un fichier.' });
        return;
      }

      const uploads = await processUploadedDeskFiles(
        files.map((f) => ({
          originalname: f.originalname,
          mimetype: f.mimetype,
          size: f.size,
          buffer: f.buffer,
        })),
        orgId,
      );

      const horizonHint: WorkHorizon | undefined =
        rawHorizon === 'day' || rawHorizon === 'week' || rawHorizon === 'month' || rawHorizon === 'year'
          ? rawHorizon
          : undefined;

      const safeLang = (
        SUPPORTED_LANGUAGES.includes(rawLang as SupportedLanguage) ? rawLang : 'fr'
      ) as SupportedLanguage;

      const availableCredits =
        Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

      const result = await runAgentDeskMessageTurn({
        organizationId: orgId,
        thread,
        agents: boot.agents,
        schedules: boot.schedules,
        userMessage: rawContent,
        uploads,
        horizonHint,
        language: safeLang,
        availableCredits,
      });

      const wasCreditBlocked = result.createdTasks.some((t) => t.blockerCategory === 'credit_exhausted');
      if (!wasCreditBlocked) {
        await repository
          .meterCredits(
            orgId,
            'ai_reasoning',
            -0.3,
            `Interaction Bureau IA : ${thread.title}`,
            `desk-${thread.id}-${Date.now()}`,
          )
          .catch(() => undefined);
      }

      const goals = await listAllOrganizationGoals(orgId, boot.agents);
      res.status(201).json({
        userMsg: result.userMsg,
        agentMessages: result.agentMessages,
        createdTasks: result.createdTasks,
        thread: result.updatedThread,
        goals,
      });
    } catch (err: any) {
      console.error('Desk chat turn error:', err);
      res.status(500).json({ error: err?.message || 'Erreur lors de l’échange avec l’employé IA.' });
    }
  },
);

// Boss verification / approval / rejection of a task step
agentDeskRouter.post('/desk/tasks/:taskId/decision', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const taskId = String(req.params.taskId || '').trim();
    const decision = String(req.body?.decision || '').trim();
    const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback : undefined;

    if (!['verify', 'approve', 'reject'].includes(decision)) {
      res.status(400).json({ error: 'Décision invalide (verify, approve ou reject requis).' });
      return;
    }

    await resolveOrgData(req, orgId);
    const out = await decideOnDeskTask({
      organizationId: orgId,
      taskId,
      decision: decision as 'verify' | 'approve' | 'reject',
      feedback,
    });
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’enregistrer la validation.' });
  }
});

// 1-click Rollback on live CMS action executed from a desk task
agentDeskRouter.post('/desk/tasks/:taskId/rollback-site', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const taskId = String(req.params.taskId || '').trim();
    await resolveOrgData(req, orgId);
    const out = await rollbackDeskTaskSiteAction({
      organizationId: orgId,
      taskId,
    });
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’annuler l’action sur le site.' });
  }
});

// Add a Day / Week / Month / Year work goal for an agent
agentDeskRouter.post('/desk/goals', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const agentId = String(req.body?.agentId || '').trim();
    const horizon = String(req.body?.horizon || 'day').trim() as WorkHorizon;
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const targetMetric = typeof req.body?.targetMetric === 'string' ? req.body.targetMetric : undefined;
    const dueLabel = typeof req.body?.dueLabel === 'string' ? req.body.dueLabel : undefined;

    if (!['day', 'week', 'month', 'year'].includes(horizon)) {
      res.status(400).json({ error: 'Horizon invalide (day, week, month ou year).' });
      return;
    }
    if (title.length < 3) {
      res.status(400).json({ error: 'Titre d’objectif requis (3 caractères minimum).' });
      return;
    }

    const boot = await resolveOrgData(req, orgId);
    const agent = boot.agents.find((a) => a.id === agentId);
    if (!agent) {
      res.status(404).json({ error: 'Employé introuvable.' });
      return;
    }

    const goal = await addGoalForAgent({
      organizationId: orgId,
      agent,
      horizon,
      title,
      description: description || title,
      targetMetric,
      dueLabel,
    });
    const goals = await listAllOrganizationGoals(orgId, boot.agents);
    res.status(201).json({ goal, goals });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’ajouter l’objectif.' });
  }
});

// Update an agent goal
agentDeskRouter.patch('/desk/goals/:goalId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const agentId = String(req.body?.agentId || '').trim();
    const goalId = String(req.params.goalId || '').trim();
    const boot = await resolveOrgData(req, orgId);
    const updated = await updateGoalForAgent(orgId, agentId, goalId, {
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      progressPercent:
        typeof req.body?.progressPercent === 'number' ? req.body.progressPercent : undefined,
      status: req.body?.status,
      targetMetric: typeof req.body?.targetMetric === 'string' ? req.body.targetMetric : undefined,
      lastAgentNote: typeof req.body?.lastAgentNote === 'string' ? req.body.lastAgentNote : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Objectif introuvable.' });
      return;
    }
    const goals = await listAllOrganizationGoals(orgId, boot.agents);
    res.json({ goal: updated, goals });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour objectif.' });
  }
});

// Delete an agent goal
agentDeskRouter.delete('/desk/goals/:goalId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || req.body?.organizationId || '').trim();
    const agentId = String(req.query.agentId || req.body?.agentId || '').trim();
    const goalId = String(req.params.goalId || '').trim();
    const boot = await resolveOrgData(req, orgId);
    const deleted = await deleteGoalForAgent(orgId, agentId, goalId);
    const goals = await listAllOrganizationGoals(orgId, boot.agents);
    res.json({ deleted, goals });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression objectif.' });
  }
});

export default agentDeskRouter;
