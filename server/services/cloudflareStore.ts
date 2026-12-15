import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';

export interface CloudflareCredentials {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl?: string;
}

export interface CloudflareStorageStatus {
  isConfigured: boolean;
  activeDriver: 'supabase' | 'cloudflare_r2';
  accountIdMasked?: string;
  bucketName?: string;
  publicUrl?: string;
  migrationCompleted: boolean;
  migrationStats?: {
    migratedAt: string;
    threadsCount: number;
    messagesCount: number;
    filesCount: number;
    totalBytes: number;
  };
  lastError?: string | null;
}

const CONFIG_FILE_PATH = path.resolve(process.cwd(), 'uploads', 'cloudflare-config.json');

let inMemoryConfig: {
  credentials: CloudflareCredentials | null;
  activeDriver: 'supabase' | 'cloudflare_r2';
  migrationCompleted: boolean;
  migrationStats?: {
    migratedAt: string;
    threadsCount: number;
    messagesCount: number;
    filesCount: number;
    totalBytes: number;
  };
} = {
  credentials: null,
  activeDriver: 'supabase',
  migrationCompleted: false,
};

function loadPersistedConfigSync() {
  try {
    if (fsSync.existsSync(CONFIG_FILE_PATH)) {
      const raw = fsSync.readFileSync(CONFIG_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        inMemoryConfig = {
          credentials: parsed.credentials || null,
          activeDriver: parsed.activeDriver || 'supabase',
          migrationCompleted: Boolean(parsed.migrationCompleted),
          migrationStats: parsed.migrationStats,
        };
      }
    }
  } catch {
    // fallback to memory
  }
}

loadPersistedConfigSync();

async function savePersistedConfig() {
  try {
    const dir = path.dirname(CONFIG_FILE_PATH);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(CONFIG_FILE_PATH, JSON.stringify(inMemoryConfig, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Impossible de sauvegarder la configuration Cloudflare R2 sur disque:', err);
  }
}

export function getDynamicR2Config(): CloudflareCredentials {
  if (inMemoryConfig.credentials?.accountId && inMemoryConfig.credentials?.accessKeyId) {
    return inMemoryConfig.credentials;
  }
  return {
    accountId: (process.env.R2_ACCOUNT_ID || '').trim(),
    accessKeyId: (process.env.R2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    bucketName: (process.env.R2_BUCKET_NAME || '').trim(),
    publicUrl: (process.env.R2_PUBLIC_URL || '').trim(),
  };
}

export function isCloudflareConfigured(): boolean {
  const cfg = getDynamicR2Config();
  return Boolean(cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName);
}

export function getActiveStorageDriver(): 'supabase' | 'cloudflare_r2' {
  if (isCloudflareConfigured() && inMemoryConfig.activeDriver === 'cloudflare_r2') {
    return 'cloudflare_r2';
  }
  return 'supabase';
}

export function getCloudflareStatus(): CloudflareStorageStatus {
  const cfg = getDynamicR2Config();
  const configured = isCloudflareConfigured();
  const maskedAcc = cfg.accountId
    ? `${cfg.accountId.slice(0, 4)}...${cfg.accountId.slice(-4)}`
    : undefined;

  return {
    isConfigured: configured,
    activeDriver: configured && inMemoryConfig.activeDriver === 'cloudflare_r2' ? 'cloudflare_r2' : 'supabase',
    accountIdMasked: maskedAcc,
    bucketName: cfg.bucketName || undefined,
    publicUrl: cfg.publicUrl || undefined,
    migrationCompleted: inMemoryConfig.migrationCompleted,
    migrationStats: inMemoryConfig.migrationStats,
  };
}

export async function testCloudflareConnection(creds: CloudflareCredentials): Promise<{ ok: boolean; message: string }> {
  try {
    const client = new S3Client({
      region: 'auto',
      endpoint: `https://${creds.accountId.trim()}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: creds.accessKeyId.trim(),
        secretAccessKey: creds.secretAccessKey.trim(),
      },
    });

    await client.send(new HeadBucketCommand({ Bucket: creds.bucketName.trim() }));
    return { ok: true, message: `Connexion Cloudflare R2 réussie pour le bucket « ${creds.bucketName} ».` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Erreur lors du test de connexion Cloudflare R2.' };
  }
}

export async function updateCloudflareConfig(creds: CloudflareCredentials): Promise<CloudflareStorageStatus> {
  const test = await testCloudflareConnection(creds);
  if (!test.ok) {
    throw new Error(`Validation Cloudflare échouée : ${test.message}`);
  }

  inMemoryConfig.credentials = {
    accountId: creds.accountId.trim(),
    accessKeyId: creds.accessKeyId.trim(),
    secretAccessKey: creds.secretAccessKey.trim(),
    bucketName: creds.bucketName.trim(),
    publicUrl: creds.publicUrl?.trim() || '',
  };

  await savePersistedConfig();
  return getCloudflareStatus();
}

export async function executeMigrationToCloudflare(params: {
  threads: any[];
  files: { filename: string; mimeType: string; buffer: Buffer; organizationId: string }[];
}): Promise<{
  success: boolean;
  migratedThreads: number;
  migratedMessages: number;
  migratedFiles: number;
  totalMegabytes: number;
  activeDriver: 'cloudflare_r2';
}> {
  if (!isCloudflareConfigured()) {
    throw new Error('Veuillez d’abord renseigner et tester vos clés Cloudflare R2 avant de migrer.');
  }

  const cfg = getDynamicR2Config();
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });

  let totalBytes = 0;
  let messagesCount = 0;

  // 1. Compress & upload threads JSON shards to Cloudflare R2
  for (const thread of params.threads) {
    messagesCount += Array.isArray(thread.messages) ? thread.messages.length : 0;
    const jsonStr = JSON.stringify(thread);
    const compressed = zlib.gzipSync(Buffer.from(jsonStr, 'utf-8'));
    totalBytes += compressed.byteLength;

    const shardKey = `orgs/${thread.organizationId || 'default'}/chats/${thread.id}.json.gz`;
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: shardKey,
        Body: compressed,
        ContentType: 'application/gzip',
        Metadata: {
          thread_id: thread.id,
          org_id: thread.organizationId || 'default',
          migrated_at: new Date().toISOString(),
        },
      }),
    );
  }

  // 2. Upload file binaries to Cloudflare R2
  let filesCount = 0;
  for (const f of params.files) {
    totalBytes += f.buffer.byteLength;
    const safeOrg = (f.organizationId || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = f.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `orgs/${safeOrg}/deliverables/${crypto.randomUUID()}-${safeName}`;

    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: objectKey,
        Body: f.buffer,
        ContentType: f.mimeType,
        Metadata: {
          organization_id: safeOrg,
          migrated: 'true',
        },
      }),
    );
    filesCount++;
  }

  // 3. Complete cutover
  inMemoryConfig.activeDriver = 'cloudflare_r2';
  inMemoryConfig.migrationCompleted = true;
  inMemoryConfig.migrationStats = {
    migratedAt: new Date().toISOString(),
    threadsCount: params.threads.length,
    messagesCount,
    filesCount,
    totalBytes,
  };

  await savePersistedConfig();

  return {
    success: true,
    migratedThreads: params.threads.length,
    migratedMessages: messagesCount,
    migratedFiles: filesCount,
    totalMegabytes: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    activeDriver: 'cloudflare_r2',
  };
}
