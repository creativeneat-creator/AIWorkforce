import crypto from 'node:crypto';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';

export type VaultSecretKind = 'cms_token' | 'byom_api_key' | 'gateway_secret' | 'platform_secret';

interface EncryptedPayload {
  encryptedPayload: string;
  ivHex: string;
  authTagHex: string;
  keyMasked: string;
}

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let vaultFallbackWarned = false;

function getVaultMasterKey(): Buffer {
  const dedicated = (process.env.VAULT_ENCRYPTION_KEY || '').trim();
  if (dedicated) {
    return crypto.scryptSync(dedicated, 'universal-ai-workforce-vault-v1', 32);
  }
  const legacyServiceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (legacyServiceRole) {
    if (!vaultFallbackWarned) {
      vaultFallbackWarned = true;
      console.warn(
        '[Vault] VAULT_ENCRYPTION_KEY non configuré : repli temporaire actif. Définissez VAULT_ENCRYPTION_KEY en production pour garantir l’indépendance des clés chiffrées.',
      );
    }
    return crypto.scryptSync(legacyServiceRole, 'universal-ai-workforce-vault-v1', 32);
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('VAULT_ENCRYPTION_KEY requis en production pour chiffrer les secrets.');
  }
  return EPHEMERAL_FALLBACK_KEY;
}

export function maskSecret(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}

export function encryptSecretValue(plaintext: string): EncryptedPayload {
  const iv = crypto.randomBytes(12);
  const key = getVaultMasterKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encryptedPayload: encrypted.toString('base64'),
    ivHex: iv.toString('hex'),
    authTagHex: tag.toString('hex'),
    keyMasked: maskSecret(plaintext),
  };
}

export function decryptSecretValue(payload: {
  encryptedPayload: string;
  ivHex: string;
  authTagHex: string;
}): string {
  const key = getVaultMasterKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(payload.ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(payload.authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.encryptedPayload, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

const previewVault = new Map<string, EncryptedPayload>();

const lastPersistedHashes = new Map<string, string>();

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function vaultMapKey(organizationId: string, kind: VaultSecretKind, targetId: string) {
  return `${organizationId}:${kind}:${targetId}`;
}

function shouldUsePlatformVault(organizationId: string, kind: VaultSecretKind): boolean {
  return !UUID_RE.test(organizationId) || kind === 'gateway_secret' || kind === 'platform_secret';
}

export async function storeVaultSecret(input: {
  organizationId: string;
  kind: VaultSecretKind;
  targetId: string;
  plaintext: string;
}): Promise<string> {
  const clean = input.plaintext.trim();
  if (!clean) return '';
  const mapKey = vaultMapKey(input.organizationId, input.kind, input.targetId);
  const nextHash = sha256Hex(clean);
  if (lastPersistedHashes.get(mapKey) === nextHash) {
    return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
  }

  const sealed = encryptSecretValue(clean);
  const admin = getSupabaseAdmin();

  if (!admin) {
    previewVault.set(mapKey, sealed);
    lastPersistedHashes.set(mapKey, nextHash);
    return sealed.keyMasked;
  }

  if (shouldUsePlatformVault(input.organizationId, input.kind)) {
    const { error } = await admin.from('platform_secrets_vault').upsert(
      {
        scope_id: input.organizationId,
        secret_kind: input.kind,
        target_id: input.targetId,
        encrypted_payload: sealed.encryptedPayload,
        iv_hex: sealed.ivHex,
        auth_tag_hex: sealed.authTagHex,
        key_masked: sealed.keyMasked,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'scope_id,secret_kind,target_id' },
    );
    if (error) {
      if (isMissingSchemaTableError(error)) {
        previewVault.set(mapKey, sealed);
      } else {
        console.error('[Vault] Erreur sauvegarde platform_secrets_vault:', error.message);
        throw new Error(`Impossible de sauvegarder le secret dans le coffre : ${error.message}`);
      }
    }
    lastPersistedHashes.set(mapKey, nextHash);
    return sealed.keyMasked;
  }

  const { error } = await admin.from('organization_secrets_vault').upsert(
    {
      organization_id: input.organizationId,
      secret_kind: input.kind,
      target_id: input.targetId,
      encrypted_payload: sealed.encryptedPayload,
      iv_hex: sealed.ivHex,
      auth_tag_hex: sealed.authTagHex,
      key_masked: sealed.keyMasked,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id,secret_kind,target_id' },
  );

  if (error) {
    if (isMissingSchemaTableError(error)) {
      previewVault.set(mapKey, sealed);
    } else {
      console.error('[Vault] Erreur sauvegarde organization_secrets_vault:', error.message);
      throw new Error(`Impossible de sauvegarder le secret d’organisation : ${error.message}`);
    }
  }
  lastPersistedHashes.set(mapKey, nextHash);
  return sealed.keyMasked;
}

export async function readVaultSecret(input: {
  organizationId: string;
  kind: VaultSecretKind;
  targetId: string;
}): Promise<string | undefined> {
  const mapKey = vaultMapKey(input.organizationId, input.kind, input.targetId);
  const admin = getSupabaseAdmin();

  if (admin) {
    if (shouldUsePlatformVault(input.organizationId, input.kind)) {
      const { data } = await admin
        .from('platform_secrets_vault')
        .select('encrypted_payload, iv_hex, auth_tag_hex')
        .eq('scope_id', input.organizationId)
        .eq('secret_kind', input.kind)
        .eq('target_id', input.targetId)
        .maybeSingle();

      if (data?.encrypted_payload) {
        try {
          return decryptSecretValue({
            encryptedPayload: data.encrypted_payload,
            ivHex: data.iv_hex,
            authTagHex: data.auth_tag_hex,
          });
        } catch {
          return undefined;
        }
      }
    } else {
      const { data } = await admin
        .from('organization_secrets_vault')
        .select('encrypted_payload, iv_hex, auth_tag_hex')
        .eq('organization_id', input.organizationId)
        .eq('secret_kind', input.kind)
        .eq('target_id', input.targetId)
        .maybeSingle();

      if (data?.encrypted_payload) {
        try {
          return decryptSecretValue({
            encryptedPayload: data.encrypted_payload,
            ivHex: data.iv_hex,
            authTagHex: data.auth_tag_hex,
          });
        } catch {
          return undefined;
        }
      }
    }
  }

  const cached = previewVault.get(mapKey);
  if (!cached) return undefined;
  try {
    return decryptSecretValue(cached);
  } catch {
    return undefined;
  }
}

export async function deleteVaultSecret(input: {
  organizationId: string;
  kind: VaultSecretKind;
  targetId: string;
}): Promise<void> {
  previewVault.delete(vaultMapKey(input.organizationId, input.kind, input.targetId));
  const admin = getSupabaseAdmin();
  if (!admin) return;
  if (shouldUsePlatformVault(input.organizationId, input.kind)) {
    await admin
      .from('platform_secrets_vault')
      .delete()
      .eq('scope_id', input.organizationId)
      .eq('secret_kind', input.kind)
      .eq('target_id', input.targetId);
  } else {
    await admin
      .from('organization_secrets_vault')
      .delete()
      .eq('organization_id', input.organizationId)
      .eq('secret_kind', input.kind)
      .eq('target_id', input.targetId);
  }
}
