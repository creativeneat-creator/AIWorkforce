import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AssetCategory } from '../../src/shared/types.ts';
import {
  createSignedReadUrlR2,
  isR2Configured,
  sanitizeObjectFilename,
  uploadBufferToR2,
} from './r2.ts';

const DESK_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'desk-files');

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

export function buildDeskFileUrl(fileKey: string): string {
  const sig = signDeskFileKey(fileKey);
  return `/api/desk/files/${encodeURIComponent(fileKey)}?sig=${sig}`;
}

export interface StoredDeskBinaryResult {
  storageBackend: 'r2' | 'local_file';
  fileKey: string;
  fileUrl: string;
  r2ObjectKey: string | null;
}

/**
 * Stores uploaded media, PDF, Office, and text files OUTSIDE Supabase Postgres.
 * Uses Cloudflare R2 when configured, or local disk storage (`uploads/desk-files/`) otherwise.
 */
export async function storeDeskBinaryFile(params: {
  organizationId: string;
  category: AssetCategory;
  filename: string;
  mimeType: string;
  buffer: Buffer;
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
      return {
        storageBackend: 'r2',
        fileKey: encodedKey,
        fileUrl: buildDeskFileUrl(encodedKey),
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

  return {
    storageBackend: 'local_file',
    fileKey,
    fileUrl: buildDeskFileUrl(fileKey),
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

  // Strict basename guard against path traversal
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
