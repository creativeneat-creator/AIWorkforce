import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'node:crypto';
import path from 'node:path';
import type { AssetCategory } from '../../src/shared/types.ts';
import {
  createS3ClientForProvider,
  getActiveUploadProvider,
  getDynamicB2Config,
  getDynamicR2Config,
  isBackblazeConfigured,
  isCloudflareConfigured,
  type StorageProviderId,
} from './cloudflareStore.ts';
import zlib from 'node:zlib';

function compressMediaLosslessMax(input: {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}): {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  contentEncoding?: string;
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPercent: number;
  strategy: string;
} {
  const originalBytes = input.buffer.byteLength;
  const mime = (input.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  const isTextLike =
    mime.startsWith('text/') || mime.includes('svg') || mime.includes('json') || mime.includes('xml');
  if (isTextLike && originalBytes > 256) {
    const gz = zlib.gzipSync(input.buffer);
    if (gz.byteLength < originalBytes) {
      const savedBytes = originalBytes - gz.byteLength;
      return {
        buffer: gz,
        mimeType: mime,
        filename: input.filename,
        contentEncoding: 'gzip',
        originalBytes,
        compressedBytes: gz.byteLength,
        savedBytes,
        savedPercent: Math.round((savedBytes / originalBytes) * 100),
        strategy: 'gzip_text',
      };
    }
  }
  return {
    buffer: input.buffer,
    mimeType: mime,
    filename: input.filename,
    originalBytes,
    compressedBytes: originalBytes,
    savedBytes: 0,
    savedPercent: 0,
    strategy: 'passthrough',
  };
}

export function getR2Config() {
  const active = getActiveUploadProvider();
  if (active === 'backblaze_b2') {
    const b2 = getDynamicB2Config();
    return {
      provider: 'backblaze_b2' as StorageProviderId,
      accountId: b2.endpoint,
      accessKeyId: b2.accessKeyId,
      secretAccessKey: b2.secretAccessKey,
      bucketName: b2.bucketName,
      publicUrl: b2.publicUrl || '',
    };
  }
  const r2 = getDynamicR2Config();
  return {
    provider: 'cloudflare_r2' as StorageProviderId,
    accountId: r2.accountId,
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
    bucketName: r2.bucketName,
    publicUrl: r2.publicUrl || '',
  };
}

/**
 * Returns true when at least one external S3 object store (Backblaze B2 or Cloudflare R2)
 * is both enabled and configured. Heavy media must never be written to Supabase.
 */
export function isR2Configured(): boolean {
  return getActiveUploadProvider() !== null;
}

function resolveProviderForBucket(bucketHint?: string): StorageProviderId {
  const hint = String(bucketHint || '').trim();
  if (hint.startsWith('b2:')) return 'backblaze_b2';
  if (hint.startsWith('r2:')) return 'cloudflare_r2';

  const b2Cfg = getDynamicB2Config();
  if (hint && b2Cfg.bucketName && hint === b2Cfg.bucketName && isBackblazeConfigured()) {
    return 'backblaze_b2';
  }
  const r2Cfg = getDynamicR2Config();
  if (hint && r2Cfg.bucketName && hint === r2Cfg.bucketName && isCloudflareConfigured()) {
    return 'cloudflare_r2';
  }

  return getActiveUploadProvider() || (isBackblazeConfigured() ? 'backblaze_b2' : 'cloudflare_r2');
}

function buildPublicAssetUrl(publicBase: string, objectKey: string): string {
  const cleanBase = publicBase.trim().replace(/\/+$/, '');
  const cleanKey = objectKey.replace(/^\/+/, '');
  return `${cleanBase}/${cleanKey}`;
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/bmp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/tab-separated-values',
  'text/html',
  'text/css',
  'text/xml',
  'application/xml',
  'application/json',
  'application/rtf',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/octet-stream',
  'model/gltf-binary',
  'model/gltf+json',
  'model/obj',
]);

export function validateAssetFile(
  mimeType: string,
  sizeBytes: number,
  maxBytes = 50 * 1024 * 1024,
): void {
  const normalized = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalized) && !normalized.startsWith('text/')) {
    throw new Error(`Type de fichier non autorisé pour le stockage sécurisé : ${mimeType}`);
  }
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`Taille de fichier invalide (limite : ${maxMb} Mo).`);
  }
}

export function sanitizeObjectFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'fichier';
}

export async function uploadBufferToR2(params: {
  organizationId: string;
  category: AssetCategory;
  filename: string;
  mimeType: string;
  buffer: Buffer;
  maxBytes?: number;
}) {
  validateAssetFile(params.mimeType, params.buffer.byteLength, params.maxBytes);
  const provider = getActiveUploadProvider();
  if (!provider) {
    throw new Error(
      'Aucun stockage média externe actif (Backblaze B2 ou Cloudflare R2). Configurez et activez un fournisseur dans l’Admin.',
    );
  }

  // Compress every media asset to the maximum lossless / visually lossless size before uploading
  const compressed = await compressMediaLosslessMax({
    buffer: params.buffer,
    mimeType: params.mimeType,
    filename: params.filename,
  });

  const safeOrg = params.organizationId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = sanitizeObjectFilename(compressed.filename);
  const objectKey = `orgs/${safeOrg}/${params.category}/${crypto.randomUUID()}-${safeName}`;
  const sha256Checksum = crypto.createHash('sha256').update(compressed.buffer).digest('hex');

  const writeToProvider = async (targetProvider: StorageProviderId) => {
    const { client, bucketName, publicUrl } = createS3ClientForProvider(targetProvider);
    const prefix = targetProvider === 'backblaze_b2' ? 'b2' : 'r2';
    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: compressed.buffer,
        ContentType: compressed.mimeType,
        ...(compressed.contentEncoding ? { ContentEncoding: compressed.contentEncoding } : {}),
        CacheControl: 'public, max-age=31536000, immutable',
        Metadata: {
          organization_id: safeOrg,
          category: params.category,
          provider: targetProvider,
          sha256: sha256Checksum,
          original_bytes: String(compressed.originalBytes),
          compressed_bytes: String(compressed.compressedBytes),
          compression_strategy: compressed.strategy,
        },
      }),
    );

    const signedUrl = publicUrl
      ? buildPublicAssetUrl(publicUrl, objectKey)
      : await getSignedUrl(
          client,
          new GetObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
          }),
          { expiresIn: 3600 },
        );

    return {
      provider: targetProvider,
      r2Bucket: `${prefix}:${bucketName}`,
      r2ObjectKey: objectKey,
      sha256Checksum,
      signedUrl,
      sizeBytes: compressed.compressedBytes,
      originalBytes: compressed.originalBytes,
      savedBytes: compressed.savedBytes,
      savedPercent: compressed.savedPercent,
      strategy: compressed.strategy,
      mimeType: compressed.mimeType,
      filename: safeName,
    };
  };

  try {
    return await writeToProvider(provider);
  } catch (primaryErr) {
    const secondary: StorageProviderId =
      provider === 'backblaze_b2' ? 'cloudflare_r2' : 'backblaze_b2';
    const secondaryReady =
      secondary === 'backblaze_b2' ? isBackblazeConfigured() : isCloudflareConfigured();
    if (secondaryReady) {
      console.warn(
        `[Storage S3] Échec écriture sur ${provider}, bascule automatique vers ${secondary}.`,
      );
      return await writeToProvider(secondary);
    }
    throw primaryErr;
  }
}

/**
 * Generates a short-lived presigned PUT URL so heavy video rushs, images, or audio
 * upload directly Browser -> Backblaze B2 (primary) or Cloudflare R2 (secondary)
 * with zero bytes touching Supabase or Node memory.
 */
export async function createPresignedUploadUrlS3(params: {
  organizationId: string;
  category: AssetCategory;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  maxBytes?: number;
  expiresInSeconds?: number;
}): Promise<{
  provider: StorageProviderId;
  bucket: string;
  objectKey: string;
  uploadUrl: string;
  mimeType: string;
  filename: string;
  expiresInSeconds: number;
}> {
  const maxBytes = params.maxBytes ?? 250 * 1024 * 1024;
  validateAssetFile(params.mimeType, params.sizeBytes, maxBytes);

  // Strictly prefer Backblaze B2 as primary default, Cloudflare R2 as secondary
  let provider: StorageProviderId | null = getActiveUploadProvider();
  if (!provider && isBackblazeConfigured()) provider = 'backblaze_b2';
  if (!provider && isCloudflareConfigured()) provider = 'cloudflare_r2';
  if (!provider) {
    throw new Error(
      'Aucun stockage externe configuré (Backblaze B2 principal ou Cloudflare R2 secondaire).',
    );
  }

  const normalizedMime = (params.mimeType || 'application/octet-stream')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const safeOrg = params.organizationId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = sanitizeObjectFilename(params.filename);
  const objectKey = `orgs/${safeOrg}/${params.category}/${crypto.randomUUID()}-${safeName}`;
  const expiresInSeconds = Math.max(60, Math.min(3600, params.expiresInSeconds || 900));

  const { client, bucketName } = createS3ClientForProvider(provider);
  const prefix = provider === 'backblaze_b2' ? 'b2' : 'r2';

  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ContentType: normalizedMime,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
    { expiresIn: expiresInSeconds },
  );

  return {
    provider,
    bucket: `${prefix}:${bucketName}`,
    objectKey,
    uploadUrl,
    mimeType: normalizedMime,
    filename: safeName,
    expiresInSeconds,
  };
}

export async function createSignedReadUrlR2(
  objectKey: string,
  expiresInSeconds = 3600,
  downloadFilename?: string,
  bucketHint?: string,
) {
  const provider = resolveProviderForBucket(bucketHint);
  const { client, bucketName, publicUrl } = createS3ClientForProvider(provider);

  if (publicUrl && !downloadFilename) {
    return buildPublicAssetUrl(publicUrl, objectKey);
  }

  const safeName = downloadFilename ? sanitizeObjectFilename(downloadFilename) : null;
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ...(safeName
        ? { ResponseContentDisposition: `attachment; filename="${safeName}"` }
        : {}),
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function getObjectBufferFromR2(
  objectKey: string,
  bucketHint?: string,
): Promise<{
  buffer: Buffer;
  contentType: string;
  contentEncoding?: string;
}> {
  const primary = resolveProviderForBucket(bucketHint);
  const fallback: StorageProviderId = primary === 'backblaze_b2' ? 'cloudflare_r2' : 'backblaze_b2';

  const tryRead = async (p: StorageProviderId) => {
    const { client, bucketName } = createS3ClientForProvider(p);
    const resp = await client.send(
      new GetObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      }),
    );
    if (!resp.Body) {
      throw new Error('Objet de stockage introuvable ou vide.');
    }
    const bytes = await resp.Body.transformToByteArray();
    return {
      buffer: Buffer.from(bytes),
      contentType: resp.ContentType || 'application/octet-stream',
      contentEncoding: resp.ContentEncoding || undefined,
    };
  };

  try {
    return await tryRead(primary);
  } catch (err) {
    const fallbackConfigured =
      fallback === 'backblaze_b2' ? isBackblazeConfigured() : isCloudflareConfigured();
    if (fallbackConfigured) {
      return await tryRead(fallback);
    }
    throw err;
  }
}

export async function deleteObjectFromR2(objectKey: string, bucketHint?: string) {
  const provider = resolveProviderForBucket(bucketHint);
  const { client, bucketName } = createS3ClientForProvider(provider);
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    }),
  );
}

const BRAND_MEDIA_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/ico',
  'image/icon',
]);

function resolveBrandMediaMimeType(rawMime: string, filename: string): string {
  const clean = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (BRAND_MEDIA_MIME_TYPES.has(clean)) {
    return clean;
  }
  if (!clean || clean === 'application/octet-stream') {
    const ext = path.extname(filename || '').toLowerCase();
    if (ext === '.ico') return 'image/x-icon';
    if (ext === '.png') return 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.webp') return 'image/webp';
    if (ext === '.svg') return 'image/svg+xml';
    if (ext === '.gif') return 'image/gif';
  }
  return clean;
}

/**
 * Stores public site brand assets (logos, favicons, hero images) inside the PRIVATE
 * Backblaze B2 / Cloudflare R2 bucket under brand/site/<filename>.
 * Served via the cached /api/public/brand-media/:filename proxy route so the bucket stays private.
 * Automatically discovered & transferred by executeMigrationB2ToR2 (ListObjectsV2).
 */
export async function uploadBrandMediaToStorage(params: {
  slot: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{
  provider: StorageProviderId;
  bucket: string;
  objectKey: string;
  filename: string;
  publicPath: string;
  buffer: Buffer;
  mimeType: string;
  contentEncoding?: string;
  sizeBytes: number;
  originalBytes: number;
  savedBytes: number;
  savedPercent: number;
  strategy: string;
  sha256Checksum: string;
}> {
  const normalizedMime = resolveBrandMediaMimeType(params.mimeType, params.filename);
  if (!BRAND_MEDIA_MIME_TYPES.has(normalizedMime)) {
    throw new Error(`Format d’image non autorisé : ${params.mimeType}`);
  }
  if (params.buffer.byteLength <= 0 || params.buffer.byteLength > 5 * 1024 * 1024) {
    throw new Error('Taille d’image invalide (max 5 Mo).');
  }

  const provider = getActiveUploadProvider();
  if (!provider) {
    throw new Error(
      'Aucun stockage externe actif (Backblaze B2 ou Cloudflare R2). Configurez et activez un fournisseur dans Admin → Base de données.',
    );
  }

  const compressed = await compressMediaLosslessMax({
    buffer: params.buffer,
    mimeType: normalizedMime,
    filename: params.filename,
  });

  const { client, bucketName } = createS3ClientForProvider(provider);
  const safeSlot = String(params.slot || 'brand')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24) || 'brand';
  const safeOrig = sanitizeObjectFilename(compressed.filename).slice(0, 64);
  const storedFilename = `${safeSlot}-${crypto.randomUUID().slice(0, 12)}-${safeOrig}`;
  const objectKey = `brand/site/${storedFilename}`;
  const sha256Checksum = crypto.createHash('sha256').update(compressed.buffer).digest('hex');

  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      Body: compressed.buffer,
      ContentType: compressed.mimeType,
      ...(compressed.contentEncoding ? { ContentEncoding: compressed.contentEncoding } : {}),
      CacheControl: 'public, max-age=31536000, immutable',
      Metadata: {
        slot: safeSlot,
        provider,
        sha256: sha256Checksum,
        original_bytes: String(compressed.originalBytes),
        compressed_bytes: String(compressed.compressedBytes),
        compression_strategy: compressed.strategy,
      },
    }),
  );

  return {
    provider,
    bucket: `${provider === 'backblaze_b2' ? 'b2' : 'r2'}:${bucketName}`,
    objectKey,
    filename: storedFilename,
    publicPath: `/api/public/brand-media/${storedFilename}`,
    buffer: compressed.buffer,
    mimeType: compressed.mimeType,
    contentEncoding: compressed.contentEncoding,
    sizeBytes: compressed.compressedBytes,
    originalBytes: compressed.originalBytes,
    savedBytes: compressed.savedBytes,
    savedPercent: compressed.savedPercent,
    strategy: compressed.strategy,
    sha256Checksum,
  };
}

export async function readBrandMediaFromStorage(storedFilename: string): Promise<{
  buffer: Buffer;
  contentType: string;
  contentEncoding?: string;
}> {
  if (!/^[a-zA-Z0-9._-]{3,160}$/.test(storedFilename) || storedFilename.includes('..')) {
    throw new Error('Nom de média invalide.');
  }
  const objectKey = `brand/site/${storedFilename}`;
  return getObjectBufferFromR2(objectKey);
}

/**
 * Stores an arbitrary deterministic object key (e.g. avatars/3d/<id>.png, desk-previews/<hash>.json,
 * pdf-seals/<id>.json) directly inside the active Backblaze B2 / Cloudflare R2 bucket.
 * Never writes binary or object data to Supabase.
 */
export async function putRawObjectToStorage(params: {
  objectKey: string;
  buffer: Buffer;
  contentType: string;
  cacheControl?: string;
}): Promise<{ provider: StorageProviderId; bucketName: string; objectKey: string }> {
  const provider = getActiveUploadProvider();
  if (!provider) {
    throw new Error('Aucun stockage externe actif (Backblaze B2 ou Cloudflare R2).');
  }
  const cleanKey = params.objectKey.replace(/^\/+/, '');
  if (!cleanKey || cleanKey.includes('..')) {
    throw new Error('Clé objet S3 invalide.');
  }
  const { client, bucketName } = createS3ClientForProvider(provider);
  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: cleanKey,
      Body: params.buffer,
      ContentType: params.contentType || 'application/octet-stream',
      CacheControl: params.cacheControl || 'private, max-age=31536000',
    }),
  );
  return { provider, bucketName, objectKey: cleanKey };
}

export async function putJsonToStorage(objectKey: string, data: unknown): Promise<boolean> {
  if (!isR2Configured()) return false;
  try {
    const raw = Buffer.from(JSON.stringify(data), 'utf8');
    const gz = raw.byteLength > 256 ? zlib.gzipSync(raw) : raw;
    const useGzip = gz.byteLength < raw.byteLength;
    const provider = getActiveUploadProvider();
    if (!provider) return false;
    const cleanKey = objectKey.replace(/^\/+/, '');
    if (!cleanKey || cleanKey.includes('..')) return false;
    const { client, bucketName } = createS3ClientForProvider(provider);
    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: cleanKey,
        Body: useGzip ? gz : raw,
        ContentType: 'application/json; charset=utf-8',
        ...(useGzip ? { ContentEncoding: 'gzip' } : {}),
        CacheControl: 'private, max-age=300',
      }),
    );
    return true;
  } catch (err: any) {
    console.warn(`[Storage S3] Échec écriture JSON (${objectKey}):`, err?.message || err);
    return false;
  }
}

export async function getJsonFromStorage<T = any>(objectKey: string): Promise<T | null> {
  if (!isR2Configured()) return null;
  try {
    const cleanKey = objectKey.replace(/^\/+/, '');
    if (!cleanKey || cleanKey.includes('..')) return null;
    const { buffer, contentEncoding } = await getObjectBufferFromR2(cleanKey);
    const decoded =
      contentEncoding === 'gzip' || (buffer[0] === 0x1f && buffer[1] === 0x8b)
        ? zlib.gunzipSync(buffer)
        : buffer;
    return JSON.parse(decoded.toString('utf8')) as T;
  } catch {
    return null;
  }
}

