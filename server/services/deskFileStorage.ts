import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AssetCategory, DeskDeliverablePreviewPayload } from '../../src/shared/types.ts';
import {
  createSignedReadUrlR2,
  isR2Configured,
  sanitizeObjectFilename,
  uploadBufferToR2,
} from './r2.ts';

const DESK_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'desk-files');
const previewSidecarMem = new Map<string, {
  title: string;
  previewKind: 'document' | 'table' | 'slides' | 'image' | 'code_zip' | 'text';
  summary?: string;
  payload: DeskDeliverablePreviewPayload;
}>();

function getDeskFileSigningKey(): Buffer {
  const seed = (
    process.env.VAULT_ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY ||
    'uaw-desk-files-local-signing-key'
  ).trim();
  return crypto.createHash('sha256').update(`desk-file-hmac:${seed}`).digest();
}

export function signDeskFileKey(fileKey: string): string {
  return crypto
    .createHmac('sha256', getDeskFileSigningKey())
    .update(fileKey)
    .digest('hex')
    .slice(0, 32);
}

export function verifyDeskFileSignature(fileKey: string, signature: string): boolean {
  if (!fileKey || !signature) return false;
  const expected = signDeskFileKey(fileKey);
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export function buildDeskFileUrl(fileKey: string, download = false): string {
  const sig = signDeskFileKey(fileKey);
  return `/api/desk/files/${encodeURIComponent(fileKey)}?sig=${sig}${download ? '&download=1' : ''}`;
}

export function buildDeskPreviewUrl(fileKey: string): string {
  const sig = signDeskFileKey(fileKey);
  return `/api/desk/files/${encodeURIComponent(fileKey)}/preview?sig=${sig}`;
}

export interface StoredDeskBinaryResult {
  storageBackend: 'r2' | 'local_file';
  fileKey: string;
  fileUrl: string;
  downloadUrl: string;
  previewUrl: string;
  r2ObjectKey: string | null;
}

export interface DeskSearchDocument {
  id: string;
  organizationId: string;
  filename: string;
  category: AssetCategory;
  mimeType: string;
  extractedText: string;
  viewUrl?: string;
  downloadUrl?: string;
  source: 'vault_asset' | 'desk_deliverable';
  createdAt: string;
}

const fullTextSearchIndex = new Map<string, DeskSearchDocument>();

export function extractReadableTextFromBuffer(
  buffer: Buffer,
  mimeType: string,
  filename: string,
): string {
  const lowerMime = (mimeType || '').toLowerCase();
  const lowerName = (filename || '').toLowerCase();

  if (
    lowerMime.startsWith('text/') ||
    lowerMime.includes('json') ||
    lowerMime.includes('xml') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt')
  ) {
    return buffer.toString('utf8').replace(/\s+/g, ' ').trim().slice(0, 32000);
  }

  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
    const latin = buffer.toString('latin1');
    const extractedParts: string[] = [];
    // Extract PDF Tj / TJ literal string runs
    const literalRegex = /\(([^()\\]{2,180})\)\s*(?:Tj|'|")/g;
    let match: RegExpExecArray | null;
    while ((match = literalRegex.exec(latin)) !== null && extractedParts.length < 400) {
      const cleaned = match[1].replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').trim();
      if (cleaned.length >= 2) extractedParts.push(cleaned);
    }
    if (extractedParts.length > 0) {
      return extractedParts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 32000);
    }
    // Fallback readable printable runs
    const readableRuns = latin.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9.,;:'"!?€$%()\-\/\s]{6,}/g) || [];
    return readableRuns
      .filter((r) => !/^(?:obj|endobj|stream|endstream|xref|trailer|startxref|\d+\s+\d+\s+obj)$/i.test(r.trim()))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 32000);
  }

  return '';
}

export function indexAssetFullText(doc: DeskSearchDocument): void {
  fullTextSearchIndex.set(`${doc.organizationId}:${doc.id}`, doc);
}

export function searchIndexedFullText(organizationId: string, query: string): {
  id: string;
  filename: string;
  category: AssetCategory;
  mimeType: string;
  snippet: string;
  viewUrl?: string;
  downloadUrl?: string;
  source: 'vault_asset' | 'desk_deliverable';
  createdAt: string;
}[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: {
    id: string;
    filename: string;
    category: AssetCategory;
    mimeType: string;
    snippet: string;
    viewUrl?: string;
    downloadUrl?: string;
    source: 'vault_asset' | 'desk_deliverable';
    createdAt: string;
  }[] = [];

  for (const doc of fullTextSearchIndex.values()) {
    if (doc.organizationId !== organizationId) continue;
    const hayTitle = doc.filename.toLowerCase();
    const hayBody = doc.extractedText.toLowerCase();
    const idx = hayBody.indexOf(q);
    if (hayTitle.includes(q) || idx !== -1) {
      let snippet = '';
      if (idx !== -1) {
        const start = Math.max(0, idx - 60);
        const end = Math.min(doc.extractedText.length, idx + q.length + 140);
        snippet = `${start > 0 ? '…' : ''}${doc.extractedText.slice(start, end)}${end < doc.extractedText.length ? '…' : ''}`;
      } else {
        snippet = doc.extractedText.slice(0, 180) || `Nom de fichier correspondant : ${doc.filename}`;
      }
      results.push({
        id: doc.id,
        filename: doc.filename,
        category: doc.category,
        mimeType: doc.mimeType,
        snippet,
        viewUrl: doc.viewUrl,
        downloadUrl: doc.downloadUrl,
        source: doc.source,
        createdAt: doc.createdAt,
      });
    }
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Stores uploaded media, PDF, Office, visual, ZIP and text files OUTSIDE Supabase Postgres.
 * Also persists lightweight JSON preview metadata so the boss can click "Voir" before downloading.
 */
export async function storeDeskBinaryFile(params: {
  organizationId: string;
  category: AssetCategory;
  filename: string;
  mimeType: string;
  buffer: Buffer;
  previewMeta?: {
    title: string;
    previewKind: 'document' | 'table' | 'slides' | 'image' | 'code_zip' | 'text';
    summary?: string;
    payload: DeskDeliverablePreviewPayload;
  };
}): Promise<StoredDeskBinaryResult> {
  const previewText = params.previewMeta
    ? [
        params.previewMeta.title,
        params.previewMeta.summary || '',
        ...(params.previewMeta.payload.sections || []).map((s) => `${s.heading || ''} ${s.body}`),
        ...(params.previewMeta.payload.slides || []).map((s) => `${s.title} ${s.bullets.join(' ')}`),
      ]
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    : '';
  const extractedText = (
    previewText || extractReadableTextFromBuffer(params.buffer, params.mimeType, params.filename)
  ).slice(0, 32000);

  if (isR2Configured()) {
    try {
      const uploaded = await uploadBufferToR2({
        organizationId: params.organizationId || 'workspace',
        category: params.category,
        filename: params.filename,
        mimeType: params.mimeType || 'application/octet-stream',
        buffer: params.buffer,
      });
      const encodedKey = `r2:${Buffer.from(uploaded.r2ObjectKey, 'utf8').toString('base64url')}`;
      if (params.previewMeta) {
        previewSidecarMem.set(encodedKey, params.previewMeta);
        await fs.mkdir(DESK_UPLOAD_DIR, { recursive: true }).catch(() => undefined);
        const r2Hash = crypto.createHash('sha1').update(encodedKey).digest('hex').slice(0, 24);
        await fs
          .writeFile(path.join(DESK_UPLOAD_DIR, `r2p-${r2Hash}.preview.json`), JSON.stringify(params.previewMeta), 'utf8')
          .catch(() => undefined);
      }
      const fileUrl = buildDeskFileUrl(encodedKey, false);
      const downloadUrl = buildDeskFileUrl(encodedKey, true);
      indexAssetFullText({
        id: encodedKey,
        organizationId: params.organizationId,
        filename: params.filename,
        category: params.category,
        mimeType: params.mimeType || 'application/octet-stream',
        extractedText,
        viewUrl: fileUrl,
        downloadUrl,
        source: 'desk_deliverable',
        createdAt: new Date().toISOString(),
      });
      return {
        storageBackend: 'r2',
        fileKey: encodedKey,
        fileUrl,
        downloadUrl,
        previewUrl: buildDeskPreviewUrl(encodedKey),
        r2ObjectKey: uploaded.r2ObjectKey,
      };
    } catch (err) {
      console.warn('R2 desk upload failed, falling back to local disk storage:', (err as Error)?.message);
    }
  }

  await fs.mkdir(DESK_UPLOAD_DIR, { recursive: true });
  const safeName = sanitizeObjectFilename(params.filename);
  const fileKey = `loc-${crypto.randomUUID()}-${safeName}`;
  const filePath = path.join(DESK_UPLOAD_DIR, fileKey);
  const metaPath = path.join(DESK_UPLOAD_DIR, `${fileKey}.meta.json`);
  const createdAt = new Date().toISOString();

  await fs.writeFile(filePath, params.buffer);
  await fs.writeFile(
    metaPath,
    JSON.stringify({
      filename: params.filename,
      mimeType: params.mimeType || 'application/octet-stream',
      sizeBytes: params.buffer.byteLength,
      organizationId: params.organizationId,
      extractedText,
      createdAt,
    }),
    'utf8',
  );

  if (params.previewMeta) {
    previewSidecarMem.set(fileKey, params.previewMeta);
    const previewPath = path.join(DESK_UPLOAD_DIR, `${fileKey}.preview.json`);
    await fs.writeFile(previewPath, JSON.stringify(params.previewMeta), 'utf8').catch(() => undefined);
  }

  const fileUrl = buildDeskFileUrl(fileKey, false);
  const downloadUrl = buildDeskFileUrl(fileKey, true);
  indexAssetFullText({
    id: fileKey,
    organizationId: params.organizationId,
    filename: params.filename,
    category: params.category,
    mimeType: params.mimeType || 'application/octet-stream',
    extractedText,
    viewUrl: fileUrl,
    downloadUrl,
    source: 'desk_deliverable',
    createdAt,
  });

  return {
    storageBackend: 'local_file',
    fileKey,
    fileUrl,
    downloadUrl,
    previewUrl: buildDeskPreviewUrl(fileKey),
    r2ObjectKey: null,
  };
}

export async function resolveDeskStoredFile(fileKey: string): Promise<
  | { kind: 'r2_redirect'; signedUrl: string }
  | { kind: 'local_file'; buffer: Buffer; mimeType: string; filename: string }
  | null
> {
  if (fileKey.startsWith('r2:')) {
    if (!isR2Configured()) return null;
    const rawKey = Buffer.from(fileKey.slice(3), 'base64url').toString('utf8');
    if (!rawKey || rawKey.includes('..')) return null;
    const signedUrl = await createSignedReadUrlR2(rawKey, 1800);
    return { kind: 'r2_redirect', signedUrl };
  }

  const cleanKey = path.basename(fileKey);
  if (cleanKey !== fileKey || !cleanKey.startsWith('loc-')) {
    return null;
  }

  const filePath = path.join(DESK_UPLOAD_DIR, cleanKey);
  const metaPath = path.join(DESK_UPLOAD_DIR, `${cleanKey}.meta.json`);
  try {
    const [buffer, metaRaw] = await Promise.all([
      fs.readFile(filePath),
      fs.readFile(metaPath, 'utf8').catch(() => '{}'),
    ]);
    const meta = JSON.parse(metaRaw) as { mimeType?: string; filename?: string };
    return {
      kind: 'local_file',
      buffer,
      mimeType: meta.mimeType || 'application/octet-stream',
      filename: meta.filename || cleanKey,
    };
  } catch {
    return null;
  }
}

export async function resolveDeskFilePreview(fileKey: string): Promise<{
  title: string;
  previewKind: 'document' | 'table' | 'slides' | 'image' | 'code_zip' | 'text';
  summary?: string;
  payload: DeskDeliverablePreviewPayload;
} | null> {
  if (previewSidecarMem.has(fileKey)) {
    return previewSidecarMem.get(fileKey)!;
  }
  if (fileKey.startsWith('r2:')) {
    try {
      const r2Hash = crypto.createHash('sha1').update(fileKey).digest('hex').slice(0, 24);
      const raw = await fs.readFile(path.join(DESK_UPLOAD_DIR, `r2p-${r2Hash}.preview.json`), 'utf8');
      const parsed = JSON.parse(raw);
      previewSidecarMem.set(fileKey, parsed);
      return parsed;
    } catch {
      return null;
    }
  }
  const cleanKey = path.basename(fileKey);
  if (cleanKey !== fileKey || !cleanKey.startsWith('loc-')) {
    return null;
  }
  try {
    const raw = await fs.readFile(path.join(DESK_UPLOAD_DIR, `${cleanKey}.preview.json`), 'utf8');
    const parsed = JSON.parse(raw);
    previewSidecarMem.set(fileKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}
