import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'node:crypto';
import path from 'node:path';
import type { AssetCategory } from '../../src/shared/types.ts';

import { getDynamicR2Config } from './cloudflareStore.ts';

let cachedR2Client: S3Client | null = null;
let cachedR2ConfigFingerprint = '';

export function getR2Config() {
  const dynamic = getDynamicR2Config();
  if (dynamic.accountId && dynamic.accessKeyId) {
    return dynamic;
  }
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim();
  return { accountId, accessKeyId, secretAccessKey, bucketName, publicUrl };
}

export function isR2Configured(): boolean {
  const cfg = getR2Config();
  return Boolean(cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName);
}

function getR2Client(): S3Client {
  const cfg = getR2Config();
  if (!isR2Configured()) {
    throw new Error('Le coffre de stockage sécurisé est momentanément indisponible.');
  }
  const fingerprint = `${cfg.accountId}|${cfg.accessKeyId}|${cfg.secretAccessKey}|${cfg.bucketName}`;
  if (!cachedR2Client || cachedR2ConfigFingerprint !== fingerprint) {
    cachedR2Client = new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedR2ConfigFingerprint = fingerprint;
  }
  return cachedR2Client;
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

export function validateAssetFile(mimeType: string, sizeBytes: number): void {
  const normalized = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalized) && !normalized.startsWith('text/')) {
    throw new Error(`Type de fichier non autorisé pour le stockage sécurisé : ${mimeType}`);
  }
  const maxBytes = 50 * 1024 * 1024; // 50 MB max single upload
  if (sizeBytes <= 0 || sizeBytes > maxBytes) {
    throw new Error('Taille de fichier invalide (limite : 50 Mo).');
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
}) {
  validateAssetFile(params.mimeType, params.buffer.byteLength);
  const cfg = getR2Config();
  const client = getR2Client();

  const safeOrg = params.organizationId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = sanitizeObjectFilename(params.filename);
  const objectKey = `orgs/${safeOrg}/${params.category}/${crypto.randomUUID()}-${safeName}`;
  const sha256Checksum = crypto.createHash('sha256').update(params.buffer).digest('hex');

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucketName,
      Key: objectKey,
      Body: params.buffer,
      ContentType: params.mimeType,
      Metadata: {
        organization_id: safeOrg,
        category: params.category,
        sha256: sha256Checksum,
      },
    }),
  );

  const signedUrl = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: cfg.bucketName,
      Key: objectKey,
    }),
    { expiresIn: 3600 },
  );

  return {
    r2Bucket: cfg.bucketName,
    r2ObjectKey: objectKey,
    sha256Checksum,
    signedUrl,
    sizeBytes: params.buffer.byteLength,
  };
}

export async function createSignedReadUrlR2(
  objectKey: string,
  expiresInSeconds = 3600,
  downloadFilename?: string,
) {
  const cfg = getR2Config();
  const client = getR2Client();
  const safeName = downloadFilename ? sanitizeObjectFilename(downloadFilename) : null;
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: cfg.bucketName,
      Key: objectKey,
      ...(safeName
        ? { ResponseContentDisposition: `attachment; filename="${safeName}"` }
        : {}),
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function getObjectBufferFromR2(objectKey: string): Promise<{
  buffer: Buffer;
  contentType: string;
}> {
  const cfg = getR2Config();
  const client = getR2Client();
  const resp = await client.send(
    new GetObjectCommand({
      Bucket: cfg.bucketName,
      Key: objectKey,
    }),
  );
  if (!resp.Body) {
    throw new Error('Objet R2 introuvable ou vide.');
  }
  const bytes = await resp.Body.transformToByteArray();
  return {
    buffer: Buffer.from(bytes),
    contentType: resp.ContentType || 'application/octet-stream',
  };
}

export async function deleteObjectFromR2(objectKey: string) {
  const cfg = getR2Config();
  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: cfg.bucketName,
      Key: objectKey,
    }),
  );
}
