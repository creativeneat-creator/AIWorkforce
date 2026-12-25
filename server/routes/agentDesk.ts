import crypto from 'node:crypto';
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
  generateHdImageForDeskMessage,
  getOrSeedGoalsForAgent,
  getThreadById,
  listAllOrganizationGoals,
  listThreadsForOrganization,
  processUploadedDeskFiles,
  resolveCodeDelegationForDeskMessage,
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
import { verifyDocumentSealPersistent } from '../services/documentExporter.ts';
import { authSecurityStore } from '../services/authSecurityStore.ts';
import { dispatchTransactionalEmail } from '../services/otpEngine.ts';
import { validateEmailWithShield } from '../services/emailShield.ts';
import {
  listEnterpriseClauses,
  createEnterpriseClause,
  updateEnterpriseClause,
  deleteEnterpriseClause,
  ingestDeliverableAsGoldStandard,
  getAgentIntelligenceCacheStats,
  purgeAgentIntelligenceCache,
  listGlobalTier1Rules,
} from '../services/grandRagAndCacheService.ts';
import { generateUnifiedAiTextOrJson } from '../services/unifiedAiBrain.ts';
import {
  DEFAULT_ABSENCE_ACCESS_MODULES,
  getAbsenceIntendanceReport,
  getOrgAbsenceMandate,
  revokeOrExpireOrgAbsenceMandate,
  saveOrgAbsenceMandate,
} from '../services/absenceDelegationService.ts';

function formatIcsDateUtc(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return safe.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function buildMeetingIcsContent(params: {
  threadId: string;
  title: string;
  topic?: string;
  scheduledAt?: string | null;
  createdAt: string;
  agendaItems?: string[];
  participants: string[];
  organizerEmail?: string;
}): string {
  const startDate = params.scheduledAt && !Number.isNaN(Date.parse(params.scheduledAt))
    ? new Date(params.scheduledAt)
    : new Date(params.createdAt || Date.now());
  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  const descLines = [
    params.topic ? `Objet : ${params.topic}` : '',
    params.participants.length > 0 ? `Collaborateurs IA présents : ${params.participants.join(', ')}` : '',
    params.agendaItems && params.agendaItems.length > 0
      ? `Ordre du jour : ${params.agendaItems.map((a, i) => `${i + 1}. ${a}`).join(' | ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Geniis//Meeting Desk//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:geniis-meeting-${params.threadId}@geniis.local`,
    `DTSTAMP:${formatIcsDateUtc(new Date())}`,
    `DTSTART:${formatIcsDateUtc(startDate)}`,
    `DTEND:${formatIcsDateUtc(endDate)}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(descLines || 'Réunion de travail orchestrée depuis le Bureau des Agents.')}`,
    `ORGANIZER;CN="Geniis":MAILTO:${params.organizerEmail || 'noreply@geniis.local'}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

const agentDeskRouter = express.Router();

const deskUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getActor(req: AuthenticatedRequest) {
  const email = req.authUser?.email || 'session@locale.privee';
  const rawName = String(
    req.authUser?.user_metadata?.full_name ||
      req.authUser?.user_metadata?.name ||
      req.platformSession?.fullName ||
      '',
  ).trim();
  return {
    userId: req.authUser?.id || 'preview-user',
    email,
    fullName: rawName,
  };
}

async function resolveActorDisplayName(req: AuthenticatedRequest): Promise<string> {
  const actor = getActor(req);
  if (actor.fullName) return actor.fullName;
  try {
    const profile = await authSecurityStore.getUserProfile(actor.userId, actor.email);
    if (profile?.fullName?.trim()) return profile.fullName.trim();
  } catch {
    // non-blocking
  }
  if (actor.email && actor.email !== 'session@locale.privee') {
    const local = actor.email.split('@')[0] || '';
    if (local) return local.charAt(0).toUpperCase() + local.slice(1);
  }
  return '';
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
    const [boot, actorName] = await Promise.all([
      resolveOrgData(req, orgId),
      resolveActorDisplayName(req),
    ]);
    await activateDueScheduledMeetings(orgId, boot.agents).catch(() => undefined);
    await autoResumeDueDeskTasks(orgId, boot.agents).catch(() => undefined);
    const [threads, goals] = await Promise.all([
      listThreadsForOrganization(orgId, boot.agents, actorName),
      listAllOrganizationGoals(orgId, boot.agents),
    ]);
    res.json({ threads, goals });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de charger le bureau des agents.' });
  }
});

// Synthesize neural agent voice audio (or signal fallback to native browser SpeechSynthesis)
agentDeskRouter.post('/desk/tts', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const rawText = String(req.body?.text || '').trim();
    const orgId = String(req.body?.organizationId || '').trim();
    if (!rawText) {
      res.status(400).json({ error: 'Texte requis pour la synthèse vocale.' });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.json({ fallback: true, reason: 'no_api_key' });
      return;
    }

    if (orgId) {
      await repository
        .meterCredits(
          orgId,
          'ai_reasoning',
          -0.2,
          'Synthèse vocale Studio IA de l’agent',
          `tts-${req.authUser?.id || 'anon'}-${crypto.randomUUID()}`,
        )
        .catch(() => undefined);
    }

    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const cleanText = rawText.slice(0, 1200);

    const interaction = await (ai as any).interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: cleanText,
    });

    const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
    const audioOut = outputs.find(
      (o: any) => o?.type === 'audio' && typeof o?.data === 'string',
    );
    if (audioOut?.data) {
      res.json({
        audioBase64: audioOut.data,
        mimeType: audioOut.mime_type || 'audio/mp3',
      });
      return;
    }

    res.json({ fallback: true });
  } catch (err: any) {
    res.json({ fallback: true, error: err?.message });
  }
});

// Ensure/open direct 1-on-1 desk thread for a specific agent
agentDeskRouter.post('/desk/threads/direct', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const agentId = String(req.body?.agentId || '').trim();
    const [boot, actorName] = await Promise.all([
      resolveOrgData(req, orgId),
      resolveActorDisplayName(req),
    ]);
    const agent = boot.agents.find((a) => a.id === agentId);
    if (!agent) {
      res.status(404).json({ error: 'Employé IA introuvable dans cette organisation.' });
      return;
    }
    const [thread, goals] = await Promise.all([
      ensureDirectThreadForAgent(orgId, agent, actorName),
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

// Download RFC 5545 (.ics) calendar invite for a meeting thread
agentDeskRouter.get('/desk/threads/:id/meeting.ics', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const threadId = String(req.params.id || '').trim();
    const boot = await resolveOrgData(req, orgId);
    const threads = await listThreadsForOrganization(orgId, boot.agents);
    const thread = (await getThreadById(orgId, threadId)) || threads.find((t) => t.id === threadId);
    if (!thread) {
      res.status(404).json({ error: 'Réunion introuvable.' });
      return;
    }
    const participantNames = thread.participantAgentIds
      .map((id) => boot.agents.find((a) => a.id === id)?.name)
      .filter((n): n is string => Boolean(n));
    const ics = buildMeetingIcsContent({
      threadId: thread.id,
      title: thread.title,
      topic: thread.topic,
      scheduledAt: thread.scheduledAt,
      createdAt: thread.createdAt,
      agendaItems: thread.agendaItems,
      participants: participantNames,
      organizerEmail: req.authUser?.email || 'bureau@aiworkforce.local',
    });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="reunion-${thread.id.slice(0, 8)}.ics"`);
    res.send(ics);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de générer le fichier calendrier .ics.' });
  }
});

// Send email invitations with RFC 5545 .ics calendar attachment
agentDeskRouter.post('/desk/threads/:id/send-invitations', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const threadId = String(req.params.id || '').trim();
    const rawInput = req.body?.emails ?? req.body?.recipients ?? '';
    const rawEmails: string[] = Array.isArray(rawInput)
      ? rawInput.map((e: unknown) => String(e || '').trim()).filter(Boolean)
      : String(rawInput)
          .split(/[,;\n]/)
          .map((e) => e.trim())
          .filter(Boolean);

    if (rawEmails.length === 0) {
      res.status(400).json({ error: 'Indiquez au moins une adresse e-mail destinataire.' });
      return;
    }

    const boot = await resolveOrgData(req, orgId);
    const threads = await listThreadsForOrganization(orgId, boot.agents);
    const thread = (await getThreadById(orgId, threadId)) || threads.find((t) => t.id === threadId);
    if (!thread) {
      res.status(404).json({ error: 'Réunion introuvable.' });
      return;
    }

    const validEmails: string[] = [];
    const rejectedEmails: { email: string; reason: string }[] = [];
    for (const candidate of rawEmails.slice(0, 20)) {
      const check = await validateEmailWithShield(candidate, {
        blockDisposableEmails: true,
        blockFakeAndTestEmails: false,
        blockDuplicateCanonicalEmails: false,
        verifyMxRecords: false,
        skipMxCheck: true,
      });
      if (check.valid) {
        validEmails.push(check.normalizedEmail);
      } else {
        rejectedEmails.push({ email: candidate, reason: check.message });
      }
    }

    if (validEmails.length === 0) {
      res.status(400).json({
        error: rejectedEmails[0]?.reason || 'Aucune adresse e-mail valide détectée.',
        rejectedEmails,
      });
      return;
    }

    const participantNames = thread.participantAgentIds
      .map((id) => boot.agents.find((a) => a.id === id)?.name)
      .filter((n): n is string => Boolean(n));
    const icsContent = buildMeetingIcsContent({
      threadId: thread.id,
      title: thread.title,
      topic: thread.topic,
      scheduledAt: thread.scheduledAt,
      createdAt: thread.createdAt,
      agendaItems: thread.agendaItems,
      participants: participantNames,
      organizerEmail: req.authUser?.email || 'bureau@aiworkforce.local',
    });

    const provider = await authSecurityStore.getActiveEmailProviderRuntime();
    const whenStr = thread.scheduledAt
      ? new Date(thread.scheduledAt).toLocaleString('fr-FR')
      : new Date(thread.createdAt).toLocaleString('fr-FR');
    const agendaHtml = (thread.agendaItems || []).length > 0
      ? `<ul>${(thread.agendaItems || []).map((a) => `<li>${a}</li>`).join('')}</ul>`
      : '<p>Session collaborative du Bureau IA.</p>';

    const dispatchResults = [];
    for (const recipient of validEmails) {
      const r = await dispatchTransactionalEmail(provider, {
        to: recipient,
        subject: `Invitation Réunion : ${thread.title} (${whenStr})`,
        text: `Vous êtes invité(e) à la réunion "${thread.title}" prévue le ${whenStr}.\nParticipants IA : ${participantNames.join(', ') || 'Équipe IA'}\n\nFichier calendrier .ics joint.`,
        html: `<div style="font-family:sans-serif;max-width:560px;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#0f172a;">Invitation : ${thread.title}</h2>
          <p style="color:#475569;font-size:14px;">Date : <strong>${whenStr}</strong></p>
          ${thread.topic ? `<p style="color:#334155;font-size:14px;">Objet : ${thread.topic}</p>` : ''}
          <p style="color:#334155;font-size:13px;">Participants IA : ${participantNames.join(', ') || 'Équipe IA'}</p>
          <div style="margin-top:12px;font-size:13px;color:#1e293b;"><strong>Ordre du jour :</strong>${agendaHtml}</div>
          <p style="margin-top:16px;font-size:12px;color:#64748b;">Pièce jointe : invitation calendrier standard (.ics).</p>
        </div>`,
        purpose: 'meeting_invite_ics',
        attachments: [
          {
            filename: `reunion-${thread.id.slice(0, 8)}.ics`,
            content: icsContent,
            contentType: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      });
      dispatchResults.push({ email: recipient, ...r });
    }

    await repository.recordAudit(orgId, {
      actorType: 'human',
      actorId: getActor(req).userId,
      action: 'meeting.ics_invitations_sent',
      targetType: 'desk_thread',
      targetId: thread.id,
      riskClass: 'B',
      decision: 'approved',
      metadata: {
        sentTo: validEmails,
        dispatchedCount: dispatchResults.filter((d) => d.dispatched).length,
        previewMode: dispatchResults.some((d) => d.previewMode),
      },
    });

    const anyDispatched = dispatchResults.some((d) => d.dispatched);
    const previewMode = dispatchResults.every((d) => d.previewMode);

    const sentCount = dispatchResults.filter((d) => d.dispatched).length;
    res.json({
      ok: true,
      sentCount,
      totalRecipients: validEmails.length,
      results: dispatchResults.map((d) => ({
        email: d.email,
        sent: Boolean(d.dispatched),
        previewMode: Boolean(d.previewMode),
        error: d.error,
      })),
      sentTo: validEmails,
      rejectedEmails,
      dispatched: anyDispatched,
      previewMode,
      providerLabel: dispatchResults[0]?.providerLabel || 'Non configuré',
      icsContent,
      message: anyDispatched
        ? `Invitations calendrier (.ics) envoyées à ${validEmails.length} destinataire(s).`
        : previewMode
          ? `Invitation .ics générée pour ${validEmails.length} destinataire(s). Configurez un fournisseur e-mail SMTP/Resend dans Sécurité Admin pour l'envoi automatique.`
          : `Invitation .ics préparée (erreur transport : ${dispatchResults[0]?.error || 'inconnue'}).`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors de l’envoi des invitations.' });
  }
});

// Verify cryptographic PDF deliverable seal
agentDeskRouter.post('/desk/verify-seal', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, sealId, contentSha256, hmacSha256 } = req.body || {};
    if (organizationId) {
      await resolveOrgData(req, String(organizationId));
    }
    const result = await verifyDocumentSealPersistent({
      sealId: typeof sealId === 'string' ? sealId : undefined,
      contentSha256: typeof contentSha256 === 'string' ? contentSha256 : undefined,
      hmacSha256: typeof hmacSha256 === 'string' ? hmacSha256 : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur vérification sceau PDF.' });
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
        userId: getActor(req).userId,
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
      const handledBySmartDelegationCost = result.agentMessages.some(
        (m) =>
          m.smartDelegation?.status === 'proposal' ||
          (m.smartDelegation?.kind === 'image_generation' && m.smartDelegation?.status === 'completed'),
      );
      if (!wasCreditBlocked && !result.cacheHit && !handledBySmartDelegationCost) {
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
        cacheHit: Boolean(result.cacheHit),
      });
    } catch (err: any) {
      console.error('Desk chat turn error:', err);
      const isPhoneStepUp =
        err?.code === 'PHONE_STEPUP_REQUIRED' ||
        String(err?.message || '').includes('PHONE_STEPUP_REQUIRED');
      res.status(isPhoneStepUp ? 403 : 500).json({
        error: String(err?.message || 'Erreur lors de l’échange avec l’employé IA.').replace(
          /^PHONE_STEPUP_REQUIRED:\s*/,
          '',
        ),
        ...(isPhoneStepUp ? { code: 'PHONE_STEPUP_REQUIRED' } : {}),
      });
    }
  },
);

// Proposition 2 (Option B): Upgrade free SVG diagram to HD image via Studio Graphique IA (2 credits)
agentDeskRouter.post('/desk/messages/:messageId/generate-hd-image', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const messageId = String(req.params.messageId || '').trim();
    if (!orgId || !messageId) {
      res.status(400).json({ error: 'organizationId et messageId requis.' });
      return;
    }
    const boot = await resolveOrgData(req, orgId);
    const availableCredits =
      Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);

    const out = await generateHdImageForDeskMessage({
      organizationId: orgId,
      messageId,
      agents: boot.agents,
      availableCredits,
    });

    if (!out.ok) {
      res.status(out.insufficientCredits ? 402 : 400).json({
        error: out.message,
        insufficientCredits: out.insufficientCredits,
        requiredCredits: out.requiredCredits,
      });
      return;
    }

    res.json({
      message: out.message,
      thread: out.thread,
      file: out.file,
      creditsSpent: out.creditsSpent,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de générer l’image HD.' });
  }
});

// Proposition 3: Resolve Just-In-Time consent for complex code execution (1 credit) vs free theory explanation
agentDeskRouter.post('/desk/messages/:messageId/resolve-delegation', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const messageId = String(req.params.messageId || '').trim();
    const decision = String(req.body?.decision || '').trim();
    const rawLang = String(req.body?.language || 'fr').trim();

    if (!orgId || !messageId) {
      res.status(400).json({ error: 'organizationId et messageId requis.' });
      return;
    }
    if (decision !== 'execute_code' && decision !== 'theory_only') {
      res.status(400).json({ error: 'Décision invalide (execute_code ou theory_only requis).' });
      return;
    }

    const boot = await resolveOrgData(req, orgId);
    const availableCredits =
      Number(boot.wallet?.monthlyIncludedCredits || 0) + Number(boot.wallet?.purchasedCredits || 0);
    const safeLang = (
      SUPPORTED_LANGUAGES.includes(rawLang as SupportedLanguage) ? rawLang : 'fr'
    ) as SupportedLanguage;

    const out = await resolveCodeDelegationForDeskMessage({
      organizationId: orgId,
      userId: getActor(req).userId,
      messageId,
      decision,
      agents: boot.agents,
      availableCredits,
      language: safeLang,
    });

    if (!out.ok) {
      res.status(out.insufficientCredits ? 402 : 400).json({
        error: out.message,
        insufficientCredits: out.insufficientCredits,
        requiredCredits: out.requiredCredits,
      });
      return;
    }

    res.json({
      updatedMessage: out.updatedMessage,
      replyMessage: out.replyMessage,
      thread: out.thread,
      creditsSpent: out.creditsSpent,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de résoudre la délégation.' });
  }
});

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

// ==========================================
// GRAND RAG & ENTERPRISE CLAUSES
// ==========================================

// List enterprise clauses and Gold Standards
agentDeskRouter.get('/desk/grand-rag/clauses', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const category = req.query.category ? String(req.query.category).trim() : undefined;
    const agentId = req.query.agentId ? String(req.query.agentId).trim() : undefined;
    await resolveOrgData(req, orgId);
    const clauses = await listEnterpriseClauses(orgId, { category: category as any, agentId });
    res.json({ clauses });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement des clauses Grand RAG.' });
  }
});

// Create a new enterprise directive, clause or ethic rule
agentDeskRouter.post('/desk/grand-rag/clauses', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    const category = String(req.body?.category || 'directive_patron').trim();
    const rawAssigned = Array.isArray(req.body?.assignedAgentIds)
      ? req.body.assignedAgentIds.map((x: any) => String(x || '').trim()).filter((x: string) => x && x !== 'all')
      : [];
    const legacyAgentId =
      req.body?.agentId && String(req.body.agentId).trim() !== 'all'
        ? String(req.body.agentId).trim()
        : undefined;
    const assignedAgentIds = rawAssigned.length > 0 ? rawAssigned : legacyAgentId ? [legacyAgentId] : [];
    const appliesToAllAgents =
      req.body?.appliesToAllAgents !== undefined
        ? Boolean(req.body.appliesToAllAgents) && assignedAgentIds.length === 0
        : assignedAgentIds.length === 0;
    const strictEnforcement = req.body?.strictEnforcement !== false;
    const priority: 1 | 2 | 3 = req.body?.priority === 2 ? 2 : req.body?.priority === 3 ? 3 : 1;

    if (!title || !content) {
      res.status(400).json({ error: 'Titre et contenu de la directive requis.' });
      return;
    }

    await resolveOrgData(req, orgId);
    const clause = await createEnterpriseClause({
      organizationId: orgId,
      title,
      content,
      category: category as any,
      appliesToAllAgents,
      assignedAgentIds,
      isStrictEnforcement: strictEnforcement,
      priority,
    });
    res.status(201).json({ clause });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur création de la directive.' });
  }
});

// Update an enterprise clause & automatically invalidate stale cache
agentDeskRouter.patch('/desk/grand-rag/clauses/:clauseId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const clauseId = String(req.params.clauseId || '').trim();
    await resolveOrgData(req, orgId);

    const rawAssigned = Array.isArray(req.body?.assignedAgentIds)
      ? req.body.assignedAgentIds.map((x: any) => String(x || '').trim()).filter((x: string) => x && x !== 'all')
      : undefined;
    const patch: any = {};
    if (typeof req.body?.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim();
    if (typeof req.body?.content === 'string' && req.body.content.trim()) patch.content = req.body.content.trim();
    if (typeof req.body?.category === 'string') patch.category = req.body.category.trim();
    if (req.body?.priority === 1 || req.body?.priority === 2 || req.body?.priority === 3) {
      patch.priority = req.body.priority;
    }
    if (typeof req.body?.strictEnforcement === 'boolean') {
      patch.isStrictEnforcement = req.body.strictEnforcement;
    }
    if (rawAssigned !== undefined) {
      patch.assignedAgentIds = rawAssigned;
      patch.appliesToAllAgents = req.body?.appliesToAllAgents !== false && rawAssigned.length === 0;
    } else if (typeof req.body?.appliesToAllAgents === 'boolean') {
      patch.appliesToAllAgents = req.body.appliesToAllAgents;
    }

    const updated = await updateEnterpriseClause(orgId, clauseId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Directive introuvable.' });
      return;
    }
    res.json({ clause: updated });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour de la directive.' });
  }
});

// Delete an enterprise clause
agentDeskRouter.delete('/desk/grand-rag/clauses/:clauseId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || req.body?.organizationId || '').trim();
    const clauseId = String(req.params.clauseId || '').trim();
    await resolveOrgData(req, orgId);
    const out = await deleteEnterpriseClause(orgId, clauseId);
    res.json({ success: out.success });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression de la directive.' });
  }
});

// Ingest an approved agent report or deliverable as a Gold Standard reference model
agentDeskRouter.post('/desk/grand-rag/ingest-deliverable', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const deliverableTitle = String(req.body?.deliverableTitle || '').trim();
    const deliverableContent = String(req.body?.deliverableContent || '').trim();
    const rawAgentId = String(req.body?.agentId || '').trim();
    const agentId = rawAgentId === 'all' ? '' : rawAgentId;
    const agentName = String(req.body?.agentName || '').trim();
    const taskId = req.body?.taskId ? String(req.body.taskId).trim() : undefined;

    if (!deliverableTitle || !deliverableContent) {
      res.status(400).json({ error: 'Titre et contenu du livrable requis pour ingestion.' });
      return;
    }

    await resolveOrgData(req, orgId);
    const clause = await ingestDeliverableAsGoldStandard({
      organizationId: orgId,
      deliverableTitle,
      deliverableContent,
      agentId: agentId || undefined,
      agentName: agentName || undefined,
      taskId,
    });
    res.status(201).json({ clause });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur ingestion livrable de référence.' });
  }
});

// ==========================================
// AGENT INTELLIGENCE CACHE
// ==========================================

// Get cache telemetry (hits, credit savings, token savings)
agentDeskRouter.get('/desk/cache/stats', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const agentId = req.query.agentId ? String(req.query.agentId).trim() : undefined;
    await resolveOrgData(req, orgId);
    const stats = await getAgentIntelligenceCacheStats(orgId, agentId);
    res.json({ stats });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lecture statistiques cache.' });
  }
});

// Purge cache entries for organization or agent
agentDeskRouter.post('/desk/cache/purge', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const agentId = req.body?.agentId ? String(req.body.agentId).trim() : undefined;
    await resolveOrgData(req, orgId);
    const { deletedCount } = await purgeAgentIntelligenceCache(orgId, agentId);
    res.json({ success: true, purgedCount: deletedCount });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur vidage du cache.' });
  }
});

// Unified Grand RAG overview for "Entraîner votre Agent" (Tier 1 Global read-only + Tier 2/3 Clauses + Cache Telemetry)
agentDeskRouter.get('/desk/grand-rag/overview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    const agentId = req.query.agentId ? String(req.query.agentId).trim() : undefined;
    await resolveOrgData(req, orgId);
    const [tier1Rules, clauses, cacheStats] = await Promise.all([
      listGlobalTier1Rules(true),
      listEnterpriseClauses(orgId, { agentId }),
      getAgentIntelligenceCacheStats(orgId, agentId),
    ]);

    const strictCount = clauses.filter((c) => c.isStrictEnforcement).length;
    const goldCount = clauses.filter((c) => c.category === 'livrable_reference').length;
    const rawScore =
      Math.min(25, tier1Rules.length * 6) +
      Math.min(45, clauses.length * 9 + strictCount * 4) +
      Math.min(20, goldCount * 10) +
      Math.min(10, cacheStats.totalEntries * 2);
    const maturityScore = Math.max(0, Math.min(100, rawScore));

    res.json({
      tier1Rules,
      clauses,
      cacheStats,
      maturityScore,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur chargement Vue Entraînement Grand RAG.' });
  }
});

// Live Simulator to test how an agent answers under Tier 1 + Tier 2/3 + Semantic Cache
agentDeskRouter.post('/desk/grand-rag/simulate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const agentId = req.body?.agentId ? String(req.body.agentId).trim() : undefined;
    const queryText = String(req.body?.queryText || '').trim();
    if (!queryText) {
      res.status(400).json({ error: 'Saisissez une question test pour simuler votre agent.' });
      return;
    }

    const orgData = await resolveOrgData(req, orgId);
    const agent = agentId
      ? orgData.agents.find((a) => a.id === agentId)
      : orgData.agents.find((a) => a.status === 'active') || orgData.agents[0];
    const [tier1Rules, clauses] = await Promise.all([
      listGlobalTier1Rules(true),
      listEnterpriseClauses(orgId, { agentId: agent?.id }),
    ]);

    const aiRes = await generateUnifiedAiTextOrJson({
      organizationId: orgId,
      userId: req.authUser?.id,
      preference:
        agent?.roleProfile?.aiModelPreference ||
        agent?.agentOsMemory?.roleProfile?.aiModelPreference,
      agentId: agent?.id || undefined,
      agentName: agent?.name || 'Agent Entreprise',
      agentRole: agent?.roleTitle || agent?.department || 'Collaborateur IA',
      includeOrgMemory: true,
      cachePrompt: queryText,
      prompt: [
        `Simulation d'entraînement client / interne :`,
        `Question posée à l'agent : « ${queryText} »`,
        `Réponds exactement comme le collaborateur interne de « ${orgData.activeOrganization.name} » en appliquant strictement les clauses patronales (Palier 2/3) et le socle plateforme (Palier 1).`,
        `Sois concret, clair et directement utilisable.`,
      ].join('\n\n'),
      systemInstruction: `Tu es ${agent?.name || 'le collaborateur interne'} (${agent?.roleTitle || agent?.department || 'Assistant Entreprise'}) de ${orgData.activeOrganization.name}.`,
      operationLabel: 'Simulation Grand RAG',
      availableCredits: orgData.wallet
        ? orgData.wallet.monthlyIncludedCredits + orgData.wallet.purchasedCredits
        : undefined,
    });

    res.json({
      reply: aiRes.text,
      cacheHit: Boolean(aiRes.cacheHit),
      cacheMatchType: aiRes.cacheMatchType || null,
      modelUsed: aiRes.modelUsed || aiRes.modelId,
      modelDisplayName: aiRes.modelDisplayName,
      creditsCharged: aiRes.creditsCharged,
      appliedTier1Rules: tier1Rules.slice(0, 6).map((r) => ({ id: r.id, title: r.title, domain: r.domain })),
      appliedTier2Clauses: clauses.slice(0, 8).map((c) => ({ id: c.id, title: c.title, category: c.category })),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors de la simulation.' });
  }
});

// ==================== WORKSPACE ABSENCE & DELEGATION MANDATES ====================
agentDeskRouter.get('/desk/absence-mandate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await resolveOrgData(req, orgId);
    const includeInactive = req.query.includeInactive === 'true';
    const mandate = await getOrgAbsenceMandate(orgId, includeInactive);
    res.json({
      mandate,
      defaultAccessModules: DEFAULT_ABSENCE_ACCESS_MODULES,
    });
  } catch (err: any) {
    const msg = err?.message || 'Erreur lecture mandat d’absence.';
    const isAuth = /accès|refus|autoris|organisation|requis|authent/i.test(msg);
    res.status(isAuth ? 403 : 400).json({ error: msg });
  }
});

agentDeskRouter.get('/desk/absence-mandate/report', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await resolveOrgData(req, orgId);
    const [mandate, report] = await Promise.all([
      getOrgAbsenceMandate(orgId, true),
      getAbsenceIntendanceReport(orgId),
    ]);
    res.json({
      mandate,
      report,
      defaultAccessModules: DEFAULT_ABSENCE_ACCESS_MODULES,
    });
  } catch (err: any) {
    const msg = err?.message || 'Erreur lecture rapport d’intendance.';
    const isAuth = /accès|refus|autoris|organisation|requis|authent/i.test(msg);
    res.status(isAuth ? 403 : 400).json({ error: msg });
  }
});

agentDeskRouter.post('/desk/absence-mandate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgData = await resolveOrgData(req, orgId);
    const { mandate, syncStats } = await saveOrgAbsenceMandate({
      organizationId: orgId,
      userId: getActor(req).userId,
      agents: orgData.agents,
      targetScope: req.body?.targetScope,
      agentId: req.body?.agentId,
      selectedAgentIds: req.body?.selectedAgentIds,
      delegationType: req.body?.delegationType,
      supervisorAgentId: req.body?.supervisorAgentId,
      deviceScope: req.body?.deviceScope,
      syncDevices: req.body?.syncDevices,
      cmsAutopilotMode: req.body?.cmsAutopilotMode,
      grantedAccessModules: req.body?.grantedAccessModules,
      allowVaultUploadAndExport: req.body?.allowVaultUploadAndExport,
      allowWhatsAdsSpend: req.body?.allowWhatsAdsSpend,
      blackoutRedLines: req.body?.blackoutRedLines,
      durationMinutes: req.body?.durationMinutes,
      durationLabel: req.body?.durationLabel,
      maxBudgetMinor: req.body?.maxBudgetMinor,
      reason: req.body?.reason,
    });
    res.json({ success: true, mandate, syncStats });
  } catch (err: any) {
    const msg = err?.message || 'Erreur enregistrement mandat d’absence.';
    const isAuth = /accès|refus|autoris|organisation|requis|authent/i.test(msg);
    res.status(isAuth ? 403 : 400).json({ error: msg });
  }
});

agentDeskRouter.post('/desk/absence-mandate/revoke', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await resolveOrgData(req, orgId);
    await revokeOrExpireOrgAbsenceMandate(orgId, getActor(req).userId, false);
    res.json({ success: true });
  } catch (err: any) {
    const msg = err?.message || 'Erreur révocation mandat d’absence.';
    const isAuth = /accès|refus|autoris|organisation|requis|authent/i.test(msg);
    res.status(isAuth ? 403 : 400).json({ error: msg });
  }
});

export default agentDeskRouter;


