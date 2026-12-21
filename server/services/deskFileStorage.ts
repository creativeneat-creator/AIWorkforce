import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { AssetCategory, DeskDeliverablePreviewPayload } from '../../src/shared/types.ts';
import {
  createSignedReadUrlR2,
  getJsonFromStorage,
  getObjectBufferFromR2,
  isR2Configured,
  putJsonToStorage,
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

const EPHEMERAL_DESK_SIGNING_KEY = crypto.randomBytes(32).toString('hex');

function getDeskFileSigningKey(): Buffer {
  const seed = (
    process.env.DESK_FILE_SIGNING_SECRET ||
    process.env.VAULT_ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    EPHEMERAL_DESK_SIGNING_KEY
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
    const streamChunks: string[] = [latin];

    // Inflate FlateDecode compressed streams (e.g. PDFKit output)
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\n?endstream/g;
    let sMatch: RegExpExecArray | null;
    while ((sMatch = streamRegex.exec(latin)) !== null && streamChunks.length < 120) {
      const rawBytes = Buffer.from(sMatch[1], 'latin1');
      try {
        const inflated = zlib.inflateSync(rawBytes);
        streamChunks.push(inflated.toString('latin1'));
      } catch {
        try {
          const inflatedRaw = zlib.inflateRawSync(rawBytes);
          streamChunks.push(inflatedRaw.toString('latin1'));
        } catch {
          // Not a zlib stream
        }
      }
    }

    const combinedTextSource = streamChunks.join('\n');
    const extractedParts: string[] = [];
    // Extract PDF Tj / TJ literal string runs across both uncompressed & inflated streams
    const literalRegex = /\(([^()\\]{2,220})\)\s*(?:Tj|'|")/g;
    let match: RegExpExecArray | null;
    while ((match = literalRegex.exec(combinedTextSource)) !== null && extractedParts.length < 600) {
      const cleaned = match[1].replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').trim();
      if (cleaned.length >= 2) extractedParts.push(cleaned);
    }
    const tjArrayRegex = /\[([^\]]{2,800})\]\s*TJ/g;
    let arrMatch: RegExpExecArray | null;
    while ((arrMatch = tjArrayRegex.exec(combinedTextSource)) !== null && extractedParts.length < 800) {
      const innerLit = /\(([^()\\]{1,120})\)/g;
      let lit: RegExpExecArray | null;
      const words: string[] = [];
      while ((lit = innerLit.exec(arrMatch[1])) !== null) {
        words.push(lit[1].replace(/[^\x20-\x7E\xA0-\xFF]/g, ''));
      }
      const joined = words.join('').trim();
      if (joined.length >= 2) extractedParts.push(joined);
    }
    if (extractedParts.length > 0) {
      return extractedParts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 32000);
    }
    // Fallback readable printable runs
    const readableRuns = combinedTextSource.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9.,;:'"!?€$%()\-\/\s]{6,}/g) || [];
    return readableRuns
      .filter((r) => !/^(?:obj|endobj|stream|endstream|xref|trailer|startxref|\d+\s+\d+\s+obj)$/i.test(r.trim()))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 32000);
  }

  return '';
}

function getSearchIndexSidecarPath(organizationId: string): string {
  const safeOrg = organizationId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(DESK_UPLOAD_DIR, `search-index-${safeOrg}.json`);
}

function getSearchIndexS3Key(organizationId: string): string {
  const safeOrg = organizationId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `desk-search/search-index-${safeOrg}.json`;
}

function hydrateOrgSearchIndexFromDisk(organizationId: string): void {
  const markerKey = `__hydrated:${organizationId}`;
  if ((fullTextSearchIndex as any)[markerKey]) return;
  (fullTextSearchIndex as any)[markerKey] = true;
  try {
    const filePath = getSearchIndexSidecarPath(organizationId);
    if (!fsSync.existsSync(filePath)) return;
    const raw = fsSync.readFileSync(filePath, 'utf8');
    const docs = JSON.parse(raw) as DeskSearchDocument[];
    if (Array.isArray(docs)) {
      for (const doc of docs) {
        if (doc && doc.id && doc.organizationId === organizationId) {
          fullTextSearchIndex.set(`${doc.organizationId}:${doc.id}`, doc);
        }
      }
    }
  } catch {
    // non-blocking
  }
}

export async function hydrateOrgSearchIndexFromStorage(organizationId: string): Promise<void> {
  hydrateOrgSearchIndexFromDisk(organizationId);
  const s3MarkerKey = `__hydrated_s3:${organizationId}`;
  if ((fullTextSearchIndex as any)[s3MarkerKey]) return;
  (fullTextSearchIndex as any)[s3MarkerKey] = true;
  if (!isR2Configured()) return;
  const docs = await getJsonFromStorage<DeskSearchDocument[]>(getSearchIndexS3Key(organizationId));
  if (Array.isArray(docs)) {
    for (const doc of docs) {
      if (doc && doc.id && doc.organizationId === organizationId) {
        const key = `${doc.organizationId}:${doc.id}`;
        if (!fullTextSearchIndex.has(key)) {
          fullTextSearchIndex.set(key, doc);
        }
      }
    }
    void fs
      .mkdir(DESK_UPLOAD_DIR, { recursive: true })
      .then(() =>
        fs.writeFile(getSearchIndexSidecarPath(organizationId), JSON.stringify(docs), 'utf8'),
      )
      .catch(() => undefined);
  }
}

export function indexAssetFullText(doc: DeskSearchDocument): void {
  hydrateOrgSearchIndexFromDisk(doc.organizationId);
  fullTextSearchIndex.set(`${doc.organizationId}:${doc.id}`, doc);
  const orgDocs = Array.from(fullTextSearchIndex.values())
    .filter((d) => d.organizationId === doc.organizationId)
    .slice(0, 400);
  if (isR2Configured()) {
    void putJsonToStorage(getSearchIndexS3Key(doc.organizationId), orgDocs);
  }
  void fs
    .mkdir(DESK_UPLOAD_DIR, { recursive: true })
    .then(() =>
      fs.writeFile(getSearchIndexSidecarPath(doc.organizationId), JSON.stringify(orgDocs), 'utf8'),
    )
    .catch(() => undefined);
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
  hydrateOrgSearchIndexFromDisk(organizationId);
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

export async function searchIndexedFullTextAsync(organizationId: string, query: string) {
  await hydrateOrgSearchIndexFromStorage(organizationId);
  return searchIndexedFullText(organizationId, query);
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
        const r2Hash = crypto.createHash('sha1').update(encodedKey).digest('hex').slice(0, 24);
        void putJsonToStorage(`desk-previews/${r2Hash}.preview.json`, params.previewMeta);
        await fs.mkdir(DESK_UPLOAD_DIR, { recursive: true }).catch(() => undefined);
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

export async function resolveDeskStoredFileBuffer(fileKey: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  filename: string;
} | null> {
  if (fileKey.startsWith('r2:')) {
    if (!isR2Configured()) return null;
    const rawKey = Buffer.from(fileKey.slice(3), 'base64url').toString('utf8');
    if (!rawKey || rawKey.includes('..')) return null;
    try {
      const { buffer, contentType, contentEncoding } = await getObjectBufferFromR2(rawKey);
      const decodedBuffer = contentEncoding === 'gzip' ? zlib.gunzipSync(buffer) : buffer;
      return {
        buffer: decodedBuffer,
        mimeType: contentType,
        filename: path.basename(rawKey),
      };
    } catch {
      return null;
    }
  }
  const resolved = await resolveDeskStoredFile(fileKey);
  if (resolved?.kind === 'local_file') {
    return {
      buffer: resolved.buffer,
      mimeType: resolved.mimeType,
      filename: resolved.filename,
    };
  }
  return null;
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
    const r2Hash = crypto.createHash('sha1').update(fileKey).digest('hex').slice(0, 24);
    try {
      const raw = await fs.readFile(path.join(DESK_UPLOAD_DIR, `r2p-${r2Hash}.preview.json`), 'utf8');
      const parsed = JSON.parse(raw);
      previewSidecarMem.set(fileKey, parsed);
      return parsed;
    } catch {
      const s3Preview = await getJsonFromStorage<{
        title: string;
        previewKind: 'document' | 'table' | 'slides' | 'image' | 'code_zip' | 'text';
        summary?: string;
        payload: DeskDeliverablePreviewPayload;
      }>(`desk-previews/${r2Hash}.preview.json`);
      if (s3Preview) {
        previewSidecarMem.set(fileKey, s3Preview);
        void fs
          .mkdir(DESK_UPLOAD_DIR, { recursive: true })
          .then(() =>
            fs.writeFile(path.join(DESK_UPLOAD_DIR, `r2p-${r2Hash}.preview.json`), JSON.stringify(s3Preview), 'utf8'),
          )
          .catch(() => undefined);
        return s3Preview;
      }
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
