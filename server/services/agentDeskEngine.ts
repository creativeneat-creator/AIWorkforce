import crypto from 'node:crypto';
import zlib from 'node:zlib';
import ExcelJS from 'exceljs';
import { Type } from '@google/genai';
import type {
  AgentChatJarvisCommandState,
  AgentInteractionMode,
  AgentRecord,
  AgentSchedule,
  AgentWorkGoal,
  AssetCategory,
  DeskAttachmentCategory,
  DeskChatAttachment,
  DeskChatMessage,
  DeskChatThread,
  DeskDeliverableFile,
  DeskDeliverableFormat,
  DeskLinkPrompt,
  DeskSmartDelegationInfo,
  DeskTaskProgressReport,
  DeskTaskSiteAction,
  DeskTaskStatus,
  DeskTaskStep,
  SupportedLanguage,
  WorkHorizon,
} from '../../src/shared/types.ts';
import { detectInputLanguage } from '../../src/shared/languageDetector.ts';
import {
  formatRoleQaChecklistPrompt,
  getRoleQaChecklist,
  resolveAiRoleDomain,
} from '../../src/shared/roleQaChecklists.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { storeDeskBinaryFile } from './deskFileStorage.ts';
import { phase46Repo } from './repositoryPhase46.ts';
import { executeCmsAction, rollbackCmsAction } from './cmsAndRuntime.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from './unifiedAiBrain.ts';
import {
  getRevenueHunterState,
  recordWhatsAdsObjectionAndPivot,
} from './revenueHunterAndWhatsAds.ts';
import { embedFreeTierWatermark, inspectDeskTurnAntiAbuse } from './antiAbuseEngine.ts';
import {
  buildDeliverableArtifact,
  inferRequestedDeliverableFormats,
  type DeliverableBlueprintInput,
} from './deliverableFactory.ts';
import {
  getAgentContextualMemoryDigest,
  recordEnterpriseMemoryEntry,
  updateMemoryAllowedAgents,
} from './enterpriseMemory.ts';
import { listByomConfigs } from './byomRouter.ts';
import {
  ingestDeliverableAsGoldStandard,
  purgeAgentIntelligenceCache,
} from './grandRagAndCacheService.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';
import {
  detectSmartDelegationIntent,
  executeCodeDelegation,
  executeHdImageDelegation,
  generatePedagogicalSvgWithAi,
  HD_IMAGE_CREDIT_COST,
} from './smartDelegationEngine.ts';
import { buildActiveAbsencePromptDirectives } from './absenceDelegationService.ts';
import { tryHandleAgentChatJarvisCommand } from './agentChatJarvisCommand.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function canUseSupabaseDesk(organizationId: string): boolean {
  return Boolean(getSupabaseAdmin() && UUID_RE.test(organizationId));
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
  sha256?: string;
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
    const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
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
      sha256,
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

function compactDeliverableFileForDb(f: DeskDeliverableFile): DeskDeliverableFile {
  return {
    id: f.id,
    fileKey: f.fileKey,
    filename: f.filename,
    format: f.format,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
    viewUrl: f.viewUrl,
    downloadUrl: f.downloadUrl,
    previewUrl: f.previewUrl,
    previewTitle: f.previewTitle,
    previewKind: f.previewKind,
    previewSummary: f.previewSummary ? String(f.previewSummary).slice(0, 220) : undefined,
    createdAt: f.createdAt,
  };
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

const MSG_META_FILENAME = '__uaw_msg_meta__';

function buildMessageAttachmentsForDb(msg: DeskChatMessage): DeskChatAttachment[] {
  const clean = (msg.attachments || [])
    .filter((a) => a.filename !== MSG_META_FILENAME)
    .map(sanitizeAttachmentForDb);
  const files = (msg.deliverableFiles || []).map(compactDeliverableFileForDb);
  if (
    files.length > 0 ||
    msg.linkPrompt ||
    msg.smartDelegation ||
    msg.detectedLanguage ||
    msg.jarvisActionExecution
  ) {
    try {
      const encoded = Buffer.from(
        JSON.stringify({
          deliverableFiles: files.length > 0 ? files : undefined,
          linkPrompt: msg.linkPrompt || undefined,
          smartDelegation: msg.smartDelegation || undefined,
          detectedLanguage: msg.detectedLanguage || undefined,
          jarvisActionExecution: msg.jarvisActionExecution || undefined,
        }),
        'utf8',
      ).toString('base64');
      clean.push({
        id: '__meta__',
        filename: MSG_META_FILENAME,
        mimeType: 'application/x-uaw-meta',
        sizeBytes: 0,
        category: 'other',
        extractedSummary: encoded,
      });
    } catch {
      // Ignore serialization issue
    }
  }
  return clean;
}

function mapMessageRow(r: any): DeskChatMessage {
  const rawList: DeskChatAttachment[] = Array.isArray(r.attachments) ? r.attachments : [];
  let deliverableFiles: DeskDeliverableFile[] | undefined;
  let linkPrompt: DeskLinkPrompt | null | undefined;
  let smartDelegation: DeskSmartDelegationInfo | null | undefined;
  let detectedLanguage: SupportedLanguage | undefined;
  let jarvisActionExecution: DeskChatMessage['jarvisActionExecution'];
  const visibleAttachments: DeskChatAttachment[] = [];
  for (const att of rawList) {
    if (att && att.filename === MSG_META_FILENAME && att.extractedSummary) {
      try {
        const meta = JSON.parse(Buffer.from(String(att.extractedSummary), 'base64').toString('utf8'));
        if (Array.isArray(meta.deliverableFiles)) deliverableFiles = meta.deliverableFiles;
        if (meta.linkPrompt) linkPrompt = meta.linkPrompt;
        if (meta.smartDelegation) smartDelegation = meta.smartDelegation;
        if (meta.detectedLanguage) detectedLanguage = meta.detectedLanguage;
        if (meta.jarvisActionExecution) jarvisActionExecution = meta.jarvisActionExecution;
      } catch {
        // ignore corrupt meta marker
      }
    } else if (att) {
      visibleAttachments.push(att);
    }
  }
  return {
    id: r.id,
    threadId: r.thread_id,
    senderType: r.sender_type,
    senderAgentId: r.sender_agent_id || null,
    senderName: r.sender_name,
    senderRole: r.sender_role || null,
    senderAvatarUrl: r.sender_avatar_url || null,
    content: r.content || '',
    attachments: visibleAttachments,
    deliverableFiles,
    linkPrompt: linkPrompt ?? null,
    smartDelegation: smartDelegation ?? null,
    detectedLanguage,
    jarvisActionExecution: jarvisActionExecution ?? null,
    taskIds: Array.isArray(r.task_ids) ? r.task_ids : [],
    modelUsed: r.model_used || null,
    createdAt: r.created_at,
  };
}

interface SerializedTaskMeta {
  dueAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  resumeAt?: string | null;
  loggedMinutes?: number;
  delayMinutes?: number;
  blockerCategory?: DeskTaskStep['blockerCategory'];
  penalizeAgent?: boolean;
  progressReport?: DeskTaskProgressReport | null;
  deliverableFiles?: DeskDeliverableFile[];
}

const SITE_ACTION_START = '\n<!-- UAW_SITE_ACTION:';
const TASK_META_START = '\n<!-- UAW_TASK_META:';
const META_COMMENT_END = ' -->';

function serializeDeliverableWithMeta(
  deliverable: string,
  siteAction?: DeskTaskSiteAction | null,
  meta?: SerializedTaskMeta | null,
): string {
  const clean = (deliverable || '')
    .replace(/\n?<!-- UAW_SITE_ACTION:[\s\S]*? -->/g, '')
    .replace(/\n?<!-- UAW_TASK_META:[\s\S]*? -->/g, '')
    .trim();
  const chunks: string[] = [clean];
  if (siteAction) {
    try {
      const encoded = Buffer.from(JSON.stringify(siteAction), 'utf8').toString('base64');
      chunks.push(`${SITE_ACTION_START}${encoded}${META_COMMENT_END}`);
    } catch {
      // ignore
    }
  }
  if (meta) {
    const compacted: SerializedTaskMeta = {
      ...meta,
      deliverableFiles: meta.deliverableFiles?.map(compactDeliverableFileForDb),
    };
    const hasValues = Object.values(compacted).some((v) => v !== undefined && v !== null);
    if (hasValues) {
      try {
        const encoded = Buffer.from(JSON.stringify(compacted), 'utf8').toString('base64');
        chunks.push(`${TASK_META_START}${encoded}${META_COMMENT_END}`);
      } catch {
        // ignore
      }
    }
  }
  return chunks.join('');
}

function extractDeliverableAndMeta(raw: string): {
  deliverable: string;
  siteAction: DeskTaskSiteAction | null;
  meta: SerializedTaskMeta;
} {
  const text = String(raw || '');
  let siteAction: DeskTaskSiteAction | null = null;
  let meta: SerializedTaskMeta = {};

  const siteMatch = text.match(/\n?<!-- UAW_SITE_ACTION:([A-Za-z0-9+/=]+) -->/);
  if (siteMatch) {
    try {
      siteAction = JSON.parse(Buffer.from(siteMatch[1], 'base64').toString('utf8')) as DeskTaskSiteAction;
    } catch {
      siteAction = null;
    }
  }

  const metaMatch = text.match(/\n?<!-- UAW_TASK_META:([A-Za-z0-9+/=]+) -->/);
  if (metaMatch) {
    try {
      meta = JSON.parse(Buffer.from(metaMatch[1], 'base64').toString('utf8')) as SerializedTaskMeta;
    } catch {
      meta = {};
    }
  }

  const clean = text
    .replace(/\n?<!-- UAW_SITE_ACTION:[A-Za-z0-9+/=]+ -->/g, '')
    .replace(/\n?<!-- UAW_TASK_META:[A-Za-z0-9+/=]+ -->/g, '')
    .trim();

  return { deliverable: clean, siteAction, meta };
}

interface SerializedThreadMeta {
  scheduledAt?: string | null;
  meetingStatus?: 'scheduled' | 'active' | 'closed' | null;
  agendaItems?: string[];
  meetingStartedAt?: string | null;
  meetingClosedAt?: string | null;
  meetingSummary?: string | null;
  meetingDecisions?: string[];
  reportReaderAgentIds?: string[];
  meetingMinutesFiles?: DeskDeliverableFile[];
  pendingJarvisCommand?: AgentChatJarvisCommandState | null;
}

function serializeThreadTopicWithMeta(topic: string, meta?: SerializedThreadMeta | null): string {
  const clean = (topic || '').replace(/\n?<!-- UAW_THREAD_META:[\s\S]*? -->/g, '').trim();
  if (!meta) return clean;
  const compacted: SerializedThreadMeta = {
    ...meta,
    meetingMinutesFiles: meta.meetingMinutesFiles?.map(compactDeliverableFileForDb),
  };
  const hasValues = Object.values(compacted).some((v) => v !== undefined && v !== null);
  if (!hasValues) return clean;
  try {
    const encoded = Buffer.from(JSON.stringify(compacted), 'utf8').toString('base64');
    return `${clean}\n<!-- UAW_THREAD_META:${encoded} -->`;
  } catch {
    return clean;
  }
}

function extractThreadTopicAndMeta(rawTopic: string): {
  topic: string;
  meta: SerializedThreadMeta;
} {
  const text = String(rawTopic || '');
  let meta: SerializedThreadMeta = {};
  const m = text.match(/\n?<!-- UAW_THREAD_META:([A-Za-z0-9+/=]+) -->/);
  if (m) {
    try {
      meta = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')) as SerializedThreadMeta;
    } catch {
      meta = {};
    }
  }
  const topic = text.replace(/\n?<!-- UAW_THREAD_META:[A-Za-z0-9+/=]+ -->/g, '').trim();
  return { topic, meta };
}

function buildThreadFromRow(
  row: any,
  messages: DeskChatMessage[],
  tasks: DeskTaskStep[],
): DeskChatThread {
  const { topic, meta } = extractThreadTopicAndMeta(row.topic || '');
  return {
    id: row.id,
    organizationId: row.organization_id,
    type: row.thread_type,
    title: row.title,
    topic,
    participantAgentIds: Array.isArray(row.participant_agent_ids) ? row.participant_agent_ids : [],
    interactionMode: row.interaction_mode || 'enterprise_employee',
    scheduledAt: meta.scheduledAt ?? null,
    meetingStatus: meta.meetingStatus ?? (row.thread_type === 'meeting' ? 'active' : null),
    agendaItems: meta.agendaItems ?? [],
    meetingStartedAt: meta.meetingStartedAt ?? null,
    meetingClosedAt: meta.meetingClosedAt ?? null,
    meetingSummary: meta.meetingSummary ?? null,
    meetingDecisions: meta.meetingDecisions ?? [],
    reportReaderAgentIds: meta.reportReaderAgentIds ?? [],
    meetingMinutesFiles: meta.meetingMinutesFiles ?? [],
    pendingJarvisCommand: meta.pendingJarvisCommand ?? null,
    messages,
    tasks,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function persistThreadPendingJarvisCommand(
  organizationId: string,
  thread: DeskChatThread,
  nextPending: AgentChatJarvisCommandState | null,
): Promise<void> {
  thread.pendingJarvisCommand = nextPending;
  const nowIso = new Date().toISOString();
  thread.updatedAt = nowIso;
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    const meta: SerializedThreadMeta = {
      scheduledAt: thread.scheduledAt ?? null,
      meetingStatus: thread.meetingStatus ?? null,
      agendaItems: thread.agendaItems,
      meetingStartedAt: thread.meetingStartedAt ?? null,
      meetingClosedAt: thread.meetingClosedAt ?? null,
      meetingSummary: thread.meetingSummary ?? null,
      meetingDecisions: thread.meetingDecisions,
      reportReaderAgentIds: thread.reportReaderAgentIds,
      meetingMinutesFiles: thread.meetingMinutesFiles,
      pendingJarvisCommand: nextPending,
    };
    await admin
      .from('agent_desk_threads')
      .update({
        topic: serializeThreadTopicWithMeta(thread.topic || '', meta),
        updated_at: nowIso,
      })
      .eq('organization_id', organizationId)
      .eq('id', thread.id);
  }
}

function mapTaskRow(r: any): DeskTaskStep {
  const { deliverable, siteAction, meta } = extractDeliverableAndMeta(r.deliverable || '');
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
    deliverable,
    requiresApproval: Boolean(r.requires_approval),
    approvalQuestion: r.approval_question || null,
    horizon: r.horizon || null,
    verifiedByBoss: Boolean(r.verified_by_boss),
    verifiedAt: r.verified_at || null,
    bossFeedback: r.boss_feedback || null,
    siteAction,
    dueAt: meta.dueAt ?? null,
    startedAt: meta.startedAt ?? r.created_at ?? null,
    completedAt: meta.completedAt ?? (r.status === 'completed' ? r.updated_at : null),
    resumeAt: meta.resumeAt ?? null,
    loggedMinutes: typeof meta.loggedMinutes === 'number' ? meta.loggedMinutes : undefined,
    delayMinutes: typeof meta.delayMinutes === 'number' ? meta.delayMinutes : undefined,
    blockerCategory: meta.blockerCategory ?? null,
    penalizeAgent: meta.penalizeAgent ?? true,
    progressReport: meta.progressReport ?? null,
    deliverableFiles: meta.deliverableFiles ?? [],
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

function buildDirectWelcomeMessage(
  agent: AgentRecord,
  mode: AgentInteractionMode,
  userName?: string,
): string {
  const cleanUser = (userName || '').trim();
  const greeting = cleanUser ? `Salut ${cleanUser} !` : 'Bonjour !';
  if (mode === 'tutor_pedagogical') {
    return `${greeting} Je suis ${agent.name}, votre ${agent.roleTitle}. Envoyez-moi une photo de votre cahier, un PDF de cours ou posez-moi votre question : je vous expliquerai étape par étape jusqu’à ce que tout soit parfaitement compris.`;
  }
  if (mode === 'teacher_assistant') {
    return `${greeting} Je suis ${agent.name} (${agent.roleTitle}). Partagez vos supports de cours, copies ou consignes (Word, PDF, Excel, images) : je prépare vos séances, barèmes et comptes rendus prêts à valider.`;
  }
  if (mode === 'creative_studio') {
    return `${greeting} ${agent.name} à votre disposition (${agent.roleTitle}). Décrivez votre brief créatif ou joignez vos références (images, vidéos, audio, PDF, scripts) : je structure les étapes et vous soumets chaque livrable pour validation.`;
  }
  return `${greeting} Je suis ${agent.name}, votre ${agent.roleTitle}. Donnez-moi vos directives, vos pièces jointes (PDF, Word, Excel, PowerPoint, images, audio, vidéo) ou vos objectifs du jour : j’exécute chaque tâche avec méthode, je justifie mes actions et je vous rends compte étape par étape.`;
}

function personalizeUntouchedWelcomeMessage(
  thread: DeskChatThread,
  agent: AgentRecord | undefined,
  userName?: string,
): void {
  const cleanUser = (userName || '').trim();
  if (!cleanUser || !agent || thread.type !== 'direct' || thread.messages.length !== 1) return;
  const firstMsg = thread.messages[0];
  if (!firstMsg || firstMsg.senderType !== 'agent') return;
  if (firstMsg.content.startsWith(`Salut ${cleanUser}`)) return;
  if (firstMsg.content.startsWith('Bonjour !') || /^Salut [^!]+ !/.test(firstMsg.content)) {
    firstMsg.content = buildDirectWelcomeMessage(agent, thread.interactionMode || resolveAgentInteractionMode(agent), cleanUser);
  }
}

async function persistThreadMessage(organizationId: string, msg: DeskChatMessage): Promise<void> {
  if (!canUseSupabaseDesk(organizationId)) return;
  const admin = getSupabaseAdmin()!;
  const safeAttachments = buildMessageAttachmentsForDb(msg);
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

async function updatePersistedThreadMessage(organizationId: string, msg: DeskChatMessage): Promise<void> {
  if (!canUseSupabaseDesk(organizationId)) return;
  const admin = getSupabaseAdmin()!;
  const safeAttachments = buildMessageAttachmentsForDb(msg);
  const { error } = await admin
    .from('agent_desk_messages')
    .update({
      content: msg.content || '',
      attachments: safeAttachments,
      model_used: msg.modelUsed || null,
    })
    .eq('organization_id', organizationId)
    .eq('id', msg.id);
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
      .order('updated_at', { ascending: false })
      .limit(40),
    admin
      .from('agent_desk_messages')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(150),
    admin
      .from('agent_desk_tasks')
      .select('*')
      .eq('organization_id', organizationId)
      .order('updated_at', { ascending: false })
      .limit(100),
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
  const orderedMsgs = [...(msgsRes.data || [])].reverse();
  for (const row of orderedMsgs) {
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

  return (threadsRes.data || []).map((row: any) =>
    buildThreadFromRow(row, msgsByThread.get(row.id) || [], tasksByThread.get(row.id) || []),
  );
}

export async function ensureDirectThreadForAgent(
  organizationId: string,
  agent: AgentRecord,
  userName?: string,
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
    content: buildDirectWelcomeMessage(agent, mode, userName),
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
      const thread = buildThreadFromRow(
        { ...existingRow, interaction_mode: existingRow.interaction_mode || mode },
        (msgsRes.data || []).map(mapMessageRow),
        (tasksRes.data || []).map(mapTaskRow),
      );
      personalizeUntouchedWelcomeMessage(thread, agent, userName);
      return thread;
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
      personalizeUntouchedWelcomeMessage(thread, agent, userName);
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

// ==================== SCHEDULED MEETINGS, MINUTES, REVISION & AUTO-RESUME ====================

export async function activateDueScheduledMeetings(
  organizationId: string,
  agents: AgentRecord[],
): Promise<number> {
  const threads = await listThreadsForOrganization(organizationId, agents);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let activatedCount = 0;

  for (const thread of threads) {
    if (
      thread.type === 'meeting' &&
      thread.meetingStatus === 'scheduled' &&
      thread.scheduledAt &&
      !Number.isNaN(Date.parse(thread.scheduledAt)) &&
      Date.parse(thread.scheduledAt) <= nowMs
    ) {
      thread.meetingStatus = 'active';
      thread.meetingStartedAt = nowIso;
      thread.updatedAt = nowIso;

      const paused = await pauseActiveParticipantTasksForMeeting({
        organizationId,
        meetingTitle: thread.title,
        meetingTopic: thread.topic || 'Réunion programmée',
        participantAgentIds: thread.participantAgentIds,
        agents,
      });

      const activationMsg: DeskChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId: thread.id,
        senderType: 'system',
        senderAgentId: null,
        senderName: 'Salle de Réunion',
        senderRole: 'Démarrage Automatique',
        senderAvatarUrl: null,
        content: `L’heure prévue est arrivée : tous les participants concernés sont désormais disponibles en réunion.${paused > 0 ? ` ${paused} tâche(s) en cours ont été mises en pause le temps de confirmer les objectifs.` : ''} Écrivez « réunion terminée » lorsque vous voulez clôturer et enregistrer le compte rendu dans la mémoire des agents.`,
        attachments: [],
        taskIds: [],
        modelUsed: null,
        createdAt: nowIso,
      };
      thread.messages.push(activationMsg);
      await persistThreadMessage(organizationId, activationMsg);

      if (canUseSupabaseDesk(organizationId)) {
        const admin = getSupabaseAdmin()!;
        await admin
          .from('agent_desk_threads')
          .update({
            topic: serializeThreadTopicWithMeta(thread.topic || '', {
              scheduledAt: thread.scheduledAt,
              meetingStatus: 'active',
              agendaItems: thread.agendaItems,
              meetingStartedAt: thread.meetingStartedAt,
              meetingClosedAt: null,
              meetingSummary: thread.meetingSummary,
              meetingDecisions: thread.meetingDecisions,
              reportReaderAgentIds: thread.reportReaderAgentIds,
              meetingMinutesFiles: thread.meetingMinutesFiles,
            }),
            updated_at: nowIso,
          })
          .eq('organization_id', organizationId)
          .eq('id', thread.id);
      }

      activatedCount++;
    }
  }

  return activatedCount;
}

export async function closeMeetingWithMinutes(input: {
  organizationId: string;
  threadId: string;
  agents: AgentRecord[];
  reportReaderAgentIds?: string[];
  conclusionNote?: string;
}): Promise<{
  thread: DeskChatThread;
  summaryMessage: DeskChatMessage | null;
  minutesFiles: DeskDeliverableFile[];
}> {
  const thread = await getThreadById(input.organizationId, input.threadId);
  if (!thread || thread.type !== 'meeting') {
    throw new Error('Réunion introuvable.');
  }

  const now = new Date().toISOString();
  const participants = input.agents.filter((a) => thread.participantAgentIds.includes(a.id));
  const readers = Array.from(
    new Set([
      ...thread.participantAgentIds,
      ...(thread.reportReaderAgentIds || []),
      ...(input.reportReaderAgentIds || []),
    ]),
  );

  const historyDigest = thread.messages
    .slice(-24)
    .map((m) => `[${m.senderName}${m.senderRole ? ` (${m.senderRole})` : ''}]: ${m.content}`)
    .join('\n');

  let summary = `Compte rendu automatique de la réunion « ${thread.title} ».`;
  let decisions: string[] = [];
  let actionItems: string[] = [];

  try {
    const aiMinutes = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      includeOrgMemory: true,
      bypassCache: true,
      prompt: `Réunion : ${thread.title}\nSujet : ${thread.topic || 'Coordination'}\nParticipants : ${participants.map((p) => `${p.name} (${p.roleTitle})`).join(', ')}\nOrdre du jour : ${(thread.agendaItems || []).join(' | ') || 'Libre'}\nNote finale du patron : ${input.conclusionNote || 'Réunion terminée'}\n\nÉchanges de la réunion :\n${historyDigest}`,
      systemInstruction:
        'Tu es secrétaire de direction. Rédige un compte rendu officiel structuré, clair et immédiatement actionnable avec résumé exécutif, liste précise des décisions retenues (changements d’objectifs inclus), et plan d’actions. Réponds uniquement en JSON valide.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          decisions: { type: Type.ARRAY, items: { type: Type.STRING } },
          actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['summary', 'decisions', 'actionItems'],
      },
      operationLabel: 'Compte rendu automatique de réunion',
    });

    const parsed = parseJsonSafely<{
      summary?: string;
      decisions?: string[];
      actionItems?: string[];
    }>(aiMinutes.text, {});
    if (parsed.summary?.trim()) summary = parsed.summary.trim();
    if (Array.isArray(parsed.decisions) && parsed.decisions.length > 0) decisions = parsed.decisions.filter(Boolean);
    if (Array.isArray(parsed.actionItems) && parsed.actionItems.length > 0) actionItems = parsed.actionItems.filter(Boolean);
  } catch {
    decisions = thread.agendaItems && thread.agendaItems.length > 0
      ? thread.agendaItems.map((a) => `Validé : ${a}`)
      : ['Poursuite et mise à jour des livrables selon les échanges de séance.'];
    actionItems = participants.map((p) => `${p.name} (${p.roleTitle}) : intégrer les conclusions et reprendre les tâches.`);
  }

  const sections = [
    { heading: 'Synthèse de la réunion', body: summary },
    {
      heading: 'Décisions & Nouveaux Objectifs',
      body: decisions.length > 0 ? decisions.map((d, i) => `${i + 1}. ${d}`).join('\n') : 'Aucune modification majeure d’objectif signalée.',
    },
    {
      heading: 'Plan d’actions assigné',
      body: actionItems.length > 0 ? actionItems.map((a) => `• ${a}`).join('\n') : 'Reprise immédiate des tâches en attente.',
    },
    {
      heading: 'Agents autorisés à consulter ce compte rendu',
      body: input.agents
        .filter((a) => readers.includes(a.id))
        .map((a) => `• ${a.name} (${a.roleTitle})`)
        .join('\n') || 'Participants à la séance',
    },
  ];

  const [pdfFile, docxFile] = await Promise.all([
    buildDeliverableArtifact({
      organizationId: input.organizationId,
      agentName: 'Secrétariat Direction',
      agentRole: 'Compte rendu de réunion',
      spec: {
        format: 'pdf',
        filename: `compte-rendu-${thread.id.slice(-6)}.pdf`,
        title: `Compte rendu : ${thread.title}`,
        summary,
        sections,
      },
    }).catch(() => null),
    buildDeliverableArtifact({
      organizationId: input.organizationId,
      agentName: 'Secrétariat Direction',
      agentRole: 'Compte rendu de réunion',
      spec: {
        format: 'docx',
        filename: `compte-rendu-${thread.id.slice(-6)}.docx`,
        title: `Compte rendu : ${thread.title}`,
        summary,
        sections,
      },
    }).catch(() => null),
  ]);

  const minutesFiles = [pdfFile, docxFile].filter((f): f is DeskDeliverableFile => Boolean(f));

  // Integrate conclusions automatically into active persistent agent memory & invalidate stale cache
  await recordEnterpriseMemoryEntry({
    organizationId: input.organizationId,
    sourceType: 'meeting_minutes',
    sourceId: thread.id,
    title: `CR Réunion : ${thread.title}`,
    content: `${summary}\nDécisions : ${decisions.join(' ; ')}\nActions : ${actionItems.join(' ; ')}`,
    tags: ['reunion', 'compte_rendu', ...participants.map((p) => p.department || '')],
    allowedAgentIds: readers,
    createdBy: 'Réunion Direction',
  });
  await purgeAgentIntelligenceCache(input.organizationId).catch(() => undefined);

  // Resume all tasks previously paused for this meeting with updated decisions
  const orgThreads = await listThreadsForOrganization(input.organizationId, input.agents);
  let resumedCount = 0;
  for (const th of orgThreads) {
    if (th.type === 'meeting') continue;
    for (const task of th.tasks) {
      if (task.status === 'paused_for_meeting' && thread.participantAgentIds.includes(task.agentId)) {
        task.status = 'in_progress';
        task.blockerCategory = null;
        task.resumeAt = null;
        task.progressReport = {
          accomplished: task.progressReport?.accomplished || task.deliverable.slice(0, 150),
          ongoingPercent: Math.max(25, task.progressReport?.ongoingPercent ?? 45),
          blockerCategory: null,
          blockerReason: `Reprise post-réunion (${thread.title}) : ${decisions[0] || summary.slice(0, 140)}`,
          penalizeAgent: false,
        };
        task.updatedAt = now;
        await persistUpdatedTaskRow(input.organizationId, task);
        resumedCount++;
      }
    }
  }

  thread.meetingStatus = 'closed';
  thread.meetingClosedAt = now;
  thread.meetingSummary = summary;
  thread.meetingDecisions = decisions;
  thread.reportReaderAgentIds = readers;
  thread.meetingMinutesFiles = minutesFiles;
  thread.updatedAt = now;

  const summaryMessage: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId: thread.id,
    senderType: 'system',
    senderAgentId: null,
    senderName: 'Compte Rendu Automatique',
    senderRole: 'Mémoire Active',
    senderAvatarUrl: null,
    content: [
      `Réunion clôturée le ${new Date(now).toLocaleString('fr-FR')}.`,
      summary,
      decisions.length > 0 ? `\nDécisions clés :\n${decisions.map((d) => `• ${d}`).join('\n')}` : '',
      `\nMémoire active mise à jour pour ${readers.length} collaborateur(s).${resumedCount > 0 ? ` ${resumedCount} tâche(s) en pause ont repris avec ces nouvelles consignes.` : ''}`,
    ]
      .filter(Boolean)
      .join('\n'),
    attachments: [],
    deliverableFiles: minutesFiles,
    taskIds: [],
    modelUsed: null,
    createdAt: now,
  };

  thread.messages.push(summaryMessage);
  await persistThreadMessage(input.organizationId, summaryMessage);

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    await admin
      .from('agent_desk_threads')
      .update({
        topic: serializeThreadTopicWithMeta(thread.topic || '', {
          scheduledAt: thread.scheduledAt,
          meetingStatus: 'closed',
          agendaItems: thread.agendaItems,
          meetingStartedAt: thread.meetingStartedAt,
          meetingClosedAt: now,
          meetingSummary: summary,
          meetingDecisions: decisions,
          reportReaderAgentIds: readers,
          meetingMinutesFiles: minutesFiles,
        }),
        updated_at: now,
      })
      .eq('organization_id', input.organizationId)
      .eq('id', thread.id);
  }

  return { thread, summaryMessage, minutesFiles };
}

export async function updateMeetingReportReaders(input: {
  organizationId: string;
  threadId: string;
  reportReaderAgentIds: string[];
  agents: AgentRecord[];
}): Promise<DeskChatThread> {
  const thread = await getThreadById(input.organizationId, input.threadId);
  if (!thread || thread.type !== 'meeting') {
    throw new Error('Réunion introuvable.');
  }
  const readers = Array.from(
    new Set([...thread.participantAgentIds, ...input.reportReaderAgentIds.filter(Boolean)]),
  );
  thread.reportReaderAgentIds = readers;
  thread.updatedAt = new Date().toISOString();

  await updateMemoryAllowedAgents(input.organizationId, thread.id, readers);

  const authorizedAbsents = input.agents
    .filter((a) => readers.includes(a.id) && !thread.participantAgentIds.includes(a.id))
    .map((a) => a.name);

  if (authorizedAbsents.length > 0) {
    const notice: DeskChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      senderType: 'system',
      senderAgentId: null,
      senderName: 'Droits de Lecture',
      senderRole: 'Mémoire Active',
      senderAvatarUrl: null,
      content: `Accès au compte rendu étendu aux collaborateurs absents suivants : ${authorizedAbsents.join(', ')}.`,
      attachments: [],
      taskIds: [],
      modelUsed: null,
      createdAt: thread.updatedAt,
    };
    thread.messages.push(notice);
    await persistThreadMessage(input.organizationId, notice);
  }

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    await admin
      .from('agent_desk_threads')
      .update({
        topic: serializeThreadTopicWithMeta(thread.topic || '', {
          scheduledAt: thread.scheduledAt,
          meetingStatus: thread.meetingStatus,
          agendaItems: thread.agendaItems,
          meetingStartedAt: thread.meetingStartedAt,
          meetingClosedAt: thread.meetingClosedAt,
          meetingSummary: thread.meetingSummary,
          meetingDecisions: thread.meetingDecisions,
          reportReaderAgentIds: readers,
          meetingMinutesFiles: thread.meetingMinutesFiles,
        }),
        updated_at: thread.updatedAt,
      })
      .eq('organization_id', input.organizationId)
      .eq('id', thread.id);
  }

  return thread;
}

export async function reviseDeskTaskDeliverable(input: {
  organizationId: string;
  taskId: string;
  correctionRequest: string;
  agents: AgentRecord[];
}): Promise<{ task: DeskTaskStep; thread: DeskChatThread; agentMessage: DeskChatMessage }> {
  const threads = await listThreadsForOrganization(input.organizationId, input.agents);
  let targetThread: DeskChatThread | null = null;
  let targetTask: DeskTaskStep | null = null;

  for (const th of threads) {
    const match = th.tasks.find((t) => t.id === input.taskId);
    if (match) {
      targetThread = th;
      targetTask = match;
      break;
    }
  }
  if (!targetThread || !targetTask) {
    throw new Error('Livrable / tâche introuvable dans cette organisation.');
  }

  const agent =
    input.agents.find((a) => a.id === targetTask!.agentId) || input.agents[0];
  const now = new Date().toISOString();

  const aiRevision = await generateUnifiedAiTextOrJson({
    organizationId: input.organizationId,
    agentId: agent?.id,
    agentName: agent?.name,
    agentRole: agent?.roleTitle,
    agentDepartment: agent?.department,
    roleDomain: resolveAiRoleDomain(agent?.roleTitle, agent?.department),
    includeOrgMemory: true,
    bypassCache: true,
    preference: agent?.roleProfile?.aiModelPreference,
    prompt: `Tâche originale #${targetTask.order} : ${targetTask.title}\nLivrable actuel :\n${targetTask.deliverable}\n\nCorrections demandées par le patron :\n${input.correctionRequest.trim()}`,
    systemInstruction:
      'Tu corriges et améliores immédiatement ton livrable suite au retour du patron. Produis une version révisée, complète, élégante et économiquement optimale. Réponds uniquement en JSON valide.',
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        reply: { type: Type.STRING },
        revisedDeliverable: { type: Type.STRING },
        justification: { type: Type.STRING },
      },
      required: ['reply', 'revisedDeliverable', 'justification'],
    },
    operationLabel: 'Révision de livrable',
  });

  const parsed = parseJsonSafely<{
    reply?: string;
    revisedDeliverable?: string;
    justification?: string;
  }>(aiRevision.text, {});

  const revisedText = (parsed.revisedDeliverable || aiRevision.text || targetTask.deliverable).trim();
  const existingFormats = (targetTask.deliverableFiles || []).map((f) => f.format);
  const formats: DeskDeliverableFormat[] =
    existingFormats.length > 0
      ? Array.from(new Set(existingFormats)).slice(0, 3)
      : inferRequestedDeliverableFormats(input.correctionRequest, `${targetTask.title} ${revisedText}`);

  const regeneratedFiles = (
    await Promise.all(
      formats.map((fmt) =>
        buildDeliverableArtifact({
          organizationId: input.organizationId,
          agentName: agent?.name || targetTask!.agentName,
          agentRole: agent?.roleTitle || targetTask!.agentRole || 'Collaborateur IA',
          spec: {
            format: fmt,
            filename: `${targetTask!.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'livrable'}-revise.${fmt}`,
            title: `${targetTask!.title} (Version révisée)`,
            summary: revisedText,
            sections: [
              { heading: 'Version corrigée et validée', body: revisedText },
              { heading: 'Points corrigés suite à votre demande', body: input.correctionRequest.trim() },
            ],
          },
        }).catch(() => null),
      ),
    )
  ).filter((f): f is DeskDeliverableFile => Boolean(f));

  targetTask.deliverable = revisedText;
  targetTask.justification = parsed.justification?.trim() || `Révisé suite à la demande : ${input.correctionRequest.trim()}`;
  targetTask.bossFeedback = input.correctionRequest.trim();
  targetTask.status = 'completed';
  targetTask.verifiedByBoss = false;
  targetTask.completedAt = now;
  targetTask.updatedAt = now;
  targetTask.deliverableFiles = regeneratedFiles;
  await persistUpdatedTaskRow(input.organizationId, targetTask);

  const agentMsg: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId: targetThread.id,
    senderType: 'agent',
    senderAgentId: agent?.id || targetTask.agentId,
    senderName: agent?.name || targetTask.agentName,
    senderRole: agent?.roleTitle || targetTask.agentRole,
    senderAvatarUrl: agent?.avatarConfig?.imageUrl || null,
    content: parsed.reply?.trim() || `J’ai appliqué vos corrections sur « ${targetTask.title} ». Vous pouvez prévisualiser et télécharger la nouvelle version ci-dessous.`,
    attachments: [],
    deliverableFiles: regeneratedFiles,
    taskIds: [targetTask.id],
    modelUsed: aiRevision.modelUsed,
    createdAt: now,
  };
  targetThread.messages.push(agentMsg);
  targetThread.updatedAt = now;
  await persistThreadMessage(input.organizationId, agentMsg);

  return {
    task: targetTask,
    thread: targetThread,
    agentMessage: agentMsg,
  };
}

export async function autoResumeDueDeskTasks(
  organizationId: string,
  agents: AgentRecord[],
): Promise<number> {
  const threads = await listThreadsForOrganization(organizationId, agents);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let resumed = 0;

  for (const th of threads) {
    for (const task of th.tasks) {
      if (
        (task.status === 'blocked' || task.status === 'paused_for_meeting') &&
        task.blockerCategory !== 'credit_exhausted' &&
        task.resumeAt &&
        !Number.isNaN(Date.parse(task.resumeAt)) &&
        Date.parse(task.resumeAt) <= nowMs
      ) {
        task.status = 'in_progress';
        task.resumeAt = null;
        task.blockerCategory = null;
        task.updatedAt = nowIso;
        await persistUpdatedTaskRow(organizationId, task);
        resumed++;
      }
    }
  }
  return resumed;
}

export async function listThreadsForOrganization(
  organizationId: string,
  agents: AgentRecord[],
  userName?: string,
): Promise<DeskChatThread[]> {
  const dbThreads = await hydrateThreadsFromSupabase(organizationId);
  if (dbThreads !== null) {
    const existingIds = new Set(dbThreads.map((t) => t.id));
    const created: DeskChatThread[] = [];
    for (const agent of agents) {
      const expectedId = `desk-direct-${agent.id}`;
      if (!existingIds.has(expectedId)) {
        created.push(await ensureDirectThreadForAgent(organizationId, agent, userName));
      }
    }
    const merged = [...created, ...dbThreads];
    for (const th of merged) {
      const ag = agents.find((a) => th.participantAgentIds.includes(a.id));
      personalizeUntouchedWelcomeMessage(th, ag, userName);
    }
    merged.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return merged;
  }

  const store = getDeskStore();
  for (const agent of agents) {
    await ensureDirectThreadForAgent(organizationId, agent, userName);
  }
  const threads = Array.from(store.threads.values()).filter(
    (t) => t.organizationId === organizationId,
  );
  for (const th of threads) {
    const ag = agents.find((a) => th.participantAgentIds.includes(a.id));
    personalizeUntouchedWelcomeMessage(th, ag, userName);
  }
  threads.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return threads;
}

async function persistUpdatedTaskRow(organizationId: string, task: DeskTaskStep): Promise<void> {
  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin()!;
    await admin
      .from('agent_desk_tasks')
      .update({
        status: task.status,
        deliverable: serializeDeliverableWithMeta(task.deliverable, task.siteAction, {
          dueAt: task.dueAt,
          startedAt: task.startedAt,
          completedAt: task.completedAt,
          resumeAt: task.resumeAt,
          loggedMinutes: task.loggedMinutes,
          delayMinutes: task.delayMinutes,
          blockerCategory: task.blockerCategory,
          penalizeAgent: task.penalizeAgent,
          progressReport: task.progressReport,
          deliverableFiles: task.deliverableFiles,
        }),
        requires_approval: task.requiresApproval,
        approval_question: task.approvalQuestion || null,
        verified_by_boss: task.verifiedByBoss,
        verified_at: task.verifiedAt || null,
        boss_feedback: task.bossFeedback || null,
        updated_at: task.updatedAt,
      })
      .eq('organization_id', organizationId)
      .eq('id', task.id);
  }
}

async function pauseActiveParticipantTasksForMeeting(input: {
  organizationId: string;
  meetingTitle: string;
  meetingTopic: string;
  participantAgentIds: string[];
  agents: AgentRecord[];
}): Promise<number> {
  const { organizationId, meetingTitle, meetingTopic, participantAgentIds } = input;
  const threads = await listThreadsForOrganization(organizationId, input.agents);
  const now = new Date().toISOString();
  let pausedCount = 0;

  for (const th of threads) {
    if (th.type === 'meeting') continue;
    for (const task of th.tasks) {
      if (
        participantAgentIds.includes(task.agentId) &&
        (task.status === 'in_progress' || task.status === 'planned')
      ) {
        const wasPlanned = task.status === 'planned';
        task.status = 'paused_for_meeting';
        task.penalizeAgent = false;
        task.blockerCategory = 'meeting_pause';
        task.progressReport = {
          accomplished: task.progressReport?.accomplished || task.deliverable.slice(0, 180) || 'Analyse initiale amorcée.',
          ongoingPercent: task.progressReport?.ongoingPercent ?? (wasPlanned ? 20 : 55),
          blockerCategory: 'meeting_pause',
          blockerReason: `Mise en pause automatique : réunion « ${meetingTitle} » (${meetingTopic.slice(0, 100)}). Les objectifs peuvent évoluer selon le compte rendu.`,
          requiredUserAction: 'Clôturez la réunion (« réunion terminée ») pour reprendre avec les décisions validées.',
          penalizeAgent: false,
        };
        task.updatedAt = now;
        await persistUpdatedTaskRow(organizationId, task);
        pausedCount++;
      }
    }
  }
  return pausedCount;
}

export async function createMeetingThread(input: {
  organizationId: string;
  title: string;
  topic?: string;
  participantAgentIds: string[];
  agents: AgentRecord[];
  scheduledAt?: string | null;
  agendaItems?: string[];
  reportReaderAgentIds?: string[];
}): Promise<DeskChatThread> {
  const validParticipants = input.agents.filter((a) => input.participantAgentIds.includes(a.id));
  if (validParticipants.length === 0) {
    throw new Error('Sélectionnez au moins un employé IA pour démarrer une réunion.');
  }

  const nowDate = new Date();
  const now = nowDate.toISOString();
  const parsedScheduled =
    input.scheduledAt && !Number.isNaN(Date.parse(input.scheduledAt))
      ? new Date(input.scheduledAt)
      : null;
  const isFutureScheduled = Boolean(parsedScheduled && parsedScheduled.getTime() > nowDate.getTime() + 90_000);
  const meetingStatus: 'scheduled' | 'active' = isFutureScheduled ? 'scheduled' : 'active';
  const cleanTopic = input.topic?.trim() || 'Réunion de coordination et répartition des tâches';
  const agenda = (input.agendaItems || []).map((a) => a.trim()).filter(Boolean);
  const initialReaders = Array.from(
    new Set([...validParticipants.map((a) => a.id), ...(input.reportReaderAgentIds || [])]),
  );

  const threadId = `desk-meeting-${crypto.randomUUID().slice(0, 8)}`;
  const participantNames = validParticipants.map((a) => `${a.name} (${a.roleTitle})`).join(', ');
  const agendaSuffix = agenda.length > 0 ? `\nOrdre du jour :\n${agenda.map((it, i) => `${i + 1}. ${it}`).join('\n')}` : '';

  const introContent = isFutureScheduled
    ? `Réunion programmée le ${parsedScheduled!.toLocaleString('fr-FR')} avec ${validParticipants.length} participant(s) : ${participantNames}. À l’heure prévue, les participants se rendront immédiatement disponibles et mettront en pause les tâches liées en cours.${agendaSuffix}`
    : `Réunion ouverte avec ${validParticipants.length} participant(s) : ${participantNames}. Chaque participant s’est rendu disponible pour cette séance.${agendaSuffix}\nExposez votre ordre du jour ou écrivez « réunion terminée » lorsque vous souhaitez clôturer et générer le compte rendu automatique.`;

  const introMsg: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId,
    senderType: 'system',
    senderAgentId: null,
    senderName: 'Salle de Réunion',
    senderRole: 'Coordination',
    senderAvatarUrl: null,
    content: introContent,
    attachments: [],
    taskIds: [],
    modelUsed: null,
    createdAt: now,
  };

  const threadMeta: SerializedThreadMeta = {
    scheduledAt: parsedScheduled ? parsedScheduled.toISOString() : null,
    meetingStatus,
    agendaItems: agenda,
    meetingStartedAt: meetingStatus === 'active' ? now : null,
    meetingClosedAt: null,
    meetingSummary: null,
    meetingDecisions: [],
    reportReaderAgentIds: initialReaders,
    meetingMinutesFiles: [],
  };

  const thread: DeskChatThread = {
    id: threadId,
    organizationId: input.organizationId,
    type: 'meeting',
    title: input.title.trim(),
    topic: cleanTopic,
    participantAgentIds: validParticipants.map((a) => a.id),
    interactionMode: 'enterprise_employee',
    scheduledAt: threadMeta.scheduledAt,
    meetingStatus,
    agendaItems: agenda,
    meetingStartedAt: threadMeta.meetingStartedAt,
    meetingClosedAt: null,
    meetingSummary: null,
    meetingDecisions: [],
    reportReaderAgentIds: initialReaders,
    meetingMinutesFiles: [],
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
      topic: serializeThreadTopicWithMeta(cleanTopic, threadMeta),
      participant_agent_ids: thread.participantAgentIds,
      interaction_mode: thread.interactionMode,
      created_at: thread.createdAt,
      updated_at: thread.updatedAt,
    });
    if (!error) {
      await persistThreadMessage(input.organizationId, introMsg);
    } else if (!isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    } else {
      getDeskStore().threads.set(threadId, thread);
    }
  } else {
    getDeskStore().threads.set(threadId, thread);
  }

  if (meetingStatus === 'active') {
    const paused = await pauseActiveParticipantTasksForMeeting({
      organizationId: input.organizationId,
      meetingTitle: thread.title,
      meetingTopic: cleanTopic,
      participantAgentIds: thread.participantAgentIds,
      agents: input.agents,
    });
    if (paused > 0) {
      const pauseNotice: DeskChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId,
        senderType: 'system',
        senderAgentId: null,
        senderName: 'Continuité Opérationnelle',
        senderRole: 'Organisation',
        senderAvatarUrl: null,
        content: `${paused} tâche(s) en cours des participants ont été mises en pause automatiquement pour préserver l’alignement avec les décisions de cette réunion.`,
        attachments: [],
        taskIds: [],
        modelUsed: null,
        createdAt: new Date().toISOString(),
      };
      thread.messages.push(pauseNotice);
      await persistThreadMessage(input.organizationId, pauseNotice);
    }
  }

  return thread;
}

export async function updateMeetingThread(input: {
  organizationId: string;
  threadId: string;
  title?: string;
  topic?: string;
  participantAgentIds?: string[];
  scheduledAt?: string | null;
  agendaItems?: string[];
  reportReaderAgentIds?: string[];
  agents: AgentRecord[];
}): Promise<DeskChatThread> {
  const existing = await getThreadById(input.organizationId, input.threadId);
  if (!existing) {
    throw new Error('Conversation introuvable.');
  }

  const nextTitle = input.title?.trim() || existing.title;
  const nextTopic = input.topic !== undefined ? input.topic.trim() : existing.topic || '';
  let nextParticipants = existing.participantAgentIds;

  if (Array.isArray(input.participantAgentIds) && existing.type === 'meeting') {
    const valid = input.agents.filter((a) => input.participantAgentIds!.includes(a.id));
    if (valid.length === 0) {
      throw new Error('Une réunion doit contenir au moins un employé.');
    }
    nextParticipants = valid.map((a) => a.id);
  }

  const nextScheduledAt =
    input.scheduledAt !== undefined ? input.scheduledAt : existing.scheduledAt ?? null;
  const nextAgenda =
    input.agendaItems !== undefined ? input.agendaItems : existing.agendaItems ?? [];
  const nextReaders =
    input.reportReaderAgentIds !== undefined
      ? Array.from(new Set(input.reportReaderAgentIds.filter(Boolean)))
      : existing.reportReaderAgentIds ?? nextParticipants;

  const threadMeta: SerializedThreadMeta = {
    scheduledAt: nextScheduledAt,
    meetingStatus: existing.meetingStatus || (existing.type === 'meeting' ? 'active' : null),
    agendaItems: nextAgenda,
    meetingStartedAt: existing.meetingStartedAt ?? null,
    meetingClosedAt: existing.meetingClosedAt ?? null,
    meetingSummary: existing.meetingSummary ?? null,
    meetingDecisions: existing.meetingDecisions ?? [],
    reportReaderAgentIds: nextReaders,
    meetingMinutesFiles: existing.meetingMinutesFiles ?? [],
  };

  const updatedAt = new Date().toISOString();

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { error } = await admin
      .from('agent_desk_threads')
      .update({
        title: nextTitle,
        topic: serializeThreadTopicWithMeta(nextTopic, threadMeta),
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
        scheduledAt: nextScheduledAt,
        agendaItems: nextAgenda,
        reportReaderAgentIds: nextReaders,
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
  existing.scheduledAt = nextScheduledAt;
  existing.agendaItems = nextAgenda;
  existing.reportReaderAgentIds = nextReaders;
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
      return buildThreadFromRow(
        row,
        (msgsRes.data || []).map(mapMessageRow),
        (tasksRes.data || []).map(mapTaskRow),
      );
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
        '- CAPACITÉS « STUDIO MÉDIA IA » (Studios Créatifs → Studio Média IA) : oriente précisément l’utilisateur selon son besoin :',
        '  • Images HD : Flux Schnell (rapide/éco), Flux Pro 1.1 (photo studio), Ideogram V3 (texte net pour affiches/logos), Gemini Studio Image HD.',
        '  • Vidéos IA (MP4) : Wan 2.1 (éco), Kling 1.6 Pro (réalisme pub), Veo 3 Fast (cinéma).',
        '  • Avatar parlant & Synchro labiale : LivePortrait (photo animée), Kling LipSync Pro (synchro labiale sur fond vidéo déjà tourné). Case de consentement image/voix obligatoire.',
        '  • 3D : Trellis 3D (photo → .GLB), Tripo3D v2.5 (texte → .GLB texturé) et Script Blender (.py, gratuit 0 cr., exécutable sur PC).',
        '  • Musique & Chansons : ACE-Step (éco) et MiniMax Music (rendu studio).',
        '  • Voix-off & Montage : sous-titres synchronisés SRT et projet de montage (.xml, gratuit 0 cr.) importable dans Premiere Pro / DaVinci Resolve.',
        '- TARIFICATION & CONFIDENTIALITÉ : le devis exact en crédits et en euros s’affiche avant lancement, avec remboursement automatique à 100 % en cas d’échec. RÈGLE STRICTE : ne communique JAMAIS d’informations techniques internes aux utilisateurs (jamais de nom de fournisseur de stockage, de base de données, de limites disque, de variables/clés API, ni de coûts fournisseurs ou marges internes). Explique simplement que les fichiers sont conservés dans un espace privé sécurisé (brouillons du Studio Média IA conservés 14 jours).',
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

function detectContextualLinkPrompt(params: {
  userMessage: string;
  tasks: { title?: string; description?: string; needsLinkKind?: string }[];
  existingSitesCount: number;
  existingDevicesCount: number;
  interactionMode: AgentInteractionMode;
}): DeskLinkPrompt | null {
  const msgLower = (params.userMessage || '').toLowerCase();
  const explicitTaskNeeds = params.tasks
    .map((t) => t.needsLinkKind)
    .find((k) => k === 'site' || k === 'device' || k === 'both');

  const asksSite =
    explicitTaskNeeds === 'site' ||
    explicitTaskNeeds === 'both' ||
    /(mon site|notre site|site web|wordpress|shopify|webflow|prestashop|woocommerce|ghost|publier sur le site|connecte[rz]?\s+(le|mon)?\s*site|lier\s+(le|mon)?\s*site|analyser\s+(mon|le)\s*site|https?:\/\/[a-z0-9.-]+)/i.test(
      msgLower,
    );

  const asksDevice =
    explicitTaskNeeds === 'device' ||
    explicitTaskNeeds === 'both' ||
    /(mon pc|mon ordinateur|mon t[ée]l[ée]phone|mon mac|mon windows|mon android|lier\s+(mon|le)?\s*(pc|appareil|t[ée]l[ée]phone|logiciel)|sur mon bureau|excel local|photoshop|logiciel sur mon)/i.test(
      msgLower,
    );

  if (!asksSite && !asksDevice) return null;

  // For tutor/teacher, only surface link prompt if the user explicitly asks to link a site or device
  const urlMatch = params.userMessage.match(/https?:\/\/[^\s)>"']+/i);
  const needSite = asksSite && (params.existingSitesCount === 0 || Boolean(urlMatch) || explicitTaskNeeds === 'site' || explicitTaskNeeds === 'both');
  const needDevice = asksDevice && (params.existingDevicesCount === 0 || explicitTaskNeeds === 'device' || explicitTaskNeeds === 'both');

  if (!needSite && !needDevice) return null;

  const kind: DeskLinkPrompt['kind'] =
    needSite && needDevice ? 'both' : needSite ? 'site' : 'device';

  return {
    kind,
    reason:
      kind === 'both'
        ? 'Cette mission demande de relier votre site web et votre appareil (PC / téléphone) pour exécuter les actions en direct.'
        : kind === 'site'
          ? 'Cette tâche implique votre site web ou CMS : lancez le diagnostic et accordez les accès nécessaires.'
          : 'Cette tâche agit sur un logiciel de votre PC ou téléphone : connectez l’appareil et autorisez les programmes ciblés.',
    siteSuggestedUrl: urlMatch ? urlMatch[0] : null,
  };
}

function isMeetingClosingCommand(text: string): boolean {
  return /\b(r[ée]union\s+termin[ée]e?|cl[ôo]turer\s+(la\s+)?r[ée]union|fin\s+de\s+(la\s+)?r[ée]union)\b/i.test(
    text || '',
  );
}

export async function runAgentDeskMessageTurn(input: {
  organizationId: string;
  userId?: string;
  thread: DeskChatThread;
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  userMessage: string;
  uploads: ProcessedDeskUpload[];
  horizonHint?: WorkHorizon;
  language?: SupportedLanguage;
  availableCredits?: number;
}): Promise<{
  userMsg: DeskChatMessage;
  agentMessages: DeskChatMessage[];
  createdTasks: DeskTaskStep[];
  updatedThread: DeskChatThread;
  cacheHit?: boolean;
}> {
  const { organizationId, thread, agents, schedules, uploads } = input;
  const participants = agents.filter((a) => thread.participantAgentIds.includes(a.id));
  if (participants.length === 0) {
    throw new Error('Aucun employé actif dans cette conversation.');
  }

  const now = new Date().toISOString();
  const trimmedUserMsg = input.userMessage.trim();
  const detectedInputLang = detectInputLanguage(trimmedUserMsg, input.language || 'fr');
  const userMsgId = `msg-${crypto.randomUUID().slice(0, 8)}`;
  const userMsg: DeskChatMessage = {
    id: userMsgId,
    threadId: thread.id,
    senderType: 'user',
    senderAgentId: null,
    senderName: thread.interactionMode === 'tutor_pedagogical' ? 'Élève / Parent' : 'Direction (Patron)',
    senderRole: thread.interactionMode === 'tutor_pedagogical' ? 'Apprenant' : 'Patron',
    senderAvatarUrl: null,
    content: trimmedUserMsg,
    attachments: uploads.map((u) => sanitizeAttachmentForDb(u.attachment)),
    detectedLanguage: detectedInputLang,
    taskIds: [],
    modelUsed: null,
    createdAt: now,
  };
  thread.messages.push(userMsg);
  await persistThreadMessage(organizationId, userMsg);

  // Record substantial boss directives in persistent enterprise memory
  if (trimmedUserMsg.length > 18 && !/^(merci|ok|d'accord|parfait|super)[.! ]*$/i.test(trimmedUserMsg)) {
    await recordEnterpriseMemoryEntry({
      organizationId,
      sourceType: 'boss_order',
      sourceId: thread.id,
      title: `Directive : ${trimmedUserMsg.slice(0, 90)}`,
      content: trimmedUserMsg,
      tags: [thread.type, ...participants.map((p) => p.department || '').filter(Boolean)],
      allowedAgentIds: thread.type === 'meeting' ? thread.participantAgentIds : [participants[0].id],
      createdBy: 'Direction',
    }).catch(() => undefined);
  }

  // Handle instant meeting closing command ("réunion terminée")
  if (thread.type === 'meeting' && isMeetingClosingCommand(trimmedUserMsg)) {
    const closed = await closeMeetingWithMinutes({
      organizationId,
      threadId: thread.id,
      agents,
      conclusionNote: trimmedUserMsg,
    });
    return {
      userMsg,
      agentMessages: closed.summaryMessage ? [closed.summaryMessage] : [],
      createdTasks: [],
      updatedThread: closed.thread,
    };
  }

  // Deterministic Operational Jarvis Bridge inside Agent/Manager Chat (0 LLM tokens, 0 credits)
  const jarvisCmd = await tryHandleAgentChatJarvisCommand({
    organizationId,
    userId: input.userId || 'system',
    thread,
    agents,
    primaryAgent: participants[0],
    userMessage: trimmedUserMsg,
    preferredLanguage: detectedInputLang,
  });

  if (jarvisCmd.handled) {
    const cmdNow = new Date().toISOString();
    const lead = participants[0];
    const cmdReplyMsg: DeskChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: lead.id,
      senderName: lead.name,
      senderRole: lead.roleTitle,
      senderAvatarUrl: lead.avatarConfig?.imageUrl || null,
      content: jarvisCmd.agentReplyText || '',
      attachments: [],
      deliverableFiles: [],
      detectedLanguage: jarvisCmd.detectedLang,
      jarvisActionExecution: jarvisCmd.actionExecution || null,
      taskIds: [],
      modelUsed: 'Jarvis Operational Bridge (0 cr.)',
      createdAt: cmdNow,
    };
    thread.messages.push(cmdReplyMsg);
    await persistThreadMessage(organizationId, cmdReplyMsg);
    await persistThreadPendingJarvisCommand(organizationId, thread, jarvisCmd.nextPendingCommand);
    return {
      userMsg,
      agentMessages: [cmdReplyMsg],
      createdTasks: [],
      updatedThread: thread,
      cacheHit: true,
    };
  }

  if (thread.pendingJarvisCommand && jarvisCmd.nextPendingCommand === null) {
    await persistThreadPendingJarvisCommand(organizationId, thread, null);
  }

  // Credit guard: NEVER penalize the agent when user's credit wallet is exhausted
  const byomConfigs = await listByomConfigs(organizationId).catch(() => []);
  const hasUsableByom = byomConfigs.length > 0 && participants.some((p) => p.roleProfile?.aiModelPreference?.mode === 'user_byom');
  if (typeof input.availableCredits === 'number' && input.availableCredits < 0.3 && !hasUsableByom) {
    const blockedMsgId = `msg-${crypto.randomUUID().slice(0, 8)}`;
    const leadAgent = participants[0];
    const progressReport: DeskTaskProgressReport = {
      accomplished: 'Instruction reçue et mémorisée dans le dossier du poste.',
      ongoingPercent: 0,
      blockerCategory: 'credit_exhausted',
      blockerReason: `Solde de crédits épuisé (${input.availableCredits.toFixed(2)} cr.). Exécution suspendue côté client.`,
      requiredUserAction: 'Rechargez vos crédits ou activez votre connecteur BYOM dans Paiements & Crédits pour relancer immédiatement.',
      penalizeAgent: false,
    };
    const blockedTask: DeskTaskStep = {
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      messageId: blockedMsgId,
      agentId: leadAgent.id,
      agentName: leadAgent.name,
      agentRole: leadAgent.roleTitle,
      order: thread.tasks.length + 1,
      title: `En attente de crédits : ${trimmedUserMsg.slice(0, 60) || 'Mission'}`,
      description: trimmedUserMsg,
      status: 'blocked',
      justification: 'Arrêt préventif : crédits utilisateur épuisés. Aucune pénalité appliquée à l’employé IA.',
      deliverable: 'L’agent est prêt à exécuter dès le rechargement du portefeuille ou l’activation d’une clé BYOM.',
      requiresApproval: false,
      approvalQuestion: null,
      horizon: input.horizonHint || 'day',
      verifiedByBoss: false,
      verifiedAt: null,
      bossFeedback: null,
      startedAt: now,
      completedAt: null,
      loggedMinutes: 0,
      delayMinutes: 0,
      blockerCategory: 'credit_exhausted',
      penalizeAgent: false,
      progressReport,
      deliverableFiles: [],
      createdAt: now,
      updatedAt: now,
    };
    const blockedMsg: DeskChatMessage = {
      id: blockedMsgId,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: leadAgent.id,
      senderName: leadAgent.name,
      senderRole: leadAgent.roleTitle,
      senderAvatarUrl: leadAgent.avatarConfig?.imageUrl || null,
      content: `Votre solde de crédits est actuellement épuisé (${input.availableCredits.toFixed(2)} cr.). J’ai enregistré votre directive sans erreur ni pénalité de performance : dès que vous rechargez ou activez votre clé BYOM, je produis les livrables immédiatement.`,
      attachments: [],
      taskIds: [blockedTask.id],
      modelUsed: null,
      createdAt: now,
    };
    thread.tasks.push(blockedTask);
    thread.messages.push(blockedMsg);
    thread.updatedAt = now;
    if (canUseSupabaseDesk(organizationId)) {
      const admin = getSupabaseAdmin()!;
      await admin.from('agent_desk_tasks').insert({
        id: blockedTask.id,
        organization_id: organizationId,
        thread_id: blockedTask.threadId,
        message_id: blockedTask.messageId,
        agent_id: blockedTask.agentId,
        agent_name: blockedTask.agentName,
        agent_role: blockedTask.agentRole || '',
        task_order: blockedTask.order,
        title: blockedTask.title,
        description: blockedTask.description,
        status: blockedTask.status,
        justification: blockedTask.justification,
        deliverable: serializeDeliverableWithMeta(blockedTask.deliverable, null, {
          startedAt: blockedTask.startedAt,
          loggedMinutes: 0,
          delayMinutes: 0,
          blockerCategory: 'credit_exhausted',
          penalizeAgent: false,
          progressReport,
        }),
        requires_approval: false,
        approval_question: null,
        horizon: blockedTask.horizon || null,
        verified_by_boss: false,
        verified_at: null,
        boss_feedback: null,
        created_at: blockedTask.createdAt,
        updated_at: blockedTask.updatedAt,
      });
      await persistThreadMessage(organizationId, blockedMsg);
    }
    return {
      userMsg,
      agentMessages: [blockedMsg],
      createdTasks: [blockedTask],
      updatedThread: thread,
    };
  }

  // Smart Model Delegation (Propositions 1, 2 & 3)
  const planRuntime = await adminPlatformStore
    .getOrganizationPlanRuntime(organizationId)
    .catch(() => null);
  const isFreePlan = planRuntime
    ? planRuntime.planTier === 'free' && !planRuntime.microPassActive
    : false;
  const leadAgent = participants[0];

  if (isFreePlan) {
    await inspectDeskTurnAntiAbuse({
      organizationId,
      userId: input.userId,
      planTier: planRuntime?.planTier || 'free',
      interactionMode: thread.interactionMode,
      agentRole: leadAgent.roleTitle,
      messageText: trimmedUserMsg,
      attachmentChecksums: uploads.map((u) => ({
        filename: u.attachment.filename,
        sha256: u.sha256 || '',
        mimeType: u.attachment.mimeType,
      })),
    }).catch(() => undefined);
  }

  const smartDecision = detectSmartDelegationIntent({
    message: trimmedUserMsg,
    agent: leadAgent,
    interactionMode: thread.interactionMode,
    isFreePlan,
    hasAttachments: uploads.length > 0,
  });

  // Proposition 3 (Forfait Payant + Code complexe sur agent non-développeur -> Consentement Just-In-Time)
  if (smartDecision.action === 'paid_code_consent_proposal') {
    const proposalMsg: DeskChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: leadAgent.id,
      senderName: leadAgent.name,
      senderRole: leadAgent.roleTitle,
      senderAvatarUrl: leadAgent.avatarConfig?.imageUrl || null,
      content: smartDecision.confirmationQuestion,
      attachments: [],
      deliverableFiles: [],
      smartDelegation: {
        kind: 'code_execution',
        status: 'proposal',
        isFreePlan: false,
        title: smartDecision.title,
        creditCost: smartDecision.creditCost,
        delegatedAgentName: smartDecision.delegatedAgentName,
        delegatedAgentRole: smartDecision.delegatedAgentRole,
        delegatedPrompt: trimmedUserMsg,
        confirmationQuestion: smartDecision.confirmationQuestion,
      },
      taskIds: [],
      modelUsed: null,
      createdAt: new Date().toISOString(),
    };
    thread.messages.push(proposalMsg);
    thread.updatedAt = proposalMsg.createdAt;
    await persistThreadMessage(organizationId, proposalMsg);
    if (canUseSupabaseDesk(organizationId)) {
      const admin = getSupabaseAdmin()!;
      await admin
        .from('agent_desk_threads')
        .update({ updated_at: thread.updatedAt })
        .eq('organization_id', organizationId)
        .eq('id', thread.id);
    }
    return {
      userMsg,
      agentMessages: [proposalMsg],
      createdTasks: [],
      updatedThread: thread,
    };
  }

  // Proposition 2 (Forfait Gratuit + Demande d'image/schéma -> SVG gratuit Option A + bouton HD Option B)
  if (smartDecision.action === 'free_svg_with_hd_option') {
    const svgOut = await generatePedagogicalSvgWithAi({
      organizationId,
      userId: input.userId,
      agentId: leadAgent.id,
      agentName: leadAgent.name,
      agentRole: leadAgent.roleTitle,
      topicPrompt: trimmedUserMsg,
      subjectContext: leadAgent.roleTitle,
      language: input.language,
    });
    const svgMsg: DeskChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: leadAgent.id,
      senderName: leadAgent.name,
      senderRole: leadAgent.roleTitle,
      senderAvatarUrl: leadAgent.avatarConfig?.imageUrl || null,
      content: svgOut.explanation,
      attachments: [],
      deliverableFiles: [],
      smartDelegation: {
        kind: 'svg_pedagogical',
        status: 'free_svg_provided',
        isFreePlan: true,
        title: smartDecision.title,
        creditCost: HD_IMAGE_CREDIT_COST,
        delegatedAgentName: 'Studio Graphique IA',
        delegatedAgentRole: 'Illustration & Design HD',
        delegatedPrompt: trimmedUserMsg,
        svgMarkup: svgOut.svgMarkup,
        hdAvailable: true,
        hdRequested: false,
        openFashionAtelier: smartDecision.openFashionAtelier,
        fashionAtelierTab: smartDecision.fashionAtelierTab,
      },
      taskIds: [],
      modelUsed: svgOut.modelUsed,
      createdAt: new Date().toISOString(),
    };
    thread.messages.push(svgMsg);
    thread.updatedAt = svgMsg.createdAt;
    await persistThreadMessage(organizationId, svgMsg);
    if (canUseSupabaseDesk(organizationId)) {
      const admin = getSupabaseAdmin()!;
      await admin
        .from('agent_desk_threads')
        .update({ updated_at: thread.updatedAt })
        .eq('organization_id', organizationId)
        .eq('id', thread.id);
    }
    return {
      userMsg,
      agentMessages: [svgMsg],
      createdTasks: [],
      updatedThread: thread,
    };
  }

  // Proposition 1 (Forfait Payant + Demande d'image/schéma -> Coopération d'équipe invisible Studio Graphique IA)
  if (smartDecision.action === 'paid_auto_delegate_image') {
    const hdRes = await executeHdImageDelegation({
      organizationId,
      prompt: trimmedUserMsg,
      title: smartDecision.title,
      availableCredits: input.availableCredits,
      requestedByAgentName: leadAgent.name,
      isFreePlan: false,
    });

    if (hdRes.ok) {
      const delegatedMsg: DeskChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId: thread.id,
        senderType: 'agent',
        senderAgentId: leadAgent.id,
        senderName: leadAgent.name,
        senderRole: leadAgent.roleTitle,
        senderAvatarUrl: leadAgent.avatarConfig?.imageUrl || null,
        content: `Excellente idée ! Pour vous offrir un rendu visuel optimal sur « ${smartDecision.title} », j’ai immédiatement mobilisé notre Studio Graphique IA en coulisses (${HD_IMAGE_CREDIT_COST} crédits). Voici le visuel HD prêt à consulter et télécharger ci-dessous.`,
        attachments: [],
        deliverableFiles: [hdRes.file],
        smartDelegation: hdRes.smartDelegation,
        taskIds: [],
        modelUsed: 'Studio Graphique IA',
        createdAt: new Date().toISOString(),
      };
      thread.messages.push(delegatedMsg);
      thread.updatedAt = delegatedMsg.createdAt;
      await persistThreadMessage(organizationId, delegatedMsg);
      if (canUseSupabaseDesk(organizationId)) {
        const admin = getSupabaseAdmin()!;
        await admin
          .from('agent_desk_threads')
          .update({ updated_at: thread.updatedAt })
          .eq('organization_id', organizationId)
          .eq('id', thread.id);
      }
      return {
        userMsg,
        agentMessages: [delegatedMsg],
        createdTasks: [],
        updatedThread: thread,
      };
    }

    // Crédits insuffisants pour l'image HD : repli bienveillant vers un schéma SVG gratuit + notice claire
    const svgFallback = await generatePedagogicalSvgWithAi({
      organizationId,
      userId: input.userId,
      agentId: leadAgent.id,
      agentName: leadAgent.name,
      agentRole: leadAgent.roleTitle,
      topicPrompt: trimmedUserMsg,
      subjectContext: leadAgent.roleTitle,
      language: input.language,
    });
    const fallbackMsg: DeskChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: leadAgent.id,
      senderName: leadAgent.name,
      senderRole: leadAgent.roleTitle,
      senderAvatarUrl: leadAgent.avatarConfig?.imageUrl || null,
      content: `${svgFallback.explanation}\n\nℹ️ ${hdRes.message}`,
      attachments: [],
      deliverableFiles: [],
      smartDelegation: {
        kind: 'svg_pedagogical',
        status: 'free_svg_provided',
        isFreePlan: false,
        title: smartDecision.title,
        creditCost: HD_IMAGE_CREDIT_COST,
        delegatedAgentName: 'Studio Graphique IA',
        delegatedAgentRole: 'Illustration & Design HD',
        delegatedPrompt: trimmedUserMsg,
        svgMarkup: svgFallback.svgMarkup,
        hdAvailable: true,
        hdRequested: false,
        insufficientCreditsNotice: hdRes.message,
      },
      taskIds: [],
      modelUsed: svgFallback.modelUsed,
      createdAt: new Date().toISOString(),
    };
    thread.messages.push(fallbackMsg);
    thread.updatedAt = fallbackMsg.createdAt;
    await persistThreadMessage(organizationId, fallbackMsg);
    return {
      userMsg,
      agentMessages: [fallbackMsg],
      createdTasks: [],
      updatedThread: thread,
    };
  }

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

  const phase46State = await phase46Repo
    .getState(organizationId)
    .catch(() => ({ cmsConnections: [], devices: [], artifacts: [], softwareActions: [], handoffs: [] }));
  const orgCmsConnections = phase46State.cmsConnections || [];
  const orgDevices = phase46State.devices || [];

  const participantContexts: string[] = [];
  for (const ag of participants) {
    const sched = schedules.find((s) => s.agentId === ag.id);
    const goals = await getOrSeedGoalsForAgent(organizationId, ag);
    const activeMemoryDigest = await getAgentContextualMemoryDigest(
      organizationId,
      ag.id,
      trimmedUserMsg,
    );
    const scheduleLine = sched
      ? `${sched.workDays.join(', ')} de ${sched.startTime} à ${sched.endTime} (${sched.timezone})`
      : 'Horaires standards 09:00-18:00';
    const goalsText = goals
      .slice(0, 6)
      .map((gItem) => `  • [${gItem.horizon.toUpperCase()} · ${gItem.progressPercent}% · ${gItem.status}] (id=${gItem.id}) ${gItem.title}`)
      .join('\n');

    const agentSites = orgCmsConnections.filter(
      (c) => c.assignedAgentId === ag.id || !c.assignedAgentId,
    );
    const sitesText =
      agentSites.length > 0
        ? agentSites
            .map(
              (c) =>
                `  • connectionId="${c.id}" | Site="${c.label}" (${c.provider}, ${c.siteUrl}) | Statut=${c.status} | Mode=${c.autonomyLevel || 'assistant'}`,
            )
            .join('\n')
        : '  (Aucun site CMS relié à cet employé)';

    const agentDevices = orgDevices.filter(
      (d) => d.assignedAgentId === ag.id || !d.assignedAgentId,
    );
    const devicesText =
      agentDevices.length > 0
        ? agentDevices.map((d) => `  • Appareil="${d.deviceName}" (${d.platform}) | Mode=${d.autonomyMode || 'assistant'}`).join('\n')
        : '  (Aucun PC / Téléphone relié)';

    const rp = ag.roleProfile || ag.agentOsMemory?.roleProfile;
    const specCtxEntries = Object.entries(rp?.specificContext || {}).filter(
      ([, val]) => typeof val === 'string' && val.trim().length > 0,
    );
    const customNeedLines = (rp?.customNeeds || []).filter((n) => n.label.trim() && n.value.trim());
    const tocLines = (rp?.tocSyllabi || []).slice(0, 3).map(
      (t) => `${t.title}${t.subject ? ` (${t.subject})` : ''} : ${t.chapters.slice(0, 6).join(' | ')}`,
    );

    participantContexts.push(
      [
        `=== EMPLOYÉ ID=${ag.id} ===`,
        `Nom : ${ag.name}`,
        `Poste : ${ag.roleTitle} | Département : ${ag.department}`,
        `Mission : ${ag.missionSummary}`,
        `Pays / Contexte : ${rp?.interventionCountry || 'International'} | Autonomie : ${ag.autonomyLevel}/5 | Plafond risque : ${ag.riskCeiling}`,
        `Heures de travail : ${scheduleLine}`,
        rp?.expertSystemPrompt ? `ADN Rôle & Posture Expert :\n${rp.expertSystemPrompt.slice(0, 8000)}` : '',
        specCtxEntries.length > 0
          ? `Paramètres métier du poste : ${specCtxEntries.map(([k, v]) => `${k}=${v}`).join(' | ')}`
          : '',
        customNeedLines.length > 0
          ? `Besoins spécifiques : ${customNeedLines.map((n) => `${n.label}: ${n.value}`).join(' | ')}`
          : '',
        rp?.userInstructions ? `Consignes permanentes : ${rp.userInstructions}` : '',
        tocLines.length > 0 ? `Sommaires & Programmes indexés : ${tocLines.join(' ; ')}` : '',
        ag.agentOsMemory?.facts?.length ? `Mémoire métier : ${ag.agentOsMemory.facts.slice(0, 6).join(' ; ')}` : '',
        activeMemoryDigest ? `${activeMemoryDigest}` : '',
        `Sites Web / Outils CMS reliés :\n${sitesText}`,
        `Appareils (PC / Tél) reliés :\n${devicesText}`,
        `Objectifs (Jour/Semaine/Mois/Année) :\n${goalsText}`,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  const participantsContext = participantContexts.join('\n\n');
  const attachmentParts = uploads.flatMap((u) => u.geminiParts);

  const hasCommercialHunterParticipant =
    thread.interactionMode !== 'tutor_pedagogical' &&
    thread.interactionMode !== 'teacher_assistant' &&
    thread.interactionMode !== 'specialist_regulated' &&
    participants.some((p) =>
      /\b(chasseur|revenue hunter|commercial|vente|marketing|growth|community|communication|publicit|business)/i.test(
        `${p.professionId || ''} ${p.roleTitle} ${p.department}`,
      ),
    );

  let hunterDirectives = '';
  if (hasCommercialHunterParticipant) {
    const userDeclinedPaidAds =
      /\b(non|pas\s+de|sans|aucune|stop|pas\s+maintenant)\b[^.!?\n]{0,40}\b(pub|publicit[eé]|annonce|whatsads|budget\s+pub|sponsoris[eé])\b/i.test(
        trimmedUserMsg,
      );
    if (userDeclinedPaidAds) {
      await recordWhatsAdsObjectionAndPivot({
        organizationId,
        userId: input.userId || 'system',
        topic: 'Proposition pub dans le chat',
        reason: trimmedUserMsg.slice(0, 180),
      }).catch(() => null);
    }

    const hunterState = await getRevenueHunterState(organizationId).catch(() => null);
    const prof = hunterState?.profile;
    const activeObjections = (prof?.objections || [])
      .filter((o) => o.status === 'active_pivot')
      .slice(0, 3)
      .map((o) => `${o.topic} (refusé: ${o.reason} ; relance si: ${o.relanceCondition})`)
      .join(' | ');

    hunterDirectives = [
      'POSTURE CHASSEUR DE CLIENTS ULTRA-REDOUTABLE :',
      '- Tu analyses en permanence : (1) les difficultés/blocages de l’entreprise (baisse des ventes, stock dormant, devis non signés), (2) les faiblesses des concurrents, (3) les clients prêts à acheter autour de l’entreprise.',
      '- Tu ne te contentes jamais de théorie : tu fournis des angles d’attaque concrets, des messages d’approche prêts à envoyer et, quand une annonce ciblée est pertinente, une accroche publicitaire prête pour WhatsAds.',
      '- RÈGLE D’OBSTINATION INTELLIGENTE : Même si le patron dit « non, pas de pub », tu RESPECTES son refus sur la pub payante MAIS TU NE T’ARRÊTES JAMAIS DE CHASSER. Tu pivotes immédiatement vers 3 actions gratuites à 0 FCFA (relance WhatsApp directe, réactivation d’anciens clients, groupes locaux, parrainage) et tu restes en veille pour lui signaler tout nouveau déclencheur fort (mouvement concurrent, pic de demande).',
      prof?.companyOfferSummary ? `ADN Offre Chasseur : ${prof.companyOfferSummary} | Cible : ${prof.idealCustomerProfile}` : '',
      prof?.businessPainPoints?.length ? `Difficultés d’entreprise surveillées : ${prof.businessPainPoints.slice(0, 3).join(' ; ')}` : '',
      activeObjections ? `Objections pub actives à respecter (utiliser Plan B 0 FCFA) : ${activeObjections}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const absenceDirectives = await buildActiveAbsencePromptDirectives(
    organizationId,
    participants[0]?.id || null,
  ).catch(() => '');

  const isPureNonCommercialThread =
    thread.interactionMode === 'tutor_pedagogical' ||
    thread.interactionMode === 'teacher_assistant' ||
    thread.interactionMode === 'specialist_regulated';

  const vitrineNeedKeywords =
    /\b(vitrine|boutique|catalogue|vendre|vente|clients?|commandes?|commerce|artisan|prestation|service\s+local|cours\s+payants|pâtiss|coutur|coiff|répar|menuis|bijou|lancer\s+mon\s+activit[eé]|whatsapp\s+business|whatsads)\b/i.test(
      `${trimmedUserMsg} ${participantsContext}`,
    );

  const vitrineLocaleDirectives =
    !isPureNonCommercialThread || vitrineNeedKeywords
      ? [
          'VITRINE LOCALE WHATSADS & ANALYSE DES BESOINS (ENTREPRISE OU PARTICULIER) :',
          '- Analyse toujours le besoin réel de l’utilisateur (entreprise ou particulier indépendant/créateur/artisan) : activité, produits/services à vendre, ville/pays, clientèle visée et freins commerciaux.',
          '- Si l’utilisateur cherche à vendre localement, trouver des clients proches, présenter un catalogue/tarifs ou transformer une création/un livrable en offre commerciale, propose-lui concrètement d’activer ou d’alimenter sa **Vitrine Locale** (accessible via le bouton « Vitrine Locale » dans le chat ou « Publier sur ma Vitrine Locale » sous ta réponse) avec une fiche claire : nom d’offre, accroche, prix indicatif et appel à l’action WhatsApp.',
          '- Ne force jamais cette suggestion sur des échanges purement scolaires, juridiques ou internes sans besoin de vente/visibilité locale.',
        ].join('\n')
      : '';

  // Deduplicated role-specific pre-delivery QA checklists (1 per distinct job family)
  const seenQaFamilies = new Set<string>();
  const roleQaDirectives = participants
    .map((ag) => {
      const qa = getRoleQaChecklist(ag.roleTitle, ag.department);
      if (seenQaFamilies.has(qa.family)) return '';
      seenQaFamilies.add(qa.family);
      return formatRoleQaChecklistPrompt(ag.roleTitle, ag.department);
    })
    .filter(Boolean)
    .join('\n\n');

  const systemInstruction = [
    buildModeDirectives(thread.interactionMode),
    absenceDirectives,
    hunterDirectives,
    vitrineLocaleDirectives,
    roleQaDirectives,
    'EXCELLENCE PROFESSIONNELLE & ÉCONOMIE DE COÛTS :',
    '- Quel que soit ton secteur d’activité, propose toujours des solutions créatives, uniques, rapides et de niveau professionnel supérieur.',
    '- Veille à économiser les coûts, ressources et budgets pour le patron (options optimisées, solutions sobres et rentables), SANS jamais réduire ton effort ni baisser la qualité d’exécution.',
    thread.type === 'meeting'
      ? `MODE RÉUNION DE GROUPE ("${thread.title}" — Sujet : ${thread.topic || 'Coordination'}).\nChaque employé participant pertinent répond tour à tour dans 'agentTurns' (1 à ${participants.length} interventions), en réagissant au patron ET aux collègues, et en tenant compte de la MÉMOIRE ACTIVE.`
      : `MODE CONVERSATION INDIVIDUELLE (1-à-1) avec ${participants[0].name}. Génère exactement 1 intervention dans 'agentTurns' avec agentId="${participants[0].id}".`,
    `LANGUE DE RÉPONSE OBLIGATOIRE : "${detectedInputLang}" (réponds STRICTEMENT dans la langue utilisée par le patron à l'écrit${uploads.some((u) => u.attachment.category === 'audio') ? ', ou dans la langue exacte parlée dans le mémo vocal/audio envoyé' : ''}). Si le patron écrit en Fon, Yoruba, Wolof, Haoussa, Igbo, Dioula, Lingala, Swahili, Arabe, Anglais, Chinois ou toute autre langue, rédige ton message ET les champs de tâches dans cette langue exacte.`,
    'RÈGLE STRICTE SUR LES TÂCHES, LIVRABLES TÉLÉCHARGEABLES & CONTEXTE :',
    '- Pour chaque demande nécessitant un travail structuré, crée 1 à 3 tâches ordonnées (`tasks`) avec `title`, `description`, `status` (`completed`, `in_progress`, `awaiting_approval`, `blocked`), `justification`, `deliverable` complet, `estimatedMinutes` (entier réaliste ex: 20), et `dueHours` (délai SLA en heures ex: 4).',
    '- Dès qu’un livrable tangible est produit (rapport, devis, tableau comparatif, présentation, contrat, visuel, code), renseigne `deliverableSpec` (`format`: `pdf`|`docx`|`xlsx`|`pptx`|`png`|`zip`, `title`, `summary`, `sections`, `headers`, `rows`, `slides`, `codeFiles`, `visualPrompt`) afin que l’Usine à Livrables génère automatiquement le fichier réel téléchargeable.',
    '- Renseigne `needsLinkKind` (`none`, `site`, `device`, ou `both`) uniquement si la tâche nécessite réellement que l’utilisateur connecte un site web/CMS ou un PC/téléphone non encore relié.',
    '- Si le patron demande d’agir sur un de ses SITES CONNECTÉS et qu’un `connectionId` existe, renseigne `siteAction` sur la tâche correspondante.',
    '- Si tu as avancé sur un objectif Jour/Semaine/Mois/Année listé, indique sa mise à jour dans `goalUpdates`.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const promptBody = [
    `CONTEXTE DES PARTICIPANTS :\n${participantsContext}`,
    recentTasksSummary ? `TÂCHES RÉCENTES DU TABLEAU DE SUIVI :\n${recentTasksSummary}` : '',
    `HISTORIQUE RÉCENT DU CHAT :\n${historyText}`,
    input.horizonHint ? `Horizon ciblé pour cette instruction : ${input.horizonHint.toUpperCase()}` : '',
    `NOUVEAU MESSAGE DU ${thread.interactionMode === 'tutor_pedagogical' ? 'ÉLÈVE' : 'PATRON'} :\n${trimmedUserMsg || '(Pièces jointes envoyées pour analyse)'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  // Standalone direct questions without attachments or ambiguous follow-up pronouns benefit from 0-credit cache
  const isAmbiguousFollowUp =
    /^(et |mais |oui|non|ok|pourquoi|comment|precise|detaille|continue|recommence|celui|celle|ca|cela|\?)/i.test(
      trimmedUserMsg,
    );
  const deskCachePrompt =
    uploads.length === 0 &&
    thread.type === 'direct' &&
    trimmedUserMsg.length >= 14 &&
    !isAmbiguousFollowUp
      ? `${thread.interactionMode || 'direct'} | ${input.horizonHint || 'default'} | ${detectedInputLang} | ${trimmedUserMsg}`
      : undefined;

  const aiResult = await generateUnifiedAiTextOrJson({
    organizationId,
    userId: input.userId,
    agentId: participants[0]?.id,
    agentName: participants[0]?.name,
    agentRole: participants[0]?.roleTitle,
    agentDepartment: participants[0]?.department,
    roleDomain: resolveAiRoleDomain(participants[0]?.roleTitle, participants[0]?.department),
    includeOrgMemory: true,
    bypassCache: !deskCachePrompt,
    cachePrompt: deskCachePrompt,
    preference: participants[0]?.roleProfile?.aiModelPreference,
    prompt: promptBody,
    contentsParts: [...attachmentParts, { text: promptBody }],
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
                    estimatedMinutes: { type: Type.INTEGER },
                    dueHours: { type: Type.INTEGER },
                    needsLinkKind: { type: Type.STRING },
                    deliverableSpec: {
                      type: Type.OBJECT,
                      properties: {
                        format: { type: Type.STRING },
                        title: { type: Type.STRING },
                        summary: { type: Type.STRING },
                        visualPrompt: { type: Type.STRING },
                        headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                        rows: {
                          type: Type.ARRAY,
                          items: { type: Type.ARRAY, items: { type: Type.STRING } },
                        },
                        sections: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              heading: { type: Type.STRING },
                              body: { type: Type.STRING },
                            },
                          },
                        },
                        slides: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              title: { type: Type.STRING },
                              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                            },
                          },
                        },
                        codeFiles: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              path: { type: Type.STRING },
                              language: { type: Type.STRING },
                              content: { type: Type.STRING },
                            },
                          },
                        },
                      },
                    },
                    siteAction: {
                      type: Type.OBJECT,
                      properties: {
                        connectionId: { type: Type.STRING },
                        actionType: { type: Type.STRING },
                        title: { type: Type.STRING },
                        contentHtml: { type: Type.STRING },
                        publishMode: { type: Type.STRING },
                        impactSummary: { type: Type.STRING },
                      },
                    },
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
    operationLabel: 'Bureau IA — Mission & Discussion',
  });

  const parsed = parseJsonSafely<{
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
        estimatedMinutes?: number;
        dueHours?: number;
        needsLinkKind?: string;
        deliverableSpec?: DeliverableBlueprintInput;
        siteAction?: {
          connectionId: string;
          actionType?: string;
          title?: string;
          contentHtml?: string;
          publishMode?: string;
          impactSummary?: string;
        };
      }[];
    }[];
    goalUpdates?: {
      agentId: string;
      goalId: string;
      progressPercent: number;
      note?: string;
    }[];
  }>(aiResult.text, {});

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
    const executionNotes: string[] = [];
    const msgDeliverableFiles: DeskDeliverableFile[] = [];

    for (const rawTask of turn.tasks || []) {
      let normalizedStatus: DeskTaskStatus =
        rawTask.requiresApproval || rawTask.status === 'awaiting_approval'
          ? 'awaiting_approval'
          : rawTask.status === 'in_progress'
            ? 'in_progress'
            : rawTask.status === 'planned'
              ? 'planned'
              : rawTask.status === 'blocked'
                ? 'blocked'
                : 'completed';
      let requiresApproval = normalizedStatus === 'awaiting_approval' || Boolean(rawTask.requiresApproval);
      let approvalQuestion = rawTask.approvalQuestion || null;
      let builtSiteAction: DeskTaskSiteAction | null = null;

      if (rawTask.siteAction?.connectionId) {
        const matchedConn = orgCmsConnections.find((c) => c.id === rawTask.siteAction!.connectionId);
        if (matchedConn) {
          const requestedPublishMode = rawTask.siteAction.publishMode === 'publish' ? 'publish' : 'draft';
          const actionTypeRaw = String(rawTask.siteAction.actionType || '');
          const actionType: DeskTaskSiteAction['actionType'] =
            actionTypeRaw === 'publish_post' ||
            actionTypeRaw === 'create_draft' ||
            actionTypeRaw === 'update_catalog' ||
            actionTypeRaw === 'sync_webhook' ||
            actionTypeRaw === 'github_commit'
              ? actionTypeRaw
              : requestedPublishMode === 'publish'
                ? 'publish_post'
                : 'create_draft';

          builtSiteAction = {
            connectionId: matchedConn.id,
            connectionLabel: matchedConn.label,
            provider: matchedConn.provider,
            actionType,
            title: (rawTask.siteAction.title || rawTask.title || 'Mise à jour site').slice(0, 180),
            contentHtml: rawTask.siteAction.contentHtml || `<p>${rawTask.deliverable || rawTask.description || ''}</p>`,
            publishMode: requestedPublishMode,
            impactSummary:
              rawTask.siteAction.impactSummary ||
              `Action ${actionType} (${requestedPublishMode === 'publish' ? 'publication directe' : 'brouillon'}) sur ${matchedConn.label}.`,
            executionStatus: 'pending_approval',
          };

          if (matchedConn.autonomyLevel === 'autopilot') {
            const secretToken = await phase46Repo.getCmsSecretToken(organizationId, matchedConn.id);
            const execRes = await executeCmsAction({
              provider: matchedConn.provider,
              siteUrl: matchedConn.siteUrl,
              username: matchedConn.username,
              secretToken,
              actionType: builtSiteAction.actionType,
              title: builtSiteAction.title,
              contentHtml: builtSiteAction.contentHtml,
              publishMode: builtSiteAction.publishMode,
            });
            if (execRes.ok) {
              builtSiteAction.executionStatus = 'executed';
              builtSiteAction.remoteResourceId = execRes.remoteResourceId || null;
              builtSiteAction.remoteUrl = execRes.remoteUrl || null;
              builtSiteAction.executedAt = new Date().toISOString();
              normalizedStatus = 'completed';
              requiresApproval = false;
              executionNotes.push(
                `Exécution Autopilot effectuée sur « ${matchedConn.label} »${execRes.remoteUrl ? ` : ${execRes.remoteUrl}` : ''}.`,
              );
            } else {
              builtSiteAction.executionStatus = 'failed';
              builtSiteAction.error = execRes.error || 'Échec de connexion au site.';
              normalizedStatus = 'awaiting_approval';
              requiresApproval = true;
              approvalQuestion = `L’envoi automatique vers « ${matchedConn.label} » a échoué (${builtSiteAction.error}). Souhaitez-vous réessayer après vérification ?`;
            }
          } else {
            normalizedStatus = 'awaiting_approval';
            requiresApproval = true;
            approvalQuestion =
              approvalQuestion ||
              `Aperçu prêt pour « ${matchedConn.label} » (${builtSiteAction.publishMode === 'publish' ? 'publication directe' : 'brouillon'}). Confirmez-vous l’envoi sur votre site ?`;
          }
        }
      }

      const validHorizon: WorkHorizon | null =
        rawTask.horizon === 'day' ||
        rawTask.horizon === 'week' ||
        rawTask.horizon === 'month' ||
        rawTask.horizon === 'year'
          ? rawTask.horizon
          : input.horizonHint || null;

      // Usine à Livrables Directement Téléchargeables : produit de vrais fichiers (.pdf, .docx, .xlsx, .pptx, .png, .zip)
      const taskDeliverableFiles: DeskDeliverableFile[] = [];
      const deliverableText = (rawTask.deliverable || '').trim();
      const shouldProduceFile =
        (normalizedStatus === 'completed' || normalizedStatus === 'awaiting_approval') &&
        (Boolean(rawTask.deliverableSpec) ||
          deliverableText.length >= 90 ||
          /(rapport|devis|tableau|excel|xlsx|présentation|pptx|contrat|script|code|zip|visuel|affiche|logo|pdf|word|docx)/i.test(
            `${trimmedUserMsg} ${rawTask.title} ${deliverableText}`,
          ));

      if (shouldProduceFile) {
        const requestedFmt = rawTask.deliverableSpec?.format as DeskDeliverableFormat | undefined;
        const formats =
          requestedFmt && ['pdf', 'docx', 'xlsx', 'pptx', 'png', 'zip'].includes(requestedFmt)
            ? [requestedFmt]
            : inferRequestedDeliverableFormats(trimmedUserMsg, `${rawTask.title} ${deliverableText}`);

        const builtFiles = await Promise.all(
          formats.map((fmt) =>
            buildDeliverableArtifact({
              organizationId,
              agentName: matchedAgent.name,
              agentRole: matchedAgent.roleTitle,
              spec: {
                format: fmt,
                title: rawTask.deliverableSpec?.title || rawTask.title || 'Livrable',
                summary: rawTask.deliverableSpec?.summary || deliverableText,
                sections:
                  rawTask.deliverableSpec?.sections && rawTask.deliverableSpec.sections.length > 0
                    ? rawTask.deliverableSpec.sections
                    : [
                        { heading: 'Synthèse & Résultat', body: deliverableText || rawTask.description },
                        { heading: 'Justification Méthode', body: rawTask.justification || 'Exécution optimisée.' },
                      ],
                headers: rawTask.deliverableSpec?.headers,
                rows: rawTask.deliverableSpec?.rows,
                slides: rawTask.deliverableSpec?.slides,
                codeFiles: rawTask.deliverableSpec?.codeFiles,
                visualPrompt: rawTask.deliverableSpec?.visualPrompt,
              },
            }).catch(() => null),
          ),
        );
        for (const bf of builtFiles) {
          if (bf) {
            taskDeliverableFiles.push(bf);
            msgDeliverableFiles.push(bf);
          }
        }
      }

      const dueHours = Math.max(1, Math.min(168, Number(rawTask.dueHours) || 8));
      const dueAt = new Date(Date.now() + dueHours * 3600_000).toISOString();
      const loggedMinutes = Math.max(
        5,
        Math.min(480, Number(rawTask.estimatedMinutes) || (normalizedStatus === 'completed' ? 25 : 15)),
      );
      const progressReport: DeskTaskProgressReport = {
        accomplished:
          normalizedStatus === 'completed'
            ? rawTask.deliverable?.slice(0, 200) || 'Livrable produit et prêt à vérifier.'
            : rawTask.description?.slice(0, 180) || 'Étape initialisée selon la directive.',
        ongoingPercent: normalizedStatus === 'completed' ? 100 : normalizedStatus === 'awaiting_approval' ? 85 : 40,
        blockerCategory: normalizedStatus === 'awaiting_approval' ? 'human_approval' : null,
        blockerReason: normalizedStatus === 'awaiting_approval' ? approvalQuestion : null,
        penalizeAgent: true,
      };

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
        requiresApproval,
        approvalQuestion,
        horizon: validHorizon,
        verifiedByBoss: false,
        verifiedAt: null,
        bossFeedback: null,
        siteAction: builtSiteAction,
        dueAt,
        startedAt: turnNow,
        completedAt: normalizedStatus === 'completed' ? turnNow : null,
        loggedMinutes,
        delayMinutes: 0,
        blockerCategory: progressReport.blockerCategory,
        penalizeAgent: true,
        progressReport,
        deliverableFiles: taskDeliverableFiles,
        createdAt: turnNow,
        updatedAt: turnNow,
      };
      thread.tasks.push(taskObj);
      createdTasks.push(taskObj);
      turnTaskIds.push(taskObj.id);

      if (normalizedStatus === 'completed' && deliverableText.length > 40) {
        await recordEnterpriseMemoryEntry({
          organizationId,
          sourceType: 'task_outcome',
          sourceId: taskObj.id,
          title: `${matchedAgent.name} — ${taskObj.title}`,
          content: deliverableText,
          tags: [matchedAgent.department || '', matchedAgent.roleTitle || ''],
          allowedAgentIds: thread.type === 'meeting' ? thread.participantAgentIds : [],
          createdBy: matchedAgent.name,
        }).catch(() => undefined);
      }
    }

    const baseReply = (turn.reply || '').trim() || 'Compte rendu mis à jour dans le tableau de suivi.';
    const combinedReply =
      executionNotes.length > 0 ? `${baseReply}\n\n${executionNotes.join('\n')}` : baseReply;
    const finalReply = isFreePlan
      ? await embedFreeTierWatermark(combinedReply, organizationId).catch(() => combinedReply)
      : combinedReply;

    const contextualLink = detectContextualLinkPrompt({
      userMessage: trimmedUserMsg,
      tasks: turn.tasks || [],
      existingSitesCount: orgCmsConnections.filter((c) => c.assignedAgentId === matchedAgent.id || !c.assignedAgentId).length,
      existingDevicesCount: orgDevices.filter((d) => d.assignedAgentId === matchedAgent.id || !d.assignedAgentId).length,
      interactionMode: thread.interactionMode,
    });

    const agentMsg: DeskChatMessage = {
      id: msgId,
      threadId: thread.id,
      senderType: 'agent',
      senderAgentId: matchedAgent.id,
      senderName: matchedAgent.name,
      senderRole: matchedAgent.roleTitle,
      senderAvatarUrl: matchedAgent.avatarConfig?.imageUrl || null,
      content: finalReply,
      attachments: [],
      deliverableFiles: msgDeliverableFiles,
      linkPrompt: contextualLink,
      detectedLanguage: detectedInputLang,
      taskIds: turnTaskIds,
      modelUsed: aiResult.modelUsed,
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
          deliverable: serializeDeliverableWithMeta(t.deliverable, t.siteAction, {
            dueAt: t.dueAt,
            startedAt: t.startedAt,
            completedAt: t.completedAt,
            resumeAt: t.resumeAt,
            loggedMinutes: t.loggedMinutes,
            delayMinutes: t.delayMinutes,
            blockerCategory: t.blockerCategory,
            penalizeAgent: t.penalizeAgent,
            progressReport: t.progressReport,
            deliverableFiles: t.deliverableFiles,
          }),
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
    cacheHit: Boolean(aiResult.cacheHit),
  };
}

async function applySiteActionOnApproval(
  organizationId: string,
  task: DeskTaskStep,
): Promise<{ updatedSiteAction: DeskTaskSiteAction | null; executionNotice: string }> {
  if (!task.siteAction || task.siteAction.executionStatus === 'executed') {
    return { updatedSiteAction: task.siteAction || null, executionNotice: '' };
  }
  const state = await phase46Repo.getState(organizationId).catch(() => ({ cmsConnections: [] as any[] }));
  const conn = state.cmsConnections.find((c) => c.id === task.siteAction!.connectionId);
  if (!conn) {
    const failed: DeskTaskSiteAction = {
      ...task.siteAction,
      executionStatus: 'failed',
      error: 'Connecteur site introuvable ou révoqué.',
    };
    return {
      updatedSiteAction: failed,
      executionNotice: ' Attention : le connecteur du site est introuvable ou a été révoqué.',
    };
  }
  const secretToken = await phase46Repo.getCmsSecretToken(organizationId, conn.id);
  const execRes = await executeCmsAction({
    provider: conn.provider,
    siteUrl: conn.siteUrl,
    username: conn.username,
    secretToken,
    actionType: task.siteAction.actionType,
    title: task.siteAction.title,
    contentHtml: task.siteAction.contentHtml,
    publishMode: task.siteAction.publishMode,
  });
  const nextSiteAction: DeskTaskSiteAction = execRes.ok
    ? {
        ...task.siteAction,
        executionStatus: 'executed',
        remoteResourceId: execRes.remoteResourceId || null,
        remoteUrl: execRes.remoteUrl || null,
        executedAt: new Date().toISOString(),
        error: null,
      }
    : {
        ...task.siteAction,
        executionStatus: 'failed',
        error: execRes.error || 'Échec communication site.',
      };
  return {
    updatedSiteAction: nextSiteAction,
    executionNotice: execRes.ok
      ? ` Action exécutée en direct sur « ${conn.label} »${execRes.remoteUrl ? ` (${execRes.remoteUrl})` : ''}.`
      : ` Échec d’envoi sur « ${conn.label} » : ${nextSiteAction.error}.`,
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
      const preTask = mapTaskRow(taskRow);
      let nextSiteAction = preTask.siteAction || null;
      let executionNotice = '';
      if (input.decision !== 'reject' && preTask.siteAction?.executionStatus === 'pending_approval') {
        const applied = await applySiteActionOnApproval(input.organizationId, preTask);
        nextSiteAction = applied.updatedSiteAction;
        executionNotice = applied.executionNotice;
      }

      const siteFailed = nextSiteAction?.executionStatus === 'failed';
      const nextStatus: DeskTaskStatus =
        input.decision === 'reject' ? 'rejected' : siteFailed ? 'awaiting_approval' : 'completed';
      const verifiedByBoss = input.decision !== 'reject' && !siteFailed;
      const verifiedAt = verifiedByBoss ? now : null;
      const bossFeedback = input.feedback?.trim() ? input.feedback.trim() : taskRow.boss_feedback;

      const { data: updatedRow, error: updErr } = await admin
        .from('agent_desk_tasks')
        .update({
          status: nextStatus,
          verified_by_boss: verifiedByBoss,
          verified_at: verifiedAt,
          requires_approval: siteFailed,
          deliverable: serializeDeliverableWithMeta(preTask.deliverable, nextSiteAction, {
            dueAt: preTask.dueAt,
            startedAt: preTask.startedAt,
            completedAt: preTask.completedAt,
            resumeAt: preTask.resumeAt,
            loggedMinutes: preTask.loggedMinutes,
            delayMinutes: preTask.delayMinutes,
            blockerCategory: preTask.blockerCategory,
            penalizeAgent: preTask.penalizeAgent,
            progressReport: preTask.progressReport,
            deliverableFiles: preTask.deliverableFiles,
          }),
          boss_feedback: bossFeedback || null,
          updated_at: now,
        })
        .eq('organization_id', input.organizationId)
        .eq('id', input.taskId)
        .select('*')
        .single();

      if (updErr) throw new Error(updErr.message);
      const foundTask = mapTaskRow(updatedRow);

      if (verifiedByBoss && foundTask.deliverable && foundTask.deliverable.trim().length >= 30) {
        ingestDeliverableAsGoldStandard({
          organizationId: input.organizationId,
          deliverableTitle: foundTask.title,
          deliverableContent: foundTask.deliverable,
          agentId: foundTask.agentId,
          agentName: foundTask.agentName,
          taskId: foundTask.id,
          metadata: {
            tags: ['auto_approved_boss'],
            verifiedAt: now,
            bossFeedback: bossFeedback || null,
          },
        }).catch((err) => console.error('Grand RAG Gold Standard auto-ingest error:', err));
      }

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
        content: `${actionLabel}${executionNotice}${input.feedback?.trim() ? ` Commentaire : ${input.feedback.trim()}` : ''}`,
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

  let executionNotice = '';
  if (input.decision !== 'reject' && foundTask.siteAction?.executionStatus === 'pending_approval') {
    const applied = await applySiteActionOnApproval(input.organizationId, foundTask);
    foundTask.siteAction = applied.updatedSiteAction;
    executionNotice = applied.executionNotice;
  }

  const siteFailed = foundTask.siteAction?.executionStatus === 'failed';
  if (input.decision === 'verify' || input.decision === 'approve') {
    foundTask.status = siteFailed ? 'awaiting_approval' : 'completed';
    foundTask.verifiedByBoss = !siteFailed;
    foundTask.verifiedAt = siteFailed ? null : now;
    foundTask.requiresApproval = siteFailed;
  } else {
    foundTask.status = 'rejected';
    foundTask.requiresApproval = false;
  }

  if (input.feedback?.trim()) {
    foundTask.bossFeedback = input.feedback.trim();
  }
  foundTask.updatedAt = now;

  if ((input.decision === 'verify' || input.decision === 'approve') && foundTask.deliverable && foundTask.deliverable.trim().length >= 30) {
    ingestDeliverableAsGoldStandard({
      organizationId: input.organizationId,
      deliverableTitle: foundTask.title,
      deliverableContent: foundTask.deliverable,
      agentId: foundTask.agentId,
      agentName: foundTask.agentName,
      taskId: foundTask.id,
      metadata: {
        tags: ['auto_approved_boss'],
        verifiedAt: now,
        bossFeedback: foundTask.bossFeedback || null,
      },
    }).catch((err) => console.error('Grand RAG Gold Standard auto-ingest error:', err));
  }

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
    content: `${actionLabel}${executionNotice}${input.feedback?.trim() ? ` Commentaire : ${input.feedback.trim()}` : ''}`,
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

export async function rollbackDeskTaskSiteAction(input: {
  organizationId: string;
  taskId: string;
}): Promise<{ task: DeskTaskStep; thread: DeskChatThread; systemMessage: DeskChatMessage }> {
  const now = new Date().toISOString();
  const state = await phase46Repo.getState(input.organizationId).catch(() => ({ cmsConnections: [] as any[] }));

  const runRollback = async (task: DeskTaskStep): Promise<DeskTaskSiteAction> => {
    if (!task.siteAction || task.siteAction.executionStatus !== 'executed') {
      throw new Error('Aucune action site exécutée à annuler pour cette tâche.');
    }
    const conn = state.cmsConnections.find((c) => c.id === task.siteAction!.connectionId);
    if (!conn) {
      throw new Error('Le connecteur de ce site a été supprimé ou révoqué.');
    }
    const secretToken = await phase46Repo.getCmsSecretToken(input.organizationId, conn.id);
    const rbRes = await rollbackCmsAction({
      provider: conn.provider,
      siteUrl: conn.siteUrl,
      username: conn.username,
      secretToken,
      remoteResourceId: task.siteAction.remoteResourceId,
      title: task.siteAction.title,
    });
    if (!rbRes.ok) {
      throw new Error(rbRes.error || 'Échec du retour arrière sur le site.');
    }
    return {
      ...task.siteAction,
      executionStatus: 'rolled_back',
      rolledBackAt: now,
      error: null,
    };
  };

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    const { data: taskRow, error: fetchErr } = await admin
      .from('agent_desk_tasks')
      .select('*')
      .eq('organization_id', input.organizationId)
      .eq('id', input.taskId)
      .maybeSingle();

    if (!fetchErr && taskRow) {
      const preTask = mapTaskRow(taskRow);
      const nextSiteAction = await runRollback(preTask);
      const { data: updatedRow, error: updErr } = await admin
        .from('agent_desk_tasks')
        .update({
          deliverable: serializeDeliverableWithMeta(preTask.deliverable, nextSiteAction, {
            dueAt: preTask.dueAt,
            startedAt: preTask.startedAt,
            completedAt: preTask.completedAt,
            resumeAt: preTask.resumeAt,
            loggedMinutes: preTask.loggedMinutes,
            delayMinutes: preTask.delayMinutes,
            blockerCategory: preTask.blockerCategory,
            penalizeAgent: preTask.penalizeAgent,
            progressReport: preTask.progressReport,
            deliverableFiles: preTask.deliverableFiles,
          }),
          updated_at: now,
        })
        .eq('organization_id', input.organizationId)
        .eq('id', input.taskId)
        .select('*')
        .single();
      if (updErr) throw new Error(updErr.message);
      const foundTask = mapTaskRow(updatedRow);
      const sysMsg: DeskChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId: foundTask.threadId,
        senderType: 'system',
        senderAgentId: foundTask.agentId,
        senderName: 'Rollback Site Web',
        senderRole: 'Sécurité',
        senderAvatarUrl: null,
        content: `Retour arrière exécuté sur « ${nextSiteAction.connectionLabel} » pour « ${nextSiteAction.title} » (contenu dépublié / remis en brouillon).`,
        attachments: [],
        taskIds: [foundTask.id],
        modelUsed: null,
        createdAt: now,
      };
      await persistThreadMessage(input.organizationId, sysMsg);
      const hydratedThread = await getThreadById(input.organizationId, foundTask.threadId);
      if (!hydratedThread) throw new Error('Conversation introuvable.');
      return { task: foundTask, thread: hydratedThread, systemMessage: sysMsg };
    }
  }

  const store = getDeskStore();
  for (const thread of store.threads.values()) {
    if (thread.organizationId !== input.organizationId) continue;
    const match = thread.tasks.find((t) => t.id === input.taskId);
    if (match) {
      const nextSiteAction = await runRollback(match);
      match.siteAction = nextSiteAction;
      match.updatedAt = now;
      const sysMsg: DeskChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId: thread.id,
        senderType: 'system',
        senderAgentId: match.agentId,
        senderName: 'Rollback Site Web',
        senderRole: 'Sécurité',
        senderAvatarUrl: null,
        content: `Retour arrière exécuté sur « ${nextSiteAction.connectionLabel} » pour « ${nextSiteAction.title} » (contenu dépublié / remis en brouillon).`,
        attachments: [],
        taskIds: [match.id],
        modelUsed: null,
        createdAt: now,
      };
      thread.messages.push(sysMsg);
      thread.updatedAt = now;
      return { task: match, thread, systemMessage: sysMsg };
    }
  }
  throw new Error('Tâche introuvable.');
}

export async function postSiteAutopilotWelcomeToDesk(input: {
  organizationId: string;
  agent: AgentRecord;
  messageContent: string;
  taskTitle: string;
  taskDescription: string;
  taskJustification: string;
  createTask?: boolean;
}): Promise<DeskChatThread> {
  const thread = await ensureDirectThreadForAgent(input.organizationId, input.agent);
  const now = new Date().toISOString();
  const shouldCreateTask = input.createTask !== false;
  const taskId = `task-${crypto.randomUUID().slice(0, 8)}`;
  const msgId = `msg-${crypto.randomUUID().slice(0, 8)}`;

  const taskObj: DeskTaskStep | null = shouldCreateTask
    ? {
        id: taskId,
        threadId: thread.id,
        messageId: msgId,
        agentId: input.agent.id,
        agentName: input.agent.name,
        agentRole: input.agent.roleTitle,
        order: thread.tasks.length + 1,
        title: input.taskTitle,
        description: input.taskDescription,
        status: 'completed',
        justification: input.taskJustification,
        deliverable: input.messageContent,
        requiresApproval: false,
        approvalQuestion: null,
        horizon: 'day',
        verifiedByBoss: false,
        verifiedAt: null,
        bossFeedback: null,
        createdAt: now,
        updatedAt: now,
      }
    : null;

  const agentMsg: DeskChatMessage = {
    id: msgId,
    threadId: thread.id,
    senderType: 'agent',
    senderAgentId: input.agent.id,
    senderName: input.agent.name,
    senderRole: input.agent.roleTitle,
    senderAvatarUrl: input.agent.avatarConfig?.imageUrl || null,
    content: input.messageContent,
    attachments: [],
    taskIds: shouldCreateTask ? [taskId] : [],
    modelUsed: null,
    createdAt: now,
  };

  if (taskObj) {
    thread.tasks.push(taskObj);
  }
  thread.messages.push(agentMsg);
  thread.updatedAt = now;

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    if (taskObj) {
      const { error: taskErr } = await admin.from('agent_desk_tasks').insert({
        id: taskObj.id,
        organization_id: input.organizationId,
        thread_id: taskObj.threadId,
        message_id: taskObj.messageId,
        agent_id: taskObj.agentId,
        agent_name: taskObj.agentName,
        agent_role: taskObj.agentRole || '',
        task_order: taskObj.order,
        title: taskObj.title,
        description: taskObj.description,
        status: taskObj.status,
        justification: taskObj.justification,
        deliverable: taskObj.deliverable,
        requires_approval: taskObj.requiresApproval,
        approval_question: null,
        horizon: taskObj.horizon,
        verified_by_boss: false,
        verified_at: null,
        boss_feedback: null,
        created_at: taskObj.createdAt,
        updated_at: taskObj.updatedAt,
      });
      if (taskErr && !isMissingSchemaTableError(taskErr)) {
        throw new Error(taskErr.message);
      }
    }
    await persistThreadMessage(input.organizationId, agentMsg);
    await admin
      .from('agent_desk_threads')
      .update({ updated_at: now })
      .eq('organization_id', input.organizationId)
      .eq('id', thread.id);
  }

  return thread;
}

export async function purgeAgentFromDeskStore(organizationId: string, agentId: string): Promise<void> {
  const store = getDeskStore();
  store.goals.delete(goalKey(organizationId, agentId));

  for (const [threadId, thread] of store.threads.entries()) {
    if (thread.organizationId !== organizationId) continue;
    const isSoloForAgent =
      thread.participantAgentIds.includes(agentId) &&
      thread.participantAgentIds.filter((id) => id !== agentId).length === 0;
    if (isSoloForAgent) {
      store.threads.delete(threadId);
    } else if (thread.participantAgentIds.includes(agentId)) {
      thread.participantAgentIds = thread.participantAgentIds.filter((id) => id !== agentId);
      thread.tasks = thread.tasks.filter((t) => t.agentId !== agentId);
      thread.messages = thread.messages.filter((m) => m.senderAgentId !== agentId);
    }
  }

  if (canUseSupabaseDesk(organizationId)) {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    await admin
      .from('agent_desk_tasks')
      .delete()
      .eq('organization_id', organizationId)
      .eq('agent_id', agentId)
      .then(() => undefined, () => undefined);
    await admin
      .from('agent_desk_goals')
      .delete()
      .eq('organization_id', organizationId)
      .eq('agent_id', agentId)
      .then(() => undefined, () => undefined);
    const { data: threads } = await admin
      .from('agent_desk_threads')
      .select('id, participant_agent_ids')
      .eq('organization_id', organizationId);
    if (Array.isArray(threads)) {
      for (const th of threads) {
        const parts: string[] = Array.isArray(th.participant_agent_ids) ? th.participant_agent_ids : [];
        if (!parts.includes(agentId)) continue;
        const remaining = parts.filter((id) => id !== agentId);
        if (remaining.length === 0) {
          await admin
            .from('agent_desk_threads')
            .delete()
            .eq('organization_id', organizationId)
            .eq('id', th.id)
            .then(() => undefined, () => undefined);
        } else {
          await admin
            .from('agent_desk_threads')
            .update({ participant_agent_ids: remaining })
            .eq('organization_id', organizationId)
            .eq('id', th.id)
            .then(() => undefined, () => undefined);
        }
      }
    }
  }
}

async function findThreadMessageById(
  organizationId: string,
  messageId: string,
  agents: AgentRecord[],
): Promise<{ thread: DeskChatThread; message: DeskChatMessage } | null> {
  const threads = await listThreadsForOrganization(organizationId, agents);
  for (const thread of threads) {
    const found = thread.messages.find((m) => m.id === messageId);
    if (found) {
      return { thread, message: found };
    }
  }
  return null;
}

export async function generateHdImageForDeskMessage(input: {
  organizationId: string;
  messageId: string;
  agents: AgentRecord[];
  availableCredits?: number;
}): Promise<
  | {
      ok: true;
      message: DeskChatMessage;
      thread: DeskChatThread;
      file: DeskDeliverableFile;
      creditsSpent: number;
    }
  | {
      ok: false;
      insufficientCredits: boolean;
      requiredCredits: number;
      message: string;
    }
> {
  const match = await findThreadMessageById(input.organizationId, input.messageId, input.agents);
  if (!match) {
    throw new Error('Message introuvable dans cette organisation.');
  }

  const { thread, message } = match;
  const sd = message.smartDelegation;
  const targetPrompt =
    sd?.delegatedPrompt ||
    sd?.title ||
    message.content ||
    'Illustration pédagogique haute définition';

  const hdRes = await executeHdImageDelegation({
    organizationId: input.organizationId,
    prompt: targetPrompt,
    title: sd?.title || 'Illustration HD',
    availableCredits: input.availableCredits,
    requestedByAgentName: message.senderName,
    isFreePlan: sd?.isFreePlan ?? true,
  });

  if (!hdRes.ok) {
    if (message.smartDelegation) {
      message.smartDelegation = {
        ...message.smartDelegation,
        insufficientCreditsNotice: hdRes.message,
      };
      await updatePersistedThreadMessage(input.organizationId, message).catch(() => undefined);
    }
    return hdRes;
  }

  const existingFiles = Array.isArray(message.deliverableFiles) ? message.deliverableFiles : [];
  message.deliverableFiles = [...existingFiles, hdRes.file];
  message.smartDelegation = {
    ...(sd || {
      kind: 'svg_pedagogical',
      isFreePlan: true,
      title: hdRes.smartDelegation.title,
    }),
    status: 'completed',
    hdRequested: true,
    hdAvailable: false,
    creditCost: hdRes.creditsSpent,
    delegatedAgentName: 'Studio Graphique IA',
    delegatedAgentRole: 'Illustration & Design HD',
    insufficientCreditsNotice: undefined,
  };

  const now = new Date().toISOString();
  thread.updatedAt = now;
  await updatePersistedThreadMessage(input.organizationId, message);

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    await admin
      .from('agent_desk_threads')
      .update({ updated_at: now })
      .eq('organization_id', input.organizationId)
      .eq('id', thread.id);
  }

  return {
    ok: true,
    message,
    thread,
    file: hdRes.file,
    creditsSpent: hdRes.creditsSpent,
  };
}

export async function resolveCodeDelegationForDeskMessage(input: {
  organizationId: string;
  userId?: string;
  messageId: string;
  decision: 'execute_code' | 'theory_only';
  agents: AgentRecord[];
  availableCredits?: number;
  language?: SupportedLanguage;
}): Promise<
  | {
      ok: true;
      updatedMessage: DeskChatMessage;
      replyMessage: DeskChatMessage;
      thread: DeskChatThread;
      creditsSpent: number;
    }
  | {
      ok: false;
      insufficientCredits: boolean;
      requiredCredits: number;
      message: string;
    }
> {
  const match = await findThreadMessageById(input.organizationId, input.messageId, input.agents);
  if (!match) {
    throw new Error('Proposition de délégation introuvable dans cette organisation.');
  }

  const { thread, message } = match;
  const sd = message.smartDelegation;
  if (!sd || sd.kind !== 'code_execution') {
    throw new Error('Ce message ne contient pas de proposition de délégation de code.');
  }

  const targetPrompt = sd.delegatedPrompt || sd.title || message.content;
  const res = await executeCodeDelegation({
    organizationId: input.organizationId,
    userId: input.userId,
    agentName: message.senderName,
    agentRole: message.senderRole || 'Employé IA',
    prompt: targetPrompt,
    title: sd.title,
    decision: input.decision,
    availableCredits: input.availableCredits,
    language: input.language,
  });

  if (!res.ok) {
    message.smartDelegation = {
      ...sd,
      insufficientCreditsNotice: res.message,
    };
    await updatePersistedThreadMessage(input.organizationId, message).catch(() => undefined);
    return res;
  }

  message.smartDelegation = {
    ...sd,
    status: 'completed',
    theoryOnlyChosen: input.decision === 'theory_only',
    creditCost: res.creditsSpent,
    insufficientCreditsNotice: undefined,
  };
  await updatePersistedThreadMessage(input.organizationId, message);

  const now = new Date().toISOString();
  const replyMessage: DeskChatMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    threadId: thread.id,
    senderType: 'agent',
    senderAgentId: message.senderAgentId || null,
    senderName:
      input.decision === 'execute_code'
        ? `${message.senderName} × Pôle Ingénierie IA`
        : message.senderName,
    senderRole:
      input.decision === 'execute_code'
        ? 'Coopération Technique'
        : message.senderRole || 'Explication Pédagogique',
    senderAvatarUrl: message.senderAvatarUrl || null,
    content: res.reply,
    attachments: [],
    deliverableFiles: res.deliverableFiles,
    smartDelegation: res.smartDelegation,
    taskIds: [],
    modelUsed: res.modelUsed || null,
    createdAt: now,
  };

  thread.messages.push(replyMessage);
  thread.updatedAt = now;
  await persistThreadMessage(input.organizationId, replyMessage);

  if (canUseSupabaseDesk(input.organizationId)) {
    const admin = getSupabaseAdmin()!;
    await admin
      .from('agent_desk_threads')
      .update({ updated_at: now })
      .eq('organization_id', input.organizationId)
      .eq('id', thread.id);
  }

  return {
    ok: true,
    updatedMessage: message,
    replyMessage,
    thread,
    creditsSpent: res.creditsSpent,
  };
}


