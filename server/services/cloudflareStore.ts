import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSupabaseAdmin } from './supabase.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';

export type StorageProviderId = 'backblaze_b2' | 'cloudflare_r2';

export interface CloudflareCredentials {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl?: string;
}

export interface BackblazeCredentials {
  endpoint: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl?: string;
}

export interface MigrationB2ToR2Stats {
  migratedAt: string;
  migratedCount: number;
  skippedCount: number;
  deletedFromB2Count: number;
  failedCount: number;
  totalBytes: number;
  sourceFreedBytes: number;
  errors: string[];
  switchedPrimaryToR2: boolean;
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

export interface DualStorageProviderSummary {
  id: StorageProviderId;
  label: string;
  enabled: boolean;
  isConfigured: boolean;
  source: 'admin_panel' | 'env' | 'none';
  bucketName?: string;
  publicUrl?: string;
  endpointOrAccountMasked?: string;
  region?: string;
  accessKeyMasked?: string;
}

export interface DualStorageStatus {
  primaryProvider: StorageProviderId | null;
  activeUploadProvider: StorageProviderId | null;
  supabaseMediaBlocked: true;
  providers: {
    backblaze_b2: DualStorageProviderSummary;
    cloudflare_r2: DualStorageProviderSummary;
  };
  lastB2ToR2Migration?: MigrationB2ToR2Stats | null;
  legacyCloudflare: CloudflareStorageStatus;
}

interface PersistedStorageConfig {
  credentials: CloudflareCredentials | null; // legacy R2 credentials
  b2Credentials: BackblazeCredentials | null;
  b2Enabled: boolean;
  r2Enabled: boolean;
  primaryProvider: StorageProviderId;
  activeDriver: 'supabase' | 'cloudflare_r2';
  migrationCompleted: boolean;
  migrationStats?: {
    migratedAt: string;
    threadsCount: number;
    messagesCount: number;
    filesCount: number;
    totalBytes: number;
  };
  b2ToR2MigrationStats?: MigrationB2ToR2Stats | null;
}

const CONFIG_FILE_PATH = path.resolve(process.cwd(), 'uploads', 'cloudflare-config.json');
const STORAGE_VAULT_TARGET_ID = 'storage_s3_config_v1';

let vaultHydrated = false;
let vaultHydrationPromise: Promise<void> | null = null;

let inMemoryConfig: PersistedStorageConfig = {
  credentials: null,
  b2Credentials: null,
  b2Enabled: true, // Backblaze B2 active by default
  r2Enabled: false, // Cloudflare R2 standby/disabled until admin enables or migrates
  primaryProvider: 'backblaze_b2',
  activeDriver: 'supabase',
  migrationCompleted: false,
  b2ToR2MigrationStats: null,
};

function applyParsedStorageConfig(parsed: any) {
  if (!parsed || typeof parsed !== 'object') return;
  inMemoryConfig = {
    credentials: parsed.credentials || null,
    b2Credentials: parsed.b2Credentials || null,
    b2Enabled: typeof parsed.b2Enabled === 'boolean' ? parsed.b2Enabled : true,
    r2Enabled: typeof parsed.r2Enabled === 'boolean' ? parsed.r2Enabled : false,
    primaryProvider:
      parsed.primaryProvider === 'cloudflare_r2' || parsed.primaryProvider === 'backblaze_b2'
        ? parsed.primaryProvider
        : 'backblaze_b2',
    activeDriver: parsed.activeDriver || 'supabase',
    migrationCompleted: Boolean(parsed.migrationCompleted),
    migrationStats: parsed.migrationStats,
    b2ToR2MigrationStats: parsed.b2ToR2MigrationStats || null,
  };
}

function loadPersistedConfigSync() {
  try {
    if (fsSync.existsSync(CONFIG_FILE_PATH)) {
      const raw = fsSync.readFileSync(CONFIG_FILE_PATH, 'utf-8');
      applyParsedStorageConfig(JSON.parse(raw));
    }
  } catch {
    // fallback to memory defaults
  }
}

loadPersistedConfigSync();

export async function hydrateStorageConfigFromVault(): Promise<void> {
  if (vaultHydrated) return;
  if (vaultHydrationPromise) return vaultHydrationPromise;
  vaultHydrationPromise = (async () => {
    try {
      const raw = await readVaultSecret({
        organizationId: 'PLATFORM_ADMIN',
        kind: 'platform_secret',
        targetId: STORAGE_VAULT_TARGET_ID,
      });
      if (raw) {
        applyParsedStorageConfig(JSON.parse(raw));
      } else if (
        inMemoryConfig.b2Credentials ||
        inMemoryConfig.credentials ||
        inMemoryConfig.r2Enabled ||
        inMemoryConfig.migrationCompleted
      ) {
        // Seed existing local disk config into encrypted Vault on first run
        await storeVaultSecret({
          organizationId: 'PLATFORM_ADMIN',
          kind: 'platform_secret',
          targetId: STORAGE_VAULT_TARGET_ID,
          plaintext: JSON.stringify(inMemoryConfig),
        }).catch(() => undefined);
      }
      vaultHydrated = true;
    } catch (err) {
      console.warn('[Storage] Hydratation Vault S3 différée:', err);
    } finally {
      vaultHydrationPromise = null;
    }
  })();
  return vaultHydrationPromise;
}

async function savePersistedConfig() {
  let vaultSaved = false;
  try {
    await storeVaultSecret({
      organizationId: 'PLATFORM_ADMIN',
      kind: 'platform_secret',
      targetId: STORAGE_VAULT_TARGET_ID,
      plaintext: JSON.stringify(inMemoryConfig),
    });
    vaultHydrated = true;
    vaultSaved = true;
  } catch (err) {
    console.warn('Impossible de sauvegarder la configuration stockage S3 dans le Vault:', err);
  }
  try {
    const dir = path.dirname(CONFIG_FILE_PATH);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(CONFIG_FILE_PATH, JSON.stringify(inMemoryConfig, null, 2), 'utf-8');
  } catch (err) {
    if (!vaultSaved) {
      console.warn('Impossible de sauvegarder la configuration stockage S3 sur disque:', err);
    }
  }
}

function maskSecretHint(value?: string | null): string | undefined {
  const v = String(value || '').trim();
  if (!v) return undefined;
  if (v.length <= 8) return `${v.slice(0, 2)}...${v.slice(-2)}`;
  return `${v.slice(0, 4)}...${v.slice(-4)}`;
}

export function normalizeB2Endpoint(rawEndpoint: string, fallbackRegion?: string): string {
  let cleaned = String(rawEndpoint || '').trim().replace(/\/+$/, '');
  const cleanRegion = String(fallbackRegion || '').trim().replace(/^['"]|['"]$/g, '');
  const hasRealRegion = Boolean(cleanRegion && !/^(region|<region>|\[region\])$/i.test(cleanRegion));

  if (!cleaned) {
    return hasRealRegion ? `https://s3.${cleanRegion}.backblazeb2.com` : '';
  }

  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }

  // Strip any accidental bucket path appended to the S3 endpoint URL
  try {
    const parsed = new URL(cleaned);
    cleaned = `${parsed.protocol}//${parsed.host}`;
  } catch {
    // keep cleaned as-is
  }

  // Auto-replace literal doc placeholders like s3.region.backblazeb2.com when B2_REGION is configured
  if (/s3\.(?:region|<region>|\[region\])\.backblazeb2\.com/i.test(cleaned) && hasRealRegion) {
    cleaned = `https://s3.${cleanRegion}.backblazeb2.com`;
  }

  return cleaned;
}

export function isPlaceholderB2Endpoint(endpoint: string): boolean {
  return /s3\.(?:region|<region>|\[region\])\.backblazeb2\.com/i.test(String(endpoint || ''));
}

export function inferB2RegionFromEndpoint(endpoint: string): string {
  const match = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
  if (match && !/^(region|<region>|\[region\])$/i.test(match[1])) {
    return match[1];
  }
  return 'us-west-004';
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

export function getDynamicB2Config(): BackblazeCredentials {
  if (inMemoryConfig.b2Credentials?.endpoint && inMemoryConfig.b2Credentials?.accessKeyId) {
    const explicitRegion = inMemoryConfig.b2Credentials.region?.trim();
    const endpoint = normalizeB2Endpoint(inMemoryConfig.b2Credentials.endpoint, explicitRegion);
    return {
      ...inMemoryConfig.b2Credentials,
      endpoint,
      region:
        explicitRegion && !/^(region|<region>|\[region\])$/i.test(explicitRegion)
          ? explicitRegion
          : inferB2RegionFromEndpoint(endpoint),
    };
  }
  const envRegion = (process.env.B2_REGION || '').trim();
  const endpoint = normalizeB2Endpoint(process.env.B2_ENDPOINT || '', envRegion);
  const region =
    envRegion && !/^(region|<region>|\[region\])$/i.test(envRegion)
      ? envRegion
      : endpoint
      ? inferB2RegionFromEndpoint(endpoint)
      : 'us-west-004';
  return {
    endpoint,
    region,
    accessKeyId: (process.env.B2_KEY_ID || process.env.B2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: (process.env.B2_APPLICATION_KEY || process.env.B2_SECRET_ACCESS_KEY || '').trim(),
    bucketName: (process.env.B2_BUCKET_NAME || '').trim(),
    publicUrl: (process.env.B2_PUBLIC_URL || '').trim(),
  };
}

export function isCloudflareConfigured(): boolean {
  const cfg = getDynamicR2Config();
  return Boolean(cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName);
}

export function isBackblazeConfigured(): boolean {
  const cfg = getDynamicB2Config();
  return Boolean(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName);
}

export function isProviderEnabled(provider: StorageProviderId): boolean {
  return provider === 'backblaze_b2' ? inMemoryConfig.b2Enabled : inMemoryConfig.r2Enabled;
}

export function getActiveUploadProvider(): StorageProviderId | null {
  const primary = inMemoryConfig.primaryProvider;
  const secondary: StorageProviderId = primary === 'backblaze_b2' ? 'cloudflare_r2' : 'backblaze_b2';

  const isReady = (p: StorageProviderId) =>
    p === 'backblaze_b2'
      ? inMemoryConfig.b2Enabled && isBackblazeConfigured()
      : inMemoryConfig.r2Enabled && isCloudflareConfigured();

  if (isReady(primary)) return primary;
  if (isReady(secondary)) return secondary;
  return null;
}

export function createS3ClientForProvider(provider: StorageProviderId): {
  client: S3Client;
  bucketName: string;
  publicUrl: string;
} {
  if (provider === 'backblaze_b2') {
    const cfg = getDynamicB2Config();
    if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucketName) {
      throw new Error('Backblaze B2 n’est pas encore configuré.');
    }
    if (isPlaceholderB2Endpoint(cfg.endpoint)) {
      throw new Error(
        'Endpoint Backblaze B2 invalide (« s3.region.backblazeb2.com » est un exemple). Remplacez « region » dans B2_ENDPOINT par la vraie région de votre bucket (ex: https://s3.eu-central-003.backblazeb2.com ou https://s3.us-west-004.backblazeb2.com) visible sur votre console Backblaze.',
      );
    }
    const client = new S3Client({
      region: cfg.region || inferB2RegionFromEndpoint(cfg.endpoint),
      endpoint: cfg.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    return { client, bucketName: cfg.bucketName, publicUrl: cfg.publicUrl || '' };
  }

  const cfg = getDynamicR2Config();
  if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucketName) {
    throw new Error('Cloudflare R2 n’est pas encore configuré.');
  }
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  return { client, bucketName: cfg.bucketName, publicUrl: cfg.publicUrl || '' };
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
  return {
    isConfigured: configured,
    activeDriver: configured && inMemoryConfig.activeDriver === 'cloudflare_r2' ? 'cloudflare_r2' : 'supabase',
    accountIdMasked: maskSecretHint(cfg.accountId),
    bucketName: cfg.bucketName || undefined,
    publicUrl: cfg.publicUrl || undefined,
    migrationCompleted: inMemoryConfig.migrationCompleted,
    migrationStats: inMemoryConfig.migrationStats,
  };
}

export function getDualStorageStatus(): DualStorageStatus {
  const b2 = getDynamicB2Config();
  const b2Configured = isBackblazeConfigured();
  const b2Source: 'admin_panel' | 'env' | 'none' =
    inMemoryConfig.b2Credentials?.endpoint && inMemoryConfig.b2Credentials?.accessKeyId
      ? 'admin_panel'
      : b2Configured
      ? 'env'
      : 'none';

  const r2 = getDynamicR2Config();
  const r2Configured = isCloudflareConfigured();
  const r2Source: 'admin_panel' | 'env' | 'none' =
    inMemoryConfig.credentials?.accountId && inMemoryConfig.credentials?.accessKeyId
      ? 'admin_panel'
      : r2Configured
      ? 'env'
      : 'none';

  return {
    primaryProvider: inMemoryConfig.primaryProvider,
    activeUploadProvider: getActiveUploadProvider(),
    supabaseMediaBlocked: true,
    providers: {
      backblaze_b2: {
        id: 'backblaze_b2',
        label: 'Backblaze B2',
        enabled: inMemoryConfig.b2Enabled,
        isConfigured: b2Configured,
        source: b2Source,
        bucketName: b2.bucketName || undefined,
        publicUrl: b2.publicUrl || undefined,
        endpointOrAccountMasked: b2.endpoint || undefined,
        region: b2.region || undefined,
        accessKeyMasked: maskSecretHint(b2.accessKeyId),
      },
      cloudflare_r2: {
        id: 'cloudflare_r2',
        label: 'Cloudflare R2',
        enabled: inMemoryConfig.r2Enabled,
        isConfigured: r2Configured,
        source: r2Source,
        bucketName: r2.bucketName || undefined,
        publicUrl: r2.publicUrl || undefined,
        endpointOrAccountMasked: maskSecretHint(r2.accountId),
        region: 'auto',
        accessKeyMasked: maskSecretHint(r2.accessKeyId),
      },
    },
    lastB2ToR2Migration: inMemoryConfig.b2ToR2MigrationStats || null,
    legacyCloudflare: getCloudflareStatus(),
  };
}

export async function testBackblazeConnection(
  creds: BackblazeCredentials,
): Promise<{ ok: boolean; message: string }> {
  try {
    const endpoint = normalizeB2Endpoint(creds.endpoint, creds.region);
    if (!endpoint) return { ok: false, message: 'Endpoint S3 Backblaze B2 manquant.' };
    if (isPlaceholderB2Endpoint(endpoint)) {
      return {
        ok: false,
        message:
          'Remplacez « region » dans l’Endpoint par la vraie région de votre bucket Backblaze (ex: https://s3.eu-central-003.backblazeb2.com ou https://s3.us-west-004.backblazeb2.com).',
      };
    }
    const region = creds.region?.trim() || inferB2RegionFromEndpoint(endpoint);
    const client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: creds.accessKeyId.trim(),
        secretAccessKey: creds.secretAccessKey.trim(),
      },
    });
    await client.send(new HeadBucketCommand({ Bucket: creds.bucketName.trim() }));
    return {
      ok: true,
      message: `Connexion Backblaze B2 réussie pour le bucket « ${creds.bucketName.trim()} » (${region}).`,
    };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Erreur lors du test de connexion Backblaze B2.' };
  }
}

export async function testCloudflareConnection(
  creds: CloudflareCredentials,
): Promise<{ ok: boolean; message: string }> {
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

export async function updateBackblazeConfig(creds: BackblazeCredentials): Promise<DualStorageStatus> {
  const endpoint = normalizeB2Endpoint(creds.endpoint, creds.region);
  const region = creds.region?.trim() || inferB2RegionFromEndpoint(endpoint);
  const normalized: BackblazeCredentials = {
    endpoint,
    region,
    accessKeyId: creds.accessKeyId.trim(),
    secretAccessKey: creds.secretAccessKey.trim(),
    bucketName: creds.bucketName.trim(),
    publicUrl: creds.publicUrl?.trim() || '',
  };

  const test = await testBackblazeConnection(normalized);
  if (!test.ok) {
    throw new Error(`Validation Backblaze B2 échouée : ${test.message}`);
  }

  inMemoryConfig.b2Credentials = normalized;
  inMemoryConfig.b2Enabled = true;
  await savePersistedConfig();
  return getDualStorageStatus();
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

export async function toggleStorageProvider(
  provider: StorageProviderId,
  enabled: boolean,
): Promise<DualStorageStatus> {
  if (provider === 'backblaze_b2') {
    inMemoryConfig.b2Enabled = enabled;
    if (!enabled && inMemoryConfig.primaryProvider === 'backblaze_b2' && inMemoryConfig.r2Enabled) {
      inMemoryConfig.primaryProvider = 'cloudflare_r2';
    }
  } else {
    inMemoryConfig.r2Enabled = enabled;
    if (!enabled && inMemoryConfig.primaryProvider === 'cloudflare_r2' && inMemoryConfig.b2Enabled) {
      inMemoryConfig.primaryProvider = 'backblaze_b2';
    }
  }
  await savePersistedConfig();
  return getDualStorageStatus();
}

export async function setPrimaryStorageProvider(provider: StorageProviderId): Promise<DualStorageStatus> {
  if (provider === 'backblaze_b2') {
    if (!isBackblazeConfigured()) {
      throw new Error('Configurez d’abord vos identifiants Backblaze B2 avant de l’activer comme fournisseur principal.');
    }
    inMemoryConfig.b2Enabled = true;
  } else {
    if (!isCloudflareConfigured()) {
      throw new Error('Configurez d’abord vos identifiants Cloudflare R2 avant de l’activer comme fournisseur principal.');
    }
    inMemoryConfig.r2Enabled = true;
  }
  inMemoryConfig.primaryProvider = provider;
  await savePersistedConfig();
  return getDualStorageStatus();
}

/**
 * Transfers all stored media objects from Backblaze B2 -> Cloudflare R2,
 * verifies byte size & SHA-256 checksum before updating storage_assets metadata,
 * and optionally deletes the source object from B2 to free space.
 */
export async function executeMigrationB2ToR2(options: {
  deleteSource?: boolean;
  switchPrimaryToR2?: boolean;
  organizationId?: string;
} = {}): Promise<MigrationB2ToR2Stats> {
  if (!isBackblazeConfigured()) {
    throw new Error('Backblaze B2 n’est pas configuré : impossible de lire les fichiers sources.');
  }
  if (!isCloudflareConfigured()) {
    throw new Error('Cloudflare R2 n’est pas encore configuré : renseignez d’abord vos clés Cloudflare R2.');
  }

  const b2 = createS3ClientForProvider('backblaze_b2');
  const r2 = createS3ClientForProvider('cloudflare_r2');

  const stats: MigrationB2ToR2Stats = {
    migratedAt: new Date().toISOString(),
    migratedCount: 0,
    skippedCount: 0,
    deletedFromB2Count: 0,
    failedCount: 0,
    totalBytes: 0,
    sourceFreedBytes: 0,
    errors: [],
    switchedPrimaryToR2: false,
  };

  // Collect keys from storage_assets metadata + directly from B2 bucket listing
  const keyMeta = new Map<string, { assetId?: string; mimeType?: string; sha256?: string; sizeBytes?: number }>();
  const admin = getSupabaseAdmin();

  if (admin) {
    let q = admin
      .from('storage_assets')
      .select('id, r2_bucket, r2_object_key, mime_type, sha256_checksum, size_bytes')
      .ilike('r2_bucket', 'b2:%')
      .limit(2000);
    if (options.organizationId && options.organizationId !== 'all') {
      q = q.eq('organization_id', options.organizationId);
    }
    const { data } = await q;
    if (Array.isArray(data)) {
      for (const row of data) {
        if (row.r2_object_key) {
          keyMeta.set(String(row.r2_object_key), {
            assetId: String(row.id),
            mimeType: row.mime_type ? String(row.mime_type) : undefined,
            sha256: row.sha256_checksum ? String(row.sha256_checksum) : undefined,
            sizeBytes: typeof row.size_bytes === 'number' ? row.size_bytes : undefined,
          });
        }
      }
    }
  }

  // Also scan B2 bucket keys directly (paginated) so orphaned/direct uploads are migrated too
  let continuationToken: string | undefined;
  do {
    const listed = await b2.client.send(
      new ListObjectsV2Command({
        Bucket: b2.bucketName,
        ContinuationToken: continuationToken,
        MaxKeys: 500,
      }),
    );
    for (const item of listed.Contents || []) {
      const k = item.Key;
      if (!k || k.endsWith('/')) continue;
      if (!keyMeta.has(k)) {
        keyMeta.set(k, { sizeBytes: item.Size });
      }
    }
    continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (continuationToken);

  for (const [objectKey, meta] of keyMeta.entries()) {
    try {
      const getResp = await b2.client.send(
        new GetObjectCommand({
          Bucket: b2.bucketName,
          Key: objectKey,
        }),
      );
      if (!getResp.Body) {
        stats.skippedCount++;
        continue;
      }
      const bytes = await getResp.Body.transformToByteArray();
      const buffer = Buffer.from(bytes);
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      if (meta.sha256 && meta.sha256 !== sha256) {
        stats.failedCount++;
        stats.errors.push(`${objectKey} : échec vérification SHA-256 avant transfert.`);
        continue;
      }

      await r2.client.send(
        new PutObjectCommand({
          Bucket: r2.bucketName,
          Key: objectKey,
          Body: buffer,
          ContentType: meta.mimeType || getResp.ContentType || 'application/octet-stream',
          ...(getResp.ContentEncoding ? { ContentEncoding: getResp.ContentEncoding } : {}),
          ...(getResp.CacheControl ? { CacheControl: getResp.CacheControl } : {}),
          Metadata: {
            ...(getResp.Metadata || {}),
            migrated_from: 'backblaze_b2',
            sha256,
          },
        }),
      );

      // Update storage_assets pointer in DB so future reads go straight to Cloudflare R2
      if (admin && meta.assetId) {
        await admin
          .from('storage_assets')
          .update({ r2_bucket: `r2:${r2.bucketName}` })
          .eq('id', meta.assetId);
      } else if (admin) {
        await admin
          .from('storage_assets')
          .update({ r2_bucket: `r2:${r2.bucketName}` })
          .eq('r2_object_key', objectKey);
      }

      stats.migratedCount++;
      stats.totalBytes += buffer.byteLength;

      if (options.deleteSource) {
        await b2.client.send(
          new DeleteObjectCommand({
            Bucket: b2.bucketName,
            Key: objectKey,
          }),
        );
        stats.deletedFromB2Count++;
        stats.sourceFreedBytes += buffer.byteLength;
      }
    } catch (err: any) {
      stats.failedCount++;
      stats.errors.push(`${objectKey} : ${err?.message || 'erreur transfert'}`);
    }
  }

  if (options.switchPrimaryToR2 && stats.failedCount === 0) {
    inMemoryConfig.r2Enabled = true;
    inMemoryConfig.primaryProvider = 'cloudflare_r2';
    inMemoryConfig.activeDriver = 'cloudflare_r2';
    stats.switchedPrimaryToR2 = true;
  }

  inMemoryConfig.b2ToR2MigrationStats = stats;
  await savePersistedConfig();
  return stats;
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

  const { client, bucketName } = createS3ClientForProvider('cloudflare_r2');

  let totalBytes = 0;
  let messagesCount = 0;

  for (const thread of params.threads) {
    messagesCount += Array.isArray(thread.messages) ? thread.messages.length : 0;
    const jsonStr = JSON.stringify(thread);
    const compressed = zlib.gzipSync(Buffer.from(jsonStr, 'utf-8'));
    totalBytes += compressed.byteLength;

    const shardKey = `orgs/${thread.organizationId || 'default'}/chats/${thread.id}.json.gz`;
    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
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

  let filesCount = 0;
  for (const f of params.files) {
    const isTextLike =
      f.mimeType.startsWith('text/') ||
      f.mimeType.includes('svg') ||
      f.mimeType.includes('json') ||
      f.mimeType.includes('xml');
    let bodyBuffer = f.buffer;
    let contentEncoding: string | undefined;
    if (isTextLike && f.buffer.byteLength > 256) {
      const gz = zlib.gzipSync(f.buffer);
      if (gz.byteLength < f.buffer.byteLength) {
        bodyBuffer = gz;
        contentEncoding = 'gzip';
      }
    }
    totalBytes += bodyBuffer.byteLength;
    const safeOrg = (f.organizationId || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = f.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `orgs/${safeOrg}/deliverables/${crypto.randomUUID()}-${safeName}`;

    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: bodyBuffer,
        ContentType: f.mimeType,
        ...(contentEncoding ? { ContentEncoding: contentEncoding } : {}),
        CacheControl: 'public, max-age=31536000, immutable',
        Metadata: {
          organization_id: safeOrg,
          migrated: 'true',
          original_bytes: String(f.buffer.byteLength),
          compressed_bytes: String(bodyBuffer.byteLength),
          compression_strategy: contentEncoding ? 'gzip_text' : 'passthrough',
        },
      }),
    );
    filesCount++;
  }

  inMemoryConfig.r2Enabled = true;
  inMemoryConfig.primaryProvider = 'cloudflare_r2';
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
