import crypto from 'node:crypto';
import zlib from 'node:zlib';
import ExcelJS from 'exceljs';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  AgentInteractionMode,
  AgentRecord,
  AgentSchedule,
  AgentWorkGoal,
  AssetCategory,
  DeskAttachmentCategory,
  DeskChatAttachment,
  DeskChatMessage,
  DeskChatThread,
  DeskTaskStatus,
  DeskTaskStep,
  SupportedLanguage,
  WorkHorizon,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { storeDeskBinaryFile } from './deskFileStorage.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canUseSupabaseDesk(organizationId: string): boolean {
  return Boolean(getSupabaseAdmin() && UUID_RE.test(organizationId));
}

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur d’intelligence opérationnelle est momentanément indisponible.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ==================== PURE NODE OFFICE / DOCUMENT TEXT EXTRACTION ====================

function extractZipEntriesText(buffer: Buffer, pathFilter: (entryName: string) => boolean): string {
  const chunks: string[] = [];
  let offset = 0;
  while (offset + 30 < buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) {
      const nextIdx = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), offset + 1);
      if (nextIdx === -1) break;
      offset = nextIdx;
      continue;
    }
    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    if (nameStart + fileNameLen > buffer.length || dataStart + compressedSize > buffer.length) {
      break;
    }
    const entryName = buffer.subarray(nameStart, nameStart + fileNameLen).toString('utf-8');
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    if (pathFilter(entryName) && compressedSize > 0) {
      try {
        const raw =
          compressionMethod === 0
            ? compressedData
            : compressionMethod === 8
              ? zlib.inflateRawSync(compressedData)
              : null;
        if (raw) {
          const xml = raw.toString('utf-8');
          const textOnly = xml
            .replace(/<w:p[^>]*>/g, '\n')
            .replace(/<a:p[^>]*>/g, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/[ \t]+/g, ' ')
            .replace(/\n\s*\n+/g, '\n')
            .trim();
          if (textOnly) {
            chunks.push(`[${entryName}]\n${textOnly}`);
          }
        }
      } catch {
        // skip corrupted or encrypted entry
      }
    }
    offset = dataStart + Math.max(1, compressedSize);
  }
  return chunks.join('\n\n').slice(0, 14000);
}

function classifyAttachmentCategory(filename: string, mimeType: string): DeskAttachmentCategory {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)$/.test(lower)) return 'image';
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/.test(lower)) return 'audio';
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|avi|mkv)$/.test(lower)) return 'video';
  if (/\.(xlsx|xls|ods)$/.test(lower) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return 'spreadsheet';
  }
  if (/\.(docx|doc|odt|rtf)$/.test(lower) || mime.includes('wordprocessing') || mime.includes('msword')) {
    return 'document';
  }
  if (/\.(pptx|ppt|odp)$/.test(lower) || mime.includes('presentation') || mime.includes('powerpoint')) {
    return 'presentation';
  }
  if (
    mime.startsWith('text/') ||
    /\.(txt|md|csv|tsv|json|xml|yaml|yml|ts|tsx|js|jsx|py|html|css|sql)$/.test(lower)
  ) {
    return 'text';
  }
  return 'other';
}

function mapDeskCategoryToAssetCategory(cat: DeskAttachmentCategory): AssetCategory {
  if (cat === 'pdf') return 'pdf';
  if (cat === 'image' || cat === 'audio' || cat === 'video') return 'media';
  return 'document';
}

export interface ProcessedDeskUpload {
  attachment: DeskChatAttachment;
  geminiParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
}

/**
 * Processes uploaded files for live multimodal Gemini reasoning AND stores the binary/PDF/text
 * files outside Postgres (R2 or local disk file storage), keeping ONLY lightweight pointer metadata
 * in Supabase Postgres (`agent_desk_messages.attachments`).
 */
export async function processUploadedDeskFiles(
  files: Array<{ originalname: string; mimetype: string; size: number; buffer: Buffer }>,
  organizationId = 'workspace',
): Promise<ProcessedDeskUpload[]> {
  const results: ProcessedDeskUpload[] = [];

  for (const file of files) {
    const filename = file.originalname || 'fichier';
    const mimeType = file.mimetype || 'application/octet-stream';
    const category = classifyAttachmentCategory(filename, mimeType);
    const id = `att-${crypto.randomUUID().slice(0, 10)}`;
    const geminiParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    const kbLabel = `${Math.max(1, Math.round(file.size / 1024))} Ko`;

    // 1. Store physical file outside Postgres (R2 or disk storage)
    const stored = await storeDeskBinaryFile({
      organizationId,
      category: mapDeskCategoryToAssetCategory(category),
      filename,
      mimeType,
      buffer: file.buffer,
    });

    // Lightweight metadata-only label (never store raw document text or base64 blobs in Postgres!)
    let extractedSummary = `${category.toUpperCase()} stocké (${kbLabel})`;

    // 2. Prepare ephemeral live parts for Gemini for the current turn only
    if (category === 'image' || category === 'pdf' || category === 'audio' || category === 'video') {
      const maxInlineBytes = 12 * 1024 * 1024;
      if (file.buffer.length <= maxInlineBytes) {
        const resolvedMime =
          category === 'pdf'
            ? 'application/pdf'
            : mimeType !== 'application/octet-stream'
              ? mimeType
              : category === 'image'
                ? 'image/png'
                : category === 'audio'
                  ? 'audio/mpeg'
                  : 'video/mp4';

        geminiParts.push({
          inlineData: {
            mimeType: resolvedMime,
            data: file.buffer.toString('base64'),
          },
        });
        extractedSummary = `${category.toUpperCase()} joint (${kbLabel})`;
      } else {
        extractedSummary = `Média volumineux (${Math.round(file.size / (1024 * 1024))} Mo) : ${filename}`;
        geminiParts.push({
          text: `[Pièce jointe ${category}: ${filename}, ${file.size} octets — stocké hors base SQL]`,
        });
      }
    } else if (category === 'spreadsheet' && filename.toLowerCase().endsWith('.xlsx')) {
      try {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(file.buffer as any);
        const sheetTexts: string[] = [];
        wb.eachSheet((sheet) => {
          const rows: string[] = [];
          sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
            if (rowNumber <= 80) {
              const vals = (row.values as unknown[]).slice(1).map((v) => String(v ?? '').trim());
              if (vals.some(Boolean)) rows.push(vals.join(' | '));
            }
          });
          sheetTexts.push(`Feuille "${sheet.name}" (${sheet.rowCount} lignes):\n${rows.join('\n')}`);
        });
        const fullText = sheetTexts.join('\n\n').slice(0, 14000);
        extractedSummary = `Tableur Excel (${wb.worksheets.length} feuille(s), ${kbLabel})`;
        geminiParts.push({
          text: `[Contenu du fichier Excel "${filename}"]\n${fullText}`,
        });
      } catch {
        extractedSummary = `Tableur Excel (${kbLabel})`;
        geminiParts.push({ text: `[Tableur Excel joint : ${filename}, ${file.size} octets]` });
      }
    } else if (category === 'document' && filename.toLowerCase().endsWith('.docx')) {
      const extracted = extractZipEntriesText(
        file.buffer,
        (name) => name === 'word/document.xml' || name.startsWith('word/header') || name.startsWith('word/footer'),
      );
      extractedSummary = `Document Word (${kbLabel})`;
      geminiParts.push({
        text: `[Contenu du document Word "${filename}"]\n${extracted || '(Document vide ou protégé)'}`,
      });
    } else if (category === 'presentation' && filename.toLowerCase().endsWith('.pptx')) {
      const extracted = extractZipEntriesText(
        file.buffer,
        (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name),
      );
      extractedSummary = `Présentation PowerPoint (${kbLabel})`;
      geminiParts.push({
        text: `[Contenu de la présentation PowerPoint "${filename}"]\n${extracted || '(Diapositives sans texte extractible)'}`,
      });
    } else {
      const rawText = file.buffer.toString('utf-8').replace(/\0/g, '').slice(0, 14000);
      extractedSummary = `Fichier texte (${kbLabel})`;
      geminiParts.push({
        text: `[Contenu du fichier "${filename}" (${mimeType})]\n${rawText}`,
      });
    }

    const isMediaPreview = category === 'image' || category === 'audio' || category === 'video';
    results.push({
      attachment: {
        id,
        filename,
        mimeType,
        sizeBytes: file.size,
        category,
        previewDataUrl: isMediaPreview ? stored.fileUrl : null,
        fileUrl: stored.fileUrl,
        storageBackend: stored.storageBackend,
        r2ObjectKey: stored.r2ObjectKey,
        extractedSummary,
      },
      geminiParts,
    });
  }

  return results;
}

// ==================== PROFESSION MODE DETECTION ====================

export function resolveAgentInteractionMode(agent: AgentRecord): AgentInteractionMode {
  const haystack = `${agent.roleTitle || ''} ${agent.department || ''} ${agent.professionId || ''}`.toLowerCase();
  if (/r[ée]p[ée]titeur|tutor|soutien scolaire|professeur particulier|home-tutor/.test(haystack)) {
    return 'tutor_pedagogical';
  }
  if (/enseignant|assistant p[ée]dagogique|professeur|teacher|classe/.test(haystack)) {
    return 'teacher_assistant';
  }
  if (/cr[ée]atif|studio|vid[ée]o|tournage|cin[ée]ma|design|montage|r[ée]alisateur|graphiste|photographe|m[ée]dia/.test(haystack)) {
    return 'creative_studio';
  }
  if (/sant[ée]|m[ée]decin|clinique|param[ée]dical|jurid|avocat|notaire|droit|conformit[ée]/.test(haystack)) {
    return 'specialist_regulated';
  }
  return 'enterprise_employee';
}

// ==================== IN-MEMORY FALLBACK STORE (ONLY WHEN NO DB) ====================

interface AgentDeskMemStore {
  threads: Map<string, DeskChatThread>;
  goals: Map<string, AgentWorkGoal[]>;
}

const g = globalThis as typeof globalThis & { __agentDeskStore?: AgentDeskMemStore };

function getDeskStore(): AgentDeskMemStore {
  if (!g.__agentDeskStore) {
    g.__agentDeskStore = {
      threads: new Map(),
      goals: new Map(),
    };
  }
  return g.__agentDeskStore;
}

function goalKey(organizationId: string, agentId: string): string {
  return `${organizationId}:${agentId}`;
}

function buildDefaultGoalsForAgent(organizationId: string, agent: AgentRecord): AgentWorkGoal[] {
  const mode = resolveAgentInteractionMode(agent);
  const now = new Date().toISOString();

  if (mode === 'tutor_pedagogical') {
    return [
      {
        id: `goal-${crypto.randomUUID().slice(0, 8)}`,
        organizationId,
        agentId: agent.id,
        horizon: 'day',
        title: 'Maîtriser la leçon du jour et corriger les exercices',
        description: 'Expliquer chaque notion étape par étape et vérifier la compréhension par un mini-quiz.',
        targetMetric: '1 séance + 1 fiche mémo',
        progressPercent: 25,
        status: 'active',
        dueLabel: "Aujourd'hui",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `goal-${crypto.randomUUID().slice(0, 8)}`,
        organizationId,
        agentId: agent.id,
        horizon: 'week',
        title: 'Consolider les acquis de la semaine sans lacunes',
        description: 'Réviser les points faibles détectés et préparer le contrôle hebdomadaire.',
        targetMetric: 'Score >= 80% aux quiz',
        progressPercent: 40,
        status: 'active',
        dueLabel: 'Cette semaine',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `goal-${crypto.randomUUID().slice(0, 8)}`,
        organizationId,
        agentId: agent.id,
        horizon: 'month',
        title: 'Valider le chapitre complet du programme',
        description: 'Terminer tous les chapitres prévus du mois avec fiches de synthèse.',
        targetMetric: '100% du programme mensuel',
        progressPercent: 20,
        status: 'active',
        dueLabel: 'Ce mois-ci',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `goal-${crypto.randomUUID().slice(0, 8)}`,
        organizationId,
        agentId: agent.id,
        horizon: 'year',
        title: 'Réussite aux examens et progression annuelle',
        description: 'Maintenir une progression régulière tout au long de l’année scolaire.',
        targetMetric: 'Mention / Objectif annuel',
        progressPercent: 15,
        status: 'active',
        dueLabel: 'Année scolaire',
        createdAt: now,
        updatedAt: now,
      },
    ];
  }

  return [
    {
      id: `goal-${crypto.randomUUID().slice(0, 8)}`,
      organizationId,
      agentId: agent.id,
      horizon: 'day',
      title: `Traiter les tâches prioritaires — ${agent.roleTitle}`,
      description: 'Exécuter les missions assignées pendant les heures de travail et rendre compte de chaque action.',
      targetMetric: '100% des tâches du jour vérifiées',
      progressPercent: 20,
      status: 'active',
      dueLabel: "Aujourd'hui",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `goal-${crypto.randomUUID().slice(0, 8)}`,
      organizationId,
      agentId: agent.id,
      horizon: 'week',
      title: `Livrables hebdomadaires du pôle ${agent.department || 'Opérations'}`,
      description: 'Produire, justifier et faire valider les livrables de la semaine.',
      targetMetric: 'Bilan hebdomadaire validé',
      progressPercent: 35,
      status: 'active',
      dueLabel: 'Cette semaine',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `goal-${crypto.randomUUID().slice(0, 8)}`,
      organizationId,
      agentId: agent.id,
      horizon: 'month',
      title: `Atteindre les KPIs mensuels (${agent.roleTitle})`,
      description: 'Maintenir la qualité, la créativité et la conformité sur tous les dossiers du mois.',
      targetMetric: 'Rapport mensuel complet',
      progressPercent: 15,
      status: 'active',
      dueLabel: 'Ce mois-ci',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `goal-${crypto.randomUUID().slice(0, 8)}`,
      organizationId,
      agentId: agent.id,
      horizon: 'year',
      title: 'Impact stratégique annuel sur l’entreprise',
      description: 'Optimiser durablement les résultats et processus du département.',
      targetMetric: 'Objectif annuel',
      progressPercent: 10,
      status: 'active',
      dueLabel: 'Année en cours',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function mapGoalRow(r: any): AgentWorkGoal {
  return {
    id: r.id,
    organizationId: r.organization_id,
    agentId: r.agent_id,
    horizon: r.horizon,
    title: r.title,
    description: r.description || '',
    targetMetric: r.target_metric || undefined,
    progressPercent: Number(r.progress_percent || 0),
    status: r.status || 'active',
    dueLabel: r.due_label || '',
    lastAgentNote: r.last_agent_note || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function sanitizeGoalStatusForDb(status: AgentWorkGoal['status']): 'active' | 'achieved' | 'paused' {
  if (status === 'achieved' || status === 'paused') return status;
  return 'active';
}

function sanitizeAttachmentForDb(att: DeskChatAttachment): DeskChatAttachment {
  const safePreview =
    att.previewDataUrl && !att.previewDataUrl.startsWith('data:')
      ? att.previewDataUrl
      : att.fileUrl && (att.category === 'image' || att.category === 'audio' || att.category === 'video')
        ? att.fileUrl
        : null;
  return {
    id: att.id,
    filename: att.filename,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    category: att.category,
    previewDataUrl: safePreview,
    fileUrl: att.fileUrl || null,
    storageBackend: att.storageBackend || null,
    r2ObjectKey: att.r2ObjectKey || null,
    extractedSummary: att.extractedSummary ? String(att.extractedSummary).slice(0, 180) : null,
  };
}

function mapMessageRow(r: any): DeskChatMessage {
  return {
    id: r.id,
    threadId: r.thread_id,
    senderType: r.sender_type,
    senderAgentId: r.sender_agent_id || null,
    senderName: r.sender_name,
    senderRole: r.sender_role || null,
    senderAvatarUrl: r.sender_avatar_url || null,
    content: r.content || '',
    attachments: Array.isArray(r.attachments) ? r.attachments : [],
    taskIds: Array.isArray(r.task_ids) ? r.task_ids : [],
    modelUsed: r.model_used || null,
    createdAt: r.created_at,
  };
}

function mapTaskRow(r: any): DeskTaskStep {
  return {
    id: r.id,
    threadId: r.thread_id,
    messageId: r.message_id,
    agentId: r.agent_id,
    agentName: r.agent_name,
    agentRole: r.agent_role || '',
    order: Number(r.task_order || 1),
    title: r.title,
    description: r.description || '',
    status: r.status || 'completed',
    justification: r.justification || '',
    deliverable: r.deliverable || '',
    requiresApproval: Boolean(r.requires_approval),
    approvalQuestion: r.approval_question || null,
    horizon: r.horizon || null,
    verifiedByBoss: Boolean(r.verified_by_boss),
    verifiedAt: r.verified_at || null,
    bossFeedback: r.boss_feedback || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ==================== GOALS CRUD (SUPABASE POSTGRES FIRST) ====================

export async function getOrSeedGoalsForAgent(
  organizationId: string,
  agent: AgentRecord,
): Promise<AgentWorkGoal[]> {
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data, error } = await admin
      .from('agent_desk_goals')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('agent_id', agent.id)
      .order('created_at', { ascending: false });

    if (!error) {
      if (data && data.length > 0) {
        return data.map(mapGoalRow);
      }
      const seeded = buildDefaultGoalsForAgent(organizationId, agent);
      const { error: insErr } = await admin.from('agent_desk_goals').insert(
        seeded.map((gItem) => ({
          id: gItem.id,
          organization_id: gItem.organizationId,
          agent_id: gItem.agentId,
          horizon: gItem.horizon,
          title: gItem.title,
          description: gItem.description,
          target_metric: gItem.targetMetric || null,
          progress_percent: gItem.progressPercent,
          status: sanitizeGoalStatusForDb(gItem.status),
          due_label: gItem.dueLabel || '',
          last_agent_note: gItem.lastAgentNote || null,
          created_at: gItem.createdAt,
          updated_at: gItem.updatedAt,
        })),
      );
      if (insErr && !isMissingSchemaTableError(insErr)) {
        throw new Error(insErr.message);
      }
      if (!insErr) return seeded;
    } else if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  const store = getDeskStore();
  const key = goalKey(organizationId, agent.id);
  const existing = store.goals.get(key);
  if (existing) return existing;
  const seeded = buildDefaultGoalsForAgent(organizationId, agent);
  store.goals.set(key, seeded);
  return seeded;
}

export async function listAllOrganizationGoals(
  organizationId: string,
  agents: AgentRecord[],
): Promise<AgentWorkGoal[]> {
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data, error } = await admin
      .from('agent_desk_goals')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (!error) {
      const existing = (data || []).map(mapGoalRow);
      const agentsWithGoals = new Set(existing.map((gItem) => gItem.agentId));
      const missingAgents = agents.filter((a) => !agentsWithGoals.has(a.id));
      if (missingAgents.length === 0) {
        return existing;
      }
      const toInsert: AgentWorkGoal[] = [];
      for (const ag of missingAgents) {
        toInsert.push(...buildDefaultGoalsForAgent(organizationId, ag));
      }
      if (toInsert.length > 0) {
        await admin.from('agent_desk_goals').insert(
          toInsert.map((gItem) => ({
            id: gItem.id,
            organization_id: gItem.organizationId,
            agent_id: gItem.agentId,
            horizon: gItem.horizon,
            title: gItem.title,
            description: gItem.description,
            target_metric: gItem.targetMetric || null,
            progress_percent: gItem.progressPercent,
            status: sanitizeGoalStatusForDb(gItem.status),
            due_label: gItem.dueLabel || '',
            last_agent_note: gItem.lastAgentNote || null,
            created_at: gItem.createdAt,
            updated_at: gItem.updatedAt,
          })),
        );
      }
      return [...toInsert, ...existing];
    } else if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  const all: AgentWorkGoal[] = [];
  for (const agent of agents) {
    all.push(...(await getOrSeedGoalsForAgent(organizationId, agent)));
  }
  return all;
}

export async function addGoalForAgent(input: {
  organizationId: string;
  agent: AgentRecord;
  horizon: WorkHorizon;
  title: string;
  description: string;
  targetMetric?: string;
  dueLabel?: string;
}): Promise<AgentWorkGoal> {
  const now = new Date().toISOString();
  const created: AgentWorkGoal = {
    id: `goal-${crypto.randomUUID().slice(0, 8)}`,
    organizationId: input.organizationId,
    agentId: input.agent.id,
    horizon: input.horizon,
    title: input.title.trim(),
    description: input.description.trim(),
    targetMetric: input.targetMetric?.trim() || undefined,
    progressPercent: 0,
    status: 'active',
    dueLabel:
      input.dueLabel?.trim() ||
      (input.horizon === 'day'
        ? "Aujourd'hui"
        : input.horizon === 'week'
          ? 'Cette semaine'
          : input.horizon === 'month'
            ? 'Ce mois-ci'
            : 'Cette année'),
    createdAt: now,
    updatedAt: now,
  };

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data, error } = await admin
      .from('agent_desk_goals')
      .insert({
        id: created.id,
        organization_id: created.organizationId,
        agent_id: created.agentId,
        horizon: created.horizon,
        title: created.title,
        description: created.description,
        target_metric: created.targetMetric || null,
        progress_percent: created.progressPercent,
        status: 'active',
        due_label: created.dueLabel || '',
        created_at: created.createdAt,
        updated_at: created.updatedAt,
      })
      .select('*')
      .single();

    if (!error && data) {
      return mapGoalRow(data);
    }
    if (error && !isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  const store = getDeskStore();
  const list = await getOrSeedGoalsForAgent(input.organizationId, input.agent);
  store.goals.set(goalKey(input.organizationId, input.agent.id), [created, ...list]);
  return created;
}

export async function updateGoalForAgent(
  organizationId: string,
  agentId: string,
  goalId: string,
  patch: Partial<
    Pick<
      AgentWorkGoal,
      'title' | 'description' | 'progressPercent' | 'status' | 'targetMetric' | 'lastAgentNote'
    >
  >,
): Promise<AgentWorkGoal | null> {
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data: existing, error: fetchErr } = await admin
      .from('agent_desk_goals')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', goalId)
      .maybeSingle();

    if (!fetchErr && existing) {
      const progress =
        typeof patch.progressPercent === 'number'
          ? Math.min(100, Math.max(0, Math.round(patch.progressPercent)))
          : Number(existing.progress_percent || 0);
      const nextStatus = sanitizeGoalStatusForDb(
        patch.status || (progress >= 100 ? 'achieved' : existing.status),
      );
      const updates: Record<string, unknown> = {
        progress_percent: progress,
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };
      if (patch.title !== undefined) updates.title = patch.title;
      if (patch.description !== undefined) updates.description = patch.description;
      if (patch.targetMetric !== undefined) updates.target_metric = patch.targetMetric || null;
      if (patch.lastAgentNote !== undefined) updates.last_agent_note = patch.lastAgentNote || null;

      const { data: updatedRow, error: updErr } = await admin
        .from('agent_desk_goals')
        .update(updates)
        .eq('organization_id', organizationId)
        .eq('id', goalId)
        .select('*')
        .single();

      if (updErr) throw new Error(updErr.message);
      return mapGoalRow(updatedRow);
    }
    if (!fetchErr && !existing) {
      return null;
    }
    if (fetchErr && !isMissingSchemaTableError(fetchErr)) {
      throw new Error(fetchErr.message);
    }
  }

  const store = getDeskStore();
  const key = goalKey(organizationId, agentId);
  const list = store.goals.get(key) || [];
  let updated: AgentWorkGoal | null = null;
  const next = list.map((gItem) => {
    if (gItem.id !== goalId) return gItem;
    const progress =
      typeof patch.progressPercent === 'number'
        ? Math.min(100, Math.max(0, Math.round(patch.progressPercent)))
        : gItem.progressPercent;
    const status = patch.status || (progress >= 100 ? 'achieved' : gItem.status);
    updated = {
      ...gItem,
      ...patch,
      progressPercent: progress,
      status,
      updatedAt: new Date().toISOString(),
    };
    return updated;
  });
  store.goals.set(key, next);
  return updated;
}

export async function deleteGoalForAgent(
  organizationId: string,
  agentId: string,
  goalId: string,
): Promise<boolean> {
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { error } = await admin
      .from('agent_desk_goals')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', goalId);
    if (!error) return true;
    if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  const store = getDeskStore();
  const key = goalKey(organizationId, agentId);
  const list = store.goals.get(key) || [];
  const filtered = list.filter((gItem) => gItem.id !== goalId);
  store.goals.set(key, filtered);
  return filtered.length !== list.length;
}

// ==================== THREADS (DIRECT 1-ON-1 + GROUP MEETINGS) ====================

function buildDirectWelcomeMessage(agent: AgentRecord, mode: AgentInteractionMode): string {
  if (mode === 'tutor_pedagogical') {
    return `Bonjour ! Je suis ${agent.name}, votre ${agent.roleTitle}. Envoyez-moi une photo de votre cahier, un PDF de cours ou posez-moi votre question : je vous expliquerai étape par étape jusqu’à ce que tout soit parfaitement compris.`;
  }
  if (mode === 'teacher_assistant') {
    return `Bonjour ! Je suis ${agent.name} (${agent.roleTitle}). Partagez vos supports de cours, copies ou consignes (Word, PDF, Excel, images) : je prépare vos séances, barèmes et comptes rendus prêts à valider.`;
  }
  if (mode === 'creative_studio') {
    return `Bonjour ! ${agent.name} à votre disposition (${agent.roleTitle}). Décrivez votre brief créatif ou joignez vos références (images, vidéos, audio, PDF, scripts) : je structure les étapes et vous soumets chaque livrable pour validation.`;
  }
  return `Bonjour ! Je suis ${agent.name}, votre ${agent.roleTitle}. Donnez-moi vos directives, vos pièces jointes (PDF, Word, Excel, PowerPoint, images, audio, vidéo) ou vos objectifs du jour : j’exécute chaque tâche avec méthode, je justifie mes actions et je vous rends compte étape par étape.`;
}

async function persistThreadMessage(organizationId: string, msg: DeskChatMessage): Promise<void> {
  if (!canUseSupabaseDesk(organizationId)) return;
  const admin = getSupabaseAdmin()!;
  const safeAttachments = (msg.attachments || []).map(sanitizeAttachmentForDb);
  const { error } = await admin.from('agent_desk_messages').insert({
    id: msg.id,
    organization_id: organizationId,
    thread_id: msg.threadId,
    sender_type: msg.senderType,
    sender_agent_id: msg.senderAgentId || null,
    sender_name: msg.senderName,
    sender_role: msg.senderRole || '',
    sender_avatar_url: msg.senderAvatarUrl || null,
    content: msg.content || '',
    attachments: safeAttachments,
    task_ids: msg.taskIds || [],
    model_used: msg.modelUsed || null,
    created_at: msg.createdAt,
  });
  if (error && !isMissingSchemaTableError(error)) {
    throw new Error(error.message);
  }
}

async function hydrateThreadsFromSupabase(organizationId: string): Promise<DeskChatThread[] | null> {
  if (!canUseSupabaseDesk(organizationId)) return null;
  const admin = getSupabaseAdmin()!;

  const [threadsRes, msgsRes, tasksRes] = await Promise.all([
    admin
      .from('agent_desk_threads')
      .select('*')
      .eq('organization_id', organizationId)
      .order('updated_at', { ascending: false }),
    admin
      .from('agent_desk_messages')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true }),
    admin
      .from('agent_desk_tasks')
      .select('*')
      .eq('organization_id', organizationId)
      .order('task_order', { ascending: true }),
  ]);

  if (threadsRes.error) {
    if (isMissingSchemaTableError(threadsRes.error)) return null;
    throw new Error(threadsRes.error.message);
  }
  if (msgsRes.error && !isMissingSchemaTableError(msgsRes.error)) {
    throw new Error(msgsRes.error.message);
  }
  if (tasksRes.error && !isMissingSchemaTableError(tasksRes.error)) {
    throw new Error(tasksRes.error.message);
  }

  const msgsByThread = new Map<string, DeskChatMessage[]>();
  for (const row of msgsRes.data || []) {
    const mapped = mapMessageRow(row);
    const arr = msgsByThread.get(mapped.threadId) || [];
    arr.push(mapped);
    msgsByThread.set(mapped.threadId, arr);
  }

  const tasksByThread = new Map<string, DeskTaskStep[]>();
  for (const row of tasksRes.data || []) {
    const mapped = mapTaskRow(row);
    const arr = tasksByThread.get(mapped.threadId) || [];
    arr.push(mapped);
    tasksByThread.set(mapped.threadId, arr);
  }

  return (threadsRes.data || []).map((row: any) => ({
    id: row.id,
    organizationId: row.organization_id,
    type: row.thread_type,
    title: row.title,
    topic: row.topic || '',
    participantAgentIds: Array.isArray(row.participant_agent_ids) ? row.participant_agent_ids : [],
    interactionMode: row.interaction_mode || 'enterprise_employee',
    messages: msgsByThread.get(row.id) || [],
    tasks: tasksByThread.get(row.id) || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function ensureDirectThreadForAgent(
  organizationId: string,
  agent: AgentRecord,
): Promise<DeskChatThread> {
  const mode = resolveAgentInteractionMode(agent);
  const now = new Date().toISOString();
  const threadId = `desk-direct-${agent.id}`;
  const welcomeMsg: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId,
    senderType: 'agent',
    senderAgentId: agent.id,
    senderName: agent.name,
    senderRole: agent.roleTitle,
    senderAvatarUrl: agent.avatarConfig?.imageUrl || null,
    content: buildDirectWelcomeMessage(agent, mode),
    attachments: [],
    taskIds: [],
    modelUsed: null,
    createdAt: now,
  };

  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data: existingRow, error } = await admin
      .from('agent_desk_threads')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', threadId)
      .maybeSingle();

    if (!error && existingRow) {
      const [msgsRes, tasksRes] = await Promise.all([
        admin
          .from('agent_desk_messages')
          .select('*')
          .eq('thread_id', threadId)
          .order('created_at', { ascending: true }),
        admin
          .from('agent_desk_tasks')
          .select('*')
          .eq('thread_id', threadId)
          .order('task_order', { ascending: true }),
      ]);
      await getOrSeedGoalsForAgent(organizationId, agent);
      return {
        id: existingRow.id,
        organizationId: existingRow.organization_id,
        type: existingRow.thread_type,
        title: existingRow.title,
        topic: existingRow.topic || '',
        participantAgentIds: Array.isArray(existingRow.participant_agent_ids)
          ? existingRow.participant_agent_ids
          : [agent.id],
        interactionMode: existingRow.interaction_mode || mode,
        messages: (msgsRes.data || []).map(mapMessageRow),
        tasks: (tasksRes.data || []).map(mapTaskRow),
        createdAt: existingRow.created_at,
        updatedAt: existingRow.updated_at,
      };
    }

    if (!error) {
      const { error: insErr } = await admin.from('agent_desk_threads').insert({
        id: threadId,
        organization_id: organizationId,
        thread_type: 'direct',
        title: agent.name,
        topic: agent.roleTitle,
        participant_agent_ids: [agent.id],
        interaction_mode: mode,
        created_at: now,
        updated_at: now,
      });
      if (!insErr) {
        await persistThreadMessage(organizationId, welcomeMsg);
        await getOrSeedGoalsForAgent(organizationId, agent);
        return {
          id: threadId,
          organizationId,
          type: 'direct',
          title: agent.name,
          topic: agent.roleTitle,
          participantAgentIds: [agent.id],
          interactionMode: mode,
          messages: [welcomeMsg],
          tasks: [],
          createdAt: now,
          updatedAt: now,
        };
      }
      if (!isMissingSchemaTableError(insErr)) {
        throw new Error(insErr.message);
      }
    } else if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  const store = getDeskStore();
  for (const thread of store.threads.values()) {
    if (
      thread.organizationId === organizationId &&
      thread.type === 'direct' &&
      thread.participantAgentIds.length === 1 &&
      thread.participantAgentIds[0] === agent.id
    ) {
      return thread;
    }
  }

  const thread: DeskChatThread = {
    id: threadId,
    organizationId,
    type: 'direct',
    title: agent.name,
    topic: agent.roleTitle,
    participantAgentIds: [agent.id],
    interactionMode: mode,
    messages: [welcomeMsg],
    tasks: [],
    createdAt: now,
    updatedAt: now,
  };

  store.threads.set(threadId, thread);
  await getOrSeedGoalsForAgent(organizationId, agent);
  return thread;
}

export async function listThreadsForOrganization(
  organizationId: string,
  agents: AgentRecord[],
): Promise<DeskChatThread[]> {
  const dbThreads = await hydrateThreadsFromSupabase(organizationId);
  if (dbThreads !== null) {
    const existingIds = new Set(dbThreads.map((t) => t.id));
    const created: DeskChatThread[] = [];
    for (const agent of agents) {
      const expectedId = `desk-direct-${agent.id}`;
      if (!existingIds.has(expectedId)) {
        created.push(await ensureDirectThreadForAgent(organizationId, agent));
      }
    }
    const merged = [...created, ...dbThreads];
    merged.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return merged;
  }

  const store = getDeskStore();
  for (const agent of agents) {
    await ensureDirectThreadForAgent(organizationId, agent);
  }
  const threads = Array.from(store.threads.values()).filter(
    (t) => t.organizationId === organizationId,
  );
  threads.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return threads;
}

export async function createMeetingThread(input: {
  organizationId: string;
  title: string;
  topic?: string;
  participantAgentIds: string[];
  agents: AgentRecord[];
}): Promise<DeskChatThread> {
  const validParticipants = input.agents.filter((a) => input.participantAgentIds.includes(a.id));
  if (validParticipants.length === 0) {
    throw new Error('Sélectionnez au moins un employé IA pour démarrer une réunion.');
  }

  const now = new Date().toISOString();
  const threadId = `desk-meeting-${crypto.randomUUID().slice(0, 8)}`;
  const participantNames = validParticipants.map((a) => `${a.name} (${a.roleTitle})`).join(', ');
  const introMsg: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId,
    senderType: 'system',
    senderAgentId: null,
    senderName: 'Salle de Réunion',
    senderRole: 'Coordination',
    senderAvatarUrl: null,
    content: `Réunion ouverte avec ${validParticipants.length} participant(s) : ${participantNames}. Exposez votre ordre du jour ou joignez vos fichiers pour lancer le travail d’équipe.`,
    attachments: [],
    taskIds: [],
    modelUsed: null,
    createdAt: now,
  };

  const thread: DeskChatThread = {
    id: threadId,
    organizationId: input.organizationId,
    type: 'meeting',
    title: input.title.trim(),
    topic: input.topic?.trim() || 'Réunion de coordination et répartition des tâches',
    participantAgentIds: validParticipants.map((a) => a.id),
    interactionMode: 'enterprise_employee',
    messages: [introMsg],
    tasks: [],
    createdAt: now,
    updatedAt: now,
  };

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { error } = await admin.from('agent_desk_threads').insert({
      id: thread.id,
      organization_id: thread.organizationId,
      thread_type: 'meeting',
      title: thread.title,
      topic: thread.topic || '',
      participant_agent_ids: thread.participantAgentIds,
      interaction_mode: thread.interactionMode,
      created_at: thread.createdAt,
      updated_at: thread.updatedAt,
    });
    if (!error) {
      await persistThreadMessage(input.organizationId, introMsg);
      return thread;
    }
    if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  getDeskStore().threads.set(threadId, thread);
  return thread;
}

export async function updateMeetingThread(input: {
  organizationId: string;
  threadId: string;
  title?: string;
  topic?: string;
  participantAgentIds?: string[];
  agents: AgentRecord[];
}): Promise<DeskChatThread> {
  const existing = await getThreadById(input.organizationId, input.threadId);
  if (!existing) {
    throw new Error('Conversation introuvable.');
  }

  let nextTitle = existing.title;
  let nextTopic = existing.topic || '';
  let nextParticipants = existing.participantAgentIds;

  if (input.title?.trim()) nextTitle = input.title.trim();
  if (input.topic !== undefined) nextTopic = input.topic.trim();
  if (Array.isArray(input.participantAgentIds) && existing.type === 'meeting') {
    const valid = input.agents.filter((a) => input.participantAgentIds!.includes(a.id));
    if (valid.length === 0) {
      throw new Error('Une réunion doit contenir au moins un employé.');
    }
    nextParticipants = valid.map((a) => a.id);
  }
  const updatedAt = new Date().toISOString();

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { error } = await admin
      .from('agent_desk_threads')
      .update({
        title: nextTitle,
        topic: nextTopic,
        participant_agent_ids: nextParticipants,
        updated_at: updatedAt,
      })
      .eq('organization_id', input.organizationId)
      .eq('id', input.threadId);

    if (!error) {
      return {
        ...existing,
        title: nextTitle,
        topic: nextTopic,
        participantAgentIds: nextParticipants,
        updatedAt,
      };
    }
    if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  existing.title = nextTitle;
  existing.topic = nextTopic;
  existing.participantAgentIds = nextParticipants;
  existing.updatedAt = updatedAt;
  return existing;
}

export async function getThreadById(
  organizationId: string,
  threadId: string,
): Promise<DeskChatThread | null> {
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data: row, error } = await admin
      .from('agent_desk_threads')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', threadId)
      .maybeSingle();

    if (!error) {
      if (!row) return null;
      const [msgsRes, tasksRes] = await Promise.all([
        admin
          .from('agent_desk_messages')
          .select('*')
          .eq('thread_id', threadId)
          .order('created_at', { ascending: true }),
        admin
          .from('agent_desk_tasks')
          .select('*')
          .eq('thread_id', threadId)
          .order('task_order', { ascending: true }),
      ]);
      return {
        id: row.id,
        organizationId: row.organization_id,
        type: row.thread_type,
        title: row.title,
        topic: row.topic || '',
        participantAgentIds: Array.isArray(row.participant_agent_ids)
          ? row.participant_agent_ids
          : [],
        interactionMode: row.interaction_mode || 'enterprise_employee',
        messages: (msgsRes.data || []).map(mapMessageRow),
        tasks: (tasksRes.data || []).map(mapTaskRow),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    }
    if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  const thread = getDeskStore().threads.get(threadId);
  if (!thread || thread.organizationId !== organizationId) return null;
  return thread;
}

// ==================== MULTIMODAL GEMINI CONVERSATION ENGINE ====================

function buildModeDirectives(mode: AgentInteractionMode): string {
  switch (mode) {
    case 'tutor_pedagogical':
      return [
        'POSTURE PÉDAGOGIQUE RÉPÉTITEUR ↔ ÉLÈVE :',
        '- Tu parles comme un vrai répétiteur humain bienveillant, patient et structuré à son élève.',
        '- Tu expliques pas à pas avec des exemples simples, des schémas textuels et des questions de vérification.',
        '- Si l’élève envoie une photo de cahier ou un PDF d’exercice, tu analyses son raisonnement, tu signales les erreurs avec pédagogie et tu le guides vers la solution.',
        '- Chaque carte de tâche représente une étape d’apprentissage (Compréhension, Exercice guidé, Fiche mémo, Mini-Quiz).',
      ].join('\n');
    case 'teacher_assistant':
      return [
        'POSTURE ENSEIGNANT ↔ ASSISTANT DE CLASSE :',
        '- Tu aides l’enseignant à préparer des cours, barèmes, exercices et synthèses de copies.',
        '- L’enseignant humain reste toujours décisionnaire final sur les notes et évaluations (marque requiresApproval=true pour validation finale).',
      ].join('\n');
    case 'creative_studio':
      return [
        'POSTURE DIRECTION ARTISTIQUE ↔ ÉQUIPE STUDIO CRÉATIF :',
        '- Tu réponds comme un directeur créatif / producteur engagé, inventif et rigoureux.',
        '- Tu proposes des scripts, concepts visuels, storyboards, variantes ou découpages techniques avec justification artistique et livrable immédiat.',
      ].join('\n');
    case 'specialist_regulated':
      return [
        'POSTURE PRATICIEN ↔ ASSISTANT RÉGLEMENTÉ (SANTÉ / DROIT) :',
        '- Tu structures les documents, analyses et synthèses factuelles avec précision.',
        '- Tu ne poses jamais de diagnostic médical ni de conseil juridique contraignant : toute pièce sensible demande validation humaine explicite.',
      ].join('\n');
    case 'enterprise_employee':
    default:
      return [
        'POSTURE PROFESSIONNELLE PATRON ↔ EMPLOYÉ D’ENTREPRISE :',
        '- L’utilisateur est ton PATRON. Tu te comportes comme un vrai employé exemplaire, intelligent, créatif et rigoureux.',
        '- Tu exécutes À LA LETTRE toutes les tâches demandées dans le message du patron, même si elles dépassent la liste courte de ta fiche de poste, tout en restant fidèle à la logique et aux compétences de ton métier.',
        '- Tu justifies clairement CHAQUE action accomplie et tu fournis un livrable concret vérifiable par le patron.',
        '- Dès qu’une décision sensible, un budget, un envoi externe ou une ambiguïté importante survient, tu crées une carte avec requiresApproval=true et une approvalQuestion précise adressée au patron.',
      ].join('\n');
  }
}

export async function runAgentDeskMessageTurn(input: {
  organizationId: string;
  thread: DeskChatThread;
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  userMessage: string;
  uploads: ProcessedDeskUpload[];
  horizonHint?: WorkHorizon;
  language?: SupportedLanguage;
}): Promise<{
  userMsg: DeskChatMessage;
  agentMessages: DeskChatMessage[];
  createdTasks: DeskTaskStep[];
  updatedThread: DeskChatThread;
}> {
  const { organizationId, thread, agents, schedules, uploads } = input;
  const participants = agents.filter((a) => thread.participantAgentIds.includes(a.id));
  if (participants.length === 0) {
    throw new Error('Aucun employé actif dans cette conversation.');
  }

  const now = new Date().toISOString();
  const userMsgId = `msg-${crypto.randomUUID().slice(0, 8)}`;
  const userMsg: DeskChatMessage = {
    id: userMsgId,
    threadId: thread.id,
    senderType: 'user',
    senderAgentId: null,
    senderName: thread.interactionMode === 'tutor_pedagogical' ? 'Élève / Parent' : 'Direction (Patron)',
    senderRole: thread.interactionMode === 'tutor_pedagogical' ? 'Apprenant' : 'Patron',
    senderAvatarUrl: null,
    content: input.userMessage.trim(),
    attachments: uploads.map((u) => sanitizeAttachmentForDb(u.attachment)),
    taskIds: [],
    modelUsed: null,
    createdAt: now,
  };
  thread.messages.push(userMsg);
  await persistThreadMessage(organizationId, userMsg);

  const historyText = thread.messages
    .slice(-10)
    .map((m) => `[${m.senderName}${m.senderRole ? ` (${m.senderRole})` : ''}]: ${m.content}`)
    .join('\n');

  const recentTasksSummary = thread.tasks
    .slice(-8)
    .map(
      (t) =>
        `#${t.order} [${t.status}] ${t.title} (par ${t.agentName}) — Livrable: ${t.deliverable.slice(0, 140)}`,
    )
    .join('\n');

  const participantContexts: string[] = [];
  for (const ag of participants) {
    const sched = schedules.find((s) => s.agentId === ag.id);
    const goals = await getOrSeedGoalsForAgent(organizationId, ag);
    const scheduleLine = sched
      ? `${sched.workDays.join(', ')} de ${sched.startTime} à ${sched.endTime} (${sched.timezone})`
      : 'Horaires standards 09:00-18:00';
    const goalsText = goals
      .slice(0, 6)
      .map((gItem) => `  • [${gItem.horizon.toUpperCase()} · ${gItem.progressPercent}% · ${gItem.status}] (id=${gItem.id}) ${gItem.title}`)
      .join('\n');

    participantContexts.push(
      [
        `=== EMPLOYÉ ID=${ag.id} ===`,
        `Nom : ${ag.name}`,
        `Poste : ${ag.roleTitle} | Département : ${ag.department}`,
        `Mission : ${ag.missionSummary}`,
        `Pays / Contexte : ${ag.roleProfile?.interventionCountry || 'International'} | Autonomie : ${ag.autonomyLevel}/5 | Plafond risque : ${ag.riskCeiling}`,
        `Heures de travail : ${scheduleLine}`,
        ag.roleProfile?.userInstructions ? `Consignes permanentes : ${ag.roleProfile.userInstructions}` : '',
        ag.agentOsMemory?.facts?.length ? `Mémoire métier : ${ag.agentOsMemory.facts.slice(0, 6).join(' ; ')}` : '',
        `Objectifs (Jour/Semaine/Mois/Année) :\n${goalsText}`,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  const participantsContext = participantContexts.join('\n\n');

  const attachmentParts = uploads.flatMap((u) => u.geminiParts);
  const ai = getAiClient();
  const model = 'gemini-4-hydrogen';

  const systemInstruction = [
    buildModeDirectives(thread.interactionMode),
    thread.type === 'meeting'
      ? `MODE RÉUNION DE GROUPE ("${thread.title}" — Sujet : ${thread.topic || 'Coordination'}).\nChaque employé participant pertinent répond tour à tour dans 'agentTurns' (1 à ${participants.length} interventions), en réagissant au patron ET aux collègues, et en se répartissant les tâches concrètes.`
      : `MODE CONVERSATION INDIVIDUELLE (1-à-1) avec ${participants[0].name}. Génère exactement 1 intervention dans 'agentTurns' avec agentId="${participants[0].id}".`,
    `Langue de réponse obligatoire : ${input.language || 'fr'}.`,
    'RÈGLE STRICTE SUR LES TÂCHES ET COMPTES RENDUS :',
    '- Pour chaque demande nécessitant un travail structuré, crée 1 à 4 tâches ordonnées (`tasks`) avec un titre clair, un statut réel (`completed` si déjà rédigé/analysé ici et prêt à vérifier par le patron, `in_progress` si étape intermédiaire en cours, `awaiting_approval` si tu poses une question ou demandes une autorisation au patron), une `justification` précise (pourquoi et comment tu as agi), et un `deliverable` concret et complet (le résultat vérifiable).',
    '- Si le patron répond simplement « merci » ou pose une question rapide, tu peux renvoyer 0 tâche ou mettre à jour uniquement ce qui est pertinent.',
    '- Si tu as avancé sur un objectif Jour/Semaine/Mois/Année listé, indique sa mise à jour dans `goalUpdates` avec son `goalId`, le nouveau `progressPercent` (0-100) et une `note`.',
  ].join('\n\n');

  const promptBody = [
    `CONTEXTE DES PARTICIPANTS :\n${participantsContext}`,
    recentTasksSummary ? `TÂCHES RÉCENTES DU TABLEAU DE SUIVI :\n${recentTasksSummary}` : '',
    `HISTORIQUE RÉCENT DU CHAT :\n${historyText}`,
    input.horizonHint ? `Horizon ciblé pour cette instruction : ${input.horizonHint.toUpperCase()}` : '',
    `NOUVEAU MESSAGE DU ${thread.interactionMode === 'tutor_pedagogical' ? 'ÉLÈVE' : 'PATRON'} :\n${input.userMessage.trim() || '(Pièces jointes envoyées pour analyse)'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [{ text: promptBody }, ...attachmentParts],
    },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          agentTurns: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                agentId: { type: Type.STRING },
                reply: { type: Type.STRING },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      status: { type: Type.STRING },
                      justification: { type: Type.STRING },
                      deliverable: { type: Type.STRING },
                      requiresApproval: { type: Type.BOOLEAN },
                      approvalQuestion: { type: Type.STRING },
                      horizon: { type: Type.STRING },
                    },
                    required: ['title', 'description', 'status', 'justification', 'deliverable', 'requiresApproval'],
                  },
                },
              },
              required: ['agentId', 'reply', 'tasks'],
            },
          },
          goalUpdates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                agentId: { type: Type.STRING },
                goalId: { type: Type.STRING },
                progressPercent: { type: Type.INTEGER },
                note: { type: Type.STRING },
              },
              required: ['agentId', 'goalId', 'progressPercent'],
            },
          },
        },
        required: ['agentTurns'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    agentTurns?: {
      agentId: string;
      reply: string;
      tasks?: {
        title: string;
        description: string;
        status: string;
        justification: string;
        deliverable: string;
        requiresApproval: boolean;
        approvalQuestion?: string;
        horizon?: string;
      }[];
    }[];
    goalUpdates?: {
      agentId: string;
      goalId: string;
      progressPercent: number;
      note?: string;
    }[];
  };

  const agentMessages: DeskChatMessage[] = [];
  const createdTasks: DeskTaskStep[] = [];
  let nextOrder = thread.tasks.length + 1;

  const turns = Array.isArray(parsed.agentTurns) && parsed.agentTurns.length > 0
    ? parsed.agentTurns
    : [{ agentId: participants[0].id, reply: 'Bien reçu, je prends en charge votre demande.', tasks: [] }];

  for (const turn of turns) {
    const matchedAgent =
      participants.find((p) => p.id === turn.agentId) ||
      participants.find((p) => p.name.toLowerCase() === String(turn.agentId || '').toLowerCase()) ||
      participants[0];

    const msgId = `msg-${crypto.randomUUID().slice(0, 8)}`;
    const turnTaskIds: string[] = [];
    const turnNow = new Date().toISOString();

    for (const rawTask of turn.tasks || []) {
      const normalizedStatus: DeskTaskStatus =
        rawTask.requiresApproval || rawTask.status === 'awaiting_approval'
          ? 'awaiting_approval'
          : rawTask.status === 'in_progress'
            ? 'in_progress'
            : rawTask.status === 'planned'
              ? 'planned'
              : 'completed';

      const validHorizon: WorkHorizon | null =
        rawTask.horizon === 'day' ||
        rawTask.horizon === 'week' ||
        rawTask.horizon === 'month' ||
        rawTask.horizon === 'year'
          ? rawTask.horizon
          : input.horizonHint || null;

      const taskObj: DeskTaskStep = {
        id: `task-${crypto.randomUUID().slice(0, 8)}`,
        threadId: thread.id,
        messageId: msgId,
        agentId: matchedAgent.id,
        agentName: matchedAgent.name,
        agentRole: matchedAgent.roleTitle,
        order: nextOrder++,
        title: rawTask.title || 'Action exécutée',
        description: rawTask.description || '',
        status: normalizedStatus,
        justification: rawTask.justification || 'Exécuté selon les directives du poste.',
        deliverable: rawTask.deliverable || '',
        requiresApproval: normalizedStatus === 'awaiting_approval' || Boolean(rawTask.requiresApproval),
        approvalQuestion: rawTask.approvalQuestion || null,
        horizon: validHorizon,
        verifiedByBoss: false,
        verifiedAt: null,
        bossFeedback: null,
        createdAt: turnNow,
        updatedAt: turnNow,
      };
      thread.tasks.push(taskObj);
      createdTasks.push(taskObj);
      turnTaskIds.push(taskObj.id);
    }

    const agentMsg: DeskChatMessage = {
      id: msgId,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: matchedAgent.id,
      senderName: matchedAgent.name,
      senderRole: matchedAgent.roleTitle,
      senderAvatarUrl: matchedAgent.avatarConfig?.imageUrl || null,
      content: (turn.reply || '').trim() || 'Compte rendu mis à jour dans le tableau de suivi.',
      attachments: [],
      taskIds: turnTaskIds,
      modelUsed: model,
      createdAt: turnNow,
    };
    thread.messages.push(agentMsg);
    agentMessages.push(agentMsg);
  }

  // Persist generated tasks + agent replies + thread timestamp to Supabase
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    if (createdTasks.length > 0) {
      const { error: taskErr } = await admin.from('agent_desk_tasks').insert(
        createdTasks.map((t) => ({
          id: t.id,
          organization_id: organizationId,
          thread_id: t.threadId,
          message_id: t.messageId,
          agent_id: t.agentId,
          agent_name: t.agentName,
          agent_role: t.agentRole || '',
          task_order: t.order,
          title: t.title,
          description: t.description,
          status: t.status,
          justification: t.justification,
          deliverable: t.deliverable,
          requires_approval: t.requiresApproval,
          approval_question: t.approvalQuestion || null,
          horizon: t.horizon || null,
          verified_by_boss: t.verifiedByBoss,
          verified_at: t.verifiedAt || null,
          boss_feedback: t.bossFeedback || null,
          created_at: t.createdAt,
          updated_at: t.updatedAt,
        })),
      );
      if (taskErr && !isMissingSchemaTableError(taskErr)) {
        throw new Error(taskErr.message);
      }
    }

    for (const am of agentMessages) {
      await persistThreadMessage(organizationId, am);
    }

    await admin
      .from('agent_desk_threads')
      .update({ updated_at: new Date().toISOString() })
      .eq('organization_id', organizationId)
      .eq('id', thread.id);
  }

  for (const gu of parsed.goalUpdates || []) {
    if (gu.agentId && gu.goalId) {
      await updateGoalForAgent(organizationId, gu.agentId, gu.goalId, {
        progressPercent: gu.progressPercent,
        lastAgentNote: gu.note || null,
      });
    }
  }

  thread.updatedAt = new Date().toISOString();

  return {
    userMsg,
    agentMessages,
    createdTasks,
    updatedThread: thread,
  };
}

export async function decideOnDeskTask(input: {
  organizationId: string;
  taskId: string;
  decision: 'verify' | 'approve' | 'reject';
  feedback?: string;
}): Promise<{ task: DeskTaskStep; thread: DeskChatThread; systemMessage: DeskChatMessage }> {
  const now = new Date().toISOString();

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data: taskRow, error: taskFetchErr } = await admin
      .from('agent_desk_tasks')
      .select('*')
      .eq('organization_id', input.organizationId)
      .eq('id', input.taskId)
      .maybeSingle();

    if (!taskFetchErr && taskRow) {
      const nextStatus: DeskTaskStatus = input.decision === 'reject' ? 'rejected' : 'completed';
      const verifiedByBoss = input.decision !== 'reject';
      const verifiedAt = verifiedByBoss ? now : null;
      const bossFeedback = input.feedback?.trim() ? input.feedback.trim() : taskRow.boss_feedback;

      const { data: updatedRow, error: updErr } = await admin
        .from('agent_desk_tasks')
        .update({
          status: nextStatus,
          verified_by_boss: verifiedByBoss,
          verified_at: verifiedAt,
          requires_approval: false,
          boss_feedback: bossFeedback || null,
          updated_at: now,
        })
        .eq('organization_id', input.organizationId)
        .eq('id', input.taskId)
        .select('*')
        .single();

      if (updErr) throw new Error(updErr.message);
      const foundTask = mapTaskRow(updatedRow);

      const actionLabel =
        input.decision === 'verify'
          ? `Livrable vérifié et validé par la direction pour la tâche #${foundTask.order} « ${foundTask.title} ».`
          : input.decision === 'approve'
            ? `Autorisation accordée par la direction pour la tâche #${foundTask.order} « ${foundTask.title} ».`
            : `Tâche #${foundTask.order} « ${foundTask.title} » refusée / à reprendre.`;

      const sysMsg: DeskChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId: foundTask.threadId,
        senderType: 'system',
        senderAgentId: foundTask.agentId,
        senderName: 'Validation Direction',
        senderRole: 'Contrôle',
        senderAvatarUrl: null,
        content: input.feedback?.trim() ? `${actionLabel} Commentaire : ${input.feedback.trim()}` : actionLabel,
        attachments: [],
        taskIds: [foundTask.id],
        modelUsed: null,
        createdAt: now,
      };
      await persistThreadMessage(input.organizationId, sysMsg);
      await admin
        .from('agent_desk_threads')
        .update({ updated_at: now })
        .eq('organization_id', input.organizationId)
        .eq('id', foundTask.threadId);

      const hydratedThread = await getThreadById(input.organizationId, foundTask.threadId);
      if (!hydratedThread) throw new Error('Conversation introuvable.');
      return {
        task: foundTask,
        thread: hydratedThread,
        systemMessage: sysMsg,
      };
    }

    if (!taskFetchErr && !taskRow) {
      throw new Error('Tâche introuvable dans cet espace.');
    }
    if (taskFetchErr && !isMissingSchemaTableError(taskFetchErr)) {
      throw new Error(taskFetchErr.message);
    }
  }

  const store = getDeskStore();
  let foundThread: DeskChatThread | null = null;
  let foundTask: DeskTaskStep | null = null;

  for (const thread of store.threads.values()) {
    if (thread.organizationId !== input.organizationId) continue;
    const match = thread.tasks.find((t) => t.id === input.taskId);
    if (match) {
      foundThread = thread;
      foundTask = match;
      break;
    }
  }

  if (!foundThread || !foundTask) {
    throw new Error('Tâche introuvable dans cet espace.');
  }

  if (input.decision === 'verify' || input.decision === 'approve') {
    foundTask.status = 'completed';
    foundTask.verifiedByBoss = true;
    foundTask.verifiedAt = now;
    foundTask.requiresApproval = false;
  } else {
    foundTask.status = 'rejected';
    foundTask.requiresApproval = false;
  }

  if (input.feedback?.trim()) {
    foundTask.bossFeedback = input.feedback.trim();
  }
  foundTask.updatedAt = now;

  const actionLabel =
    input.decision === 'verify'
      ? `Livrable vérifié et validé par la direction pour la tâche #${foundTask.order} « ${foundTask.title} ».`
      : input.decision === 'approve'
        ? `Autorisation accordée par la direction pour la tâche #${foundTask.order} « ${foundTask.title} ».`
        : `Tâche #${foundTask.order} « ${foundTask.title} » refusée / à reprendre.`;

  const sysMsg: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId: foundThread.id,
    senderType: 'system',
    senderAgentId: foundTask.agentId,
    senderName: 'Validation Direction',
    senderRole: 'Contrôle',
    senderAvatarUrl: null,
    content: input.feedback?.trim() ? `${actionLabel} Commentaire : ${input.feedback.trim()}` : actionLabel,
    attachments: [],
    taskIds: [foundTask.id],
    modelUsed: null,
    createdAt: now,
  };
  foundThread.messages.push(sysMsg);
  foundThread.updatedAt = now;

  return {
    task: foundTask,
    thread: foundThread,
    systemMessage: sysMsg,
  };
}
