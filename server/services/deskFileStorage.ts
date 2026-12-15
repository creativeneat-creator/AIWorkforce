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
      return {
        storageBackend: 'r2',
        fileKey: encodedKey,
        fileUrl: buildDeskFileUrl(encodedKey, false),
        downloadUrl: buildDeskFileUrl(encodedKey, true),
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

  await fs.writeFile(filePath, params.buffer);
  await fs.writeFile(
    metaPath,
    JSON.stringify({
      filename: params.filename,
      mimeType: params.mimeType || 'application/octet-stream',
      sizeBytes: params.buffer.byteLength,
      organizationId: params.organizationId,
      createdAt: new Date().toISOString(),
    }),
    'utf8',
  );

  if (params.previewMeta) {
    previewSidecarMem.set(fileKey, params.previewMeta);
    const previewPath = path.join(DESK_UPLOAD_DIR, `${fileKey}.preview.json`);
    await fs.writeFile(previewPath, JSON.stringify(params.previewMeta), 'utf8').catch(() => undefined);
  }

  return {
    storageBackend: 'local_file',
    fileKey,
    fileUrl: buildDeskFileUrl(fileKey, false),
    downloadUrl: buildDeskFileUrl(fileKey, true),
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
