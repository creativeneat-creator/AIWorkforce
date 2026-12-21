import crypto from 'node:crypto';
import type {
  AuthSecurityEventRecord,
  AuthSecuritySettings,
  CustomEmailDomainRule,
  DemoAccountRecord,
  DemoKey,
  EmailProviderConfigPublic,
  EmailProviderType,
  OAuthProviderConfigPublic,
  OAuthProviderId,
  TeamMemberRecord,
  TeamMemberRole,
  TwoFactorMethod,
  UserProfileDetails,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { decryptSecretValue, encryptSecretValue, maskSecret } from './vault.ts';
import type { EmailProviderRuntimeConfig, OtpPurpose } from './otpEngine.ts';
import { canonicalizeEmail } from './emailShield.ts';
import { isConfiguredPlatformAdminEmail, isOfficialDemoAdminEmail } from './adminIdentity.ts';

export interface InternalOAuthConfig {
  provider: OAuthProviderId;
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  secretMasked: string;
  scopes: string;
  source: 'admin_vault' | 'env' | 'unconfigured';
  updatedAt?: string;
}

interface InternalEmailProvider extends EmailProviderRuntimeConfig {
  secretMasked: string;
  isActive: boolean;
  lastTestedAt?: string | null;
  lastTestStatus?: string | null;
  createdAt: string;
}

interface InternalOtpChallenge {
  id: string;
  email: string;
  canonicalHash: string;
  purpose: OtpPurpose;
  codeHmacHash: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  requesterIp: string | null;
  expiresAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface InternalUser2faConfig {
  userId: string;
  method: TwoFactorMethod;
  enabled: boolean;
  totpSecret: string;
  recoveryCodesHashes: string[];
  lastUsedTotpStep: number | null;
  failedAttempts: number;
  lockedUntil: string | null;
  verifiedAt: string | null;
  updatedAt: string;
}

const DEFAULT_OAUTH_SCOPES: Record<OAuthProviderId, string> = {
  google: 'openid email profile',
  facebook: 'email public_profile',
  x: 'tweet.read users.read offline.access',
};

const DEFAULT_SECURITY_SETTINGS: AuthSecuritySettings = {
  otpRequiredOnSignup: true,
  otpRequiredOnLogin: false,
  otpExpiryMinutes: 10,
  otpMaxAttempts: 5,
  otpResendCooldownSeconds: 60,
  otpLockoutMinutes: 15,
  blockDisposableEmails: true,
  blockFakeAndTestEmails: true,
  blockDuplicateCanonicalEmails: true,
  verifyMxRecords: true,
  twoFactorPolicy: 'optional',
  updatedAt: new Date().toISOString(),
};

const DEFAULT_DEMOS: Record<DemoKey, DemoAccountRecord> = {
  admin: {
    demoKey: 'admin',
    displayName: 'Démo Administrateur',
    roleLabel: 'Administrateur Plateforme',
    description: 'Accès complet au Back-Office, gestion des clés OAuth, moteur OTP, bouclier e-mail et comptes démo.',
    demoEmail: 'demo.admin@workforce.demo',
    userId: null,
    organizationId: null,
    status: 'active',
    archivedAt: null,
    deletedAt: null,
    resetCount: 0,
    updatedAt: new Date().toISOString(),
  },
  enterprise: {
    demoKey: 'enterprise',
    displayName: 'Démo Entreprise',
    roleLabel: 'Directeur Organisation',
    description: 'Organisation multi-équipes pré-remplie avec départements IA, approbations et studio complet.',
    demoEmail: 'demo.entreprise@workforce.demo',
    userId: null,
    organizationId: null,
    status: 'active',
    archivedAt: null,
    deletedAt: null,
    resetCount: 0,
    updatedAt: new Date().toISOString(),
  },
  individual: {
    demoKey: 'individual',
    displayName: 'Démo Particulier',
    roleLabel: 'Compte Personnel',
    description: 'Espace individuel simplifié avec répétiteur adaptatif, studio créatif et coffre documentaire.',
    demoEmail: 'demo.particulier@workforce.demo',
    userId: null,
    organizationId: null,
    status: 'active',
    archivedAt: null,
    deletedAt: null,
    resetCount: 0,
    updatedAt: new Date().toISOString(),
  },
};

interface AuthSecMemStore {
  oauth: Map<OAuthProviderId, InternalOAuthConfig>;
  emailProviders: Map<string, InternalEmailProvider>;
  settings: AuthSecuritySettings;
  otpChallenges: InternalOtpChallenge[];
  canonicalEmails: Map<string, { userId: string | null; rawEmail: string; domain: string; emailVerified: boolean }>;
  user2fa: Map<string, InternalUser2faConfig>;
  demos: Map<DemoKey, DemoAccountRecord>;
  domainRules: Map<string, CustomEmailDomainRule>;
  events: AuthSecurityEventRecord[];
  userProfiles: Map<string, UserProfileDetails>;
  teamMembers: Map<string, TeamMemberRecord[]>;
  localPasswords: Map<string, string>;
}

const g = globalThis as typeof globalThis & {
  __authSecStore?: AuthSecMemStore;
};

function getMemStore(): AuthSecMemStore {
  if (!g.__authSecStore) {
    g.__authSecStore = {
      oauth: new Map(),
      emailProviders: new Map(),
      settings: { ...DEFAULT_SECURITY_SETTINGS },
      otpChallenges: [],
      canonicalEmails: new Map(),
      user2fa: new Map(),
      demos: new Map(
        (Object.keys(DEFAULT_DEMOS) as DemoKey[]).map((k) => [k, { ...DEFAULT_DEMOS[k] }]),
      ),
      domainRules: new Map(),
      events: [],
      userProfiles: new Map<string, UserProfileDetails>(),
      teamMembers: new Map<string, TeamMemberRecord[]>(),
      localPasswords: new Map<string, string>(),
    };
  }
  if (!g.__authSecStore.localPasswords) {
    g.__authSecStore.localPasswords = new Map<string, string>();
  }
  return g.__authSecStore;
}

export function getAppBaseUrl(): string {
  const raw = (process.env['APP_URL'] || 'http://localhost:3000').trim();
  return raw.replace(/\/+$/, '');
}

function getEnvOAuthFallback(provider: OAuthProviderId): { clientId: string; clientSecret: string } {
  if (provider === 'google') {
    return {
      clientId: (process.env['GOOGLE_CLIENT_ID'] || '').trim(),
      clientSecret: (process.env['GOOGLE_CLIENT_SECRET'] || '').trim(),
    };
  }
  if (provider === 'facebook') {
    return {
      clientId: (process.env['FACEBOOK_CLIENT_ID'] || '').trim(),
      clientSecret: (process.env['FACEBOOK_CLIENT_SECRET'] || '').trim(),
    };
  }
  return {
    clientId: (process.env['X_CLIENT_ID'] || '').trim(),
    clientSecret: (process.env['X_CLIENT_SECRET'] || '').trim(),
  };
}

export class AuthSecurityStore {
  async checkMigrationReady(): Promise<{ ready: boolean; missingTables: string[] }> {
    const admin = getSupabaseAdmin();
    if (!admin) return { ready: false, missingTables: [] };
    const tables = [
      'organizations',
      'agents',
      'platform_oauth_configs',
      'platform_email_provider_configs',
      'platform_auth_security_settings',
      'email_otp_challenges',
      'user_canonical_emails',
      'user_2fa_configs',
      'demo_accounts_registry',
      'disposable_email_domains_custom',
      'auth_security_events',
    ];
    const missingTables: string[] = [];
    await Promise.all(
      tables.map(async (tbl) => {
        const { error } = await admin.from(tbl).select('*').limit(1);
        if (error) {
          const msg = String(error.message || '').toLowerCase();
          if (
            error.code === '42P01' ||
            error.code === 'PGRST205' ||
            msg.includes('does not exist') ||
            msg.includes('schema cache') ||
            msg === ''
          ) {
            missingTables.push(tbl);
          }
        }
      }),
    );
    return { ready: missingTables.length === 0, missingTables };
  }

  // ==================== OAUTH CONFIGS ====================

  async getOAuthConfig(provider: OAuthProviderId): Promise<InternalOAuthConfig> {
    const mem = getMemStore();
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('platform_oauth_configs')
        .select('*')
        .eq('provider', provider)
        .maybeSingle();
      if (!error && data && data.client_id) {
        let secret = '';
        if (data.encrypted_client_secret && data.iv_hex && data.auth_tag_hex) {
          try {
            secret = decryptSecretValue({
              encryptedPayload: data.encrypted_client_secret,
              ivHex: data.iv_hex,
              authTagHex: data.auth_tag_hex,
            });
          } catch {
            secret = '';
          }
        }
        return {
          provider,
          enabled: Boolean(data.enabled),
          clientId: String(data.client_id),
          clientSecret: secret,
          secretMasked: String(data.secret_masked || ''),
          scopes: String(data.scopes || DEFAULT_OAUTH_SCOPES[provider]),
          source: 'admin_vault',
          updatedAt: data.updated_at,
        };
      }
    }

    const fromMem = mem.oauth.get(provider);
    if (fromMem && fromMem.clientId) {
      return fromMem;
    }

    const envCfg = getEnvOAuthFallback(provider);
    if (envCfg.clientId && envCfg.clientSecret) {
      return {
        provider,
        enabled: true,
        clientId: envCfg.clientId,
        clientSecret: envCfg.clientSecret,
        secretMasked: maskSecret(envCfg.clientSecret),
        scopes: DEFAULT_OAUTH_SCOPES[provider],
        source: 'env',
      };
    }

    return {
      provider,
      enabled: false,
      clientId: '',
      clientSecret: '',
      secretMasked: '',
      scopes: DEFAULT_OAUTH_SCOPES[provider],
      source: 'unconfigured',
    };
  }

  async listOAuthConfigsPublic(): Promise<OAuthProviderConfigPublic[]> {
    const providers: OAuthProviderId[] = ['google', 'facebook', 'x'];
    const baseUrl = getAppBaseUrl();
    const list = await Promise.all(providers.map((p) => this.getOAuthConfig(p)));
    return list.map((c) => ({
      provider: c.provider,
      enabled: c.enabled && Boolean(c.clientId && c.clientSecret),
      clientId: c.clientId,
      secretMasked: c.secretMasked,
      hasSecret: Boolean(c.clientSecret),
      scopes: c.scopes,
      callbackUrl: `${baseUrl}/auth/callback/${c.provider}`,
      source: c.source,
      updatedAt: c.updatedAt,
    }));
  }

  async saveOAuthConfig(input: {
    provider: OAuthProviderId;
    enabled: boolean;
    clientId: string;
    clientSecret?: string;
    scopes?: string;
  }): Promise<OAuthProviderConfigPublic> {
    const existing = await this.getOAuthConfig(input.provider);
    const nextSecret =
      input.clientSecret && input.clientSecret.trim()
        ? input.clientSecret.trim()
        : existing.clientSecret;
    const encrypted = nextSecret
      ? encryptSecretValue(nextSecret)
      : { encryptedPayload: '', ivHex: '', authTagHex: '', keyMasked: '' };
    const now = new Date().toISOString();
    const scopes = (input.scopes || existing.scopes || DEFAULT_OAUTH_SCOPES[input.provider]).trim();

    const record: InternalOAuthConfig = {
      provider: input.provider,
      enabled: input.enabled,
      clientId: input.clientId.trim(),
      clientSecret: nextSecret,
      secretMasked: encrypted.keyMasked,
      scopes,
      source: input.clientId.trim() ? 'admin_vault' : 'unconfigured',
      updatedAt: now,
    };

    getMemStore().oauth.set(input.provider, record);

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('platform_oauth_configs').upsert({
        provider: input.provider,
        enabled: input.enabled,
        client_id: input.clientId.trim(),
        encrypted_client_secret: encrypted.encryptedPayload,
        iv_hex: encrypted.ivHex,
        auth_tag_hex: encrypted.authTagHex,
        secret_masked: encrypted.keyMasked,
        scopes,
        updated_at: now,
      });
    }

    return {
      provider: record.provider,
      enabled: record.enabled && Boolean(record.clientId && record.clientSecret),
      clientId: record.clientId,
      secretMasked: record.secretMasked,
      hasSecret: Boolean(record.clientSecret),
      scopes: record.scopes,
      callbackUrl: `${getAppBaseUrl()}/auth/callback/${record.provider}`,
      source: record.source,
      updatedAt: now,
    };
  }

  // ==================== EMAIL PROVIDERS ====================

  async listEmailProvidersPublic(): Promise<EmailProviderConfigPublic[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('platform_email_provider_configs')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data.map((r) => ({
          id: r.id,
          providerType: r.provider_type,
          label: r.label,
          fromEmail: r.from_email,
          fromName: r.from_name,
          smtpHost: r.smtp_host,
          smtpPort: r.smtp_port,
          smtpSecure: r.smtp_secure,
          smtpUser: r.smtp_user,
          endpointUrl: r.endpoint_url,
          secretMasked: r.secret_masked || '',
          isActive: Boolean(r.is_active),
          lastTestedAt: r.last_tested_at,
          lastTestStatus: r.last_test_status,
          createdAt: r.created_at,
        }));
      }
    }

    return Array.from(getMemStore().emailProviders.values()).map((p) => ({
      id: p.id,
      providerType: p.providerType,
      label: p.label,
      fromEmail: p.fromEmail,
      fromName: p.fromName,
      smtpHost: p.smtpHost,
      smtpPort: p.smtpPort,
      smtpSecure: p.smtpSecure,
      smtpUser: p.smtpUser,
      endpointUrl: p.endpointUrl,
      secretMasked: p.secretMasked,
      isActive: p.isActive,
      lastTestedAt: p.lastTestedAt,
      lastTestStatus: p.lastTestStatus,
      createdAt: p.createdAt,
    }));
  }

  async getActiveEmailProviderRuntime(): Promise<EmailProviderRuntimeConfig | null> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('platform_email_provider_configs')
        .select('*')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();
      if (!error && data) {
        let secret = '';
        if (data.encrypted_secret && data.iv_hex && data.auth_tag_hex) {
          try {
            secret = decryptSecretValue({
              encryptedPayload: data.encrypted_secret,
              ivHex: data.iv_hex,
              authTagHex: data.auth_tag_hex,
            });
          } catch {
            secret = '';
          }
        }
        return {
          id: data.id,
          providerType: data.provider_type,
          label: data.label,
          fromEmail: data.from_email,
          fromName: data.from_name,
          smtpHost: data.smtp_host,
          smtpPort: data.smtp_port,
          smtpSecure: Boolean(data.smtp_secure),
          smtpUser: data.smtp_user,
          endpointUrl: data.endpoint_url,
          secretValue: secret,
        };
      }
    }

    const active = Array.from(getMemStore().emailProviders.values()).find((p) => p.isActive);
    return active || null;
  }

  async saveEmailProvider(input: {
    id?: string;
    providerType: EmailProviderType;
    label: string;
    fromEmail: string;
    fromName: string;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecure?: boolean;
    smtpUser?: string;
    endpointUrl?: string;
    secretValue?: string;
    isActive: boolean;
  }): Promise<EmailProviderConfigPublic> {
    const mem = getMemStore();
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const existingMem = mem.emailProviders.get(id);
    const plainSecret = input.secretValue?.trim() || existingMem?.secretValue || '';
    const enc = plainSecret
      ? encryptSecretValue(plainSecret)
      : { encryptedPayload: '', ivHex: '', authTagHex: '', keyMasked: existingMem?.secretMasked || '' };

    if (input.isActive) {
      for (const p of mem.emailProviders.values()) p.isActive = false;
    }

    const item: InternalEmailProvider = {
      id,
      providerType: input.providerType,
      label: input.label.trim(),
      fromEmail: input.fromEmail.trim(),
      fromName: input.fromName.trim() || 'Geniis',
      smtpHost: input.smtpHost?.trim() || null,
      smtpPort: input.smtpPort ? Number(input.smtpPort) : 587,
      smtpSecure: Boolean(input.smtpSecure),
      smtpUser: input.smtpUser?.trim() || null,
      endpointUrl: input.endpointUrl?.trim() || null,
      secretValue: plainSecret,
      secretMasked: enc.keyMasked,
      isActive: input.isActive,
      lastTestedAt: existingMem?.lastTestedAt || null,
      lastTestStatus: existingMem?.lastTestStatus || null,
      createdAt: existingMem?.createdAt || now,
    };
    mem.emailProviders.set(id, item);

    const admin = getSupabaseAdmin();
    if (admin) {
      if (input.isActive) {
        await admin.from('platform_email_provider_configs').update({ is_active: false }).neq('id', id);
      }
      await admin.from('platform_email_provider_configs').upsert({
        id,
        provider_type: item.providerType,
        label: item.label,
        from_email: item.fromEmail,
        from_name: item.fromName,
        smtp_host: item.smtpHost,
        smtp_port: item.smtpPort,
        smtp_secure: item.smtpSecure,
        smtp_user: item.smtpUser,
        endpoint_url: item.endpointUrl,
        encrypted_secret: enc.encryptedPayload,
        iv_hex: enc.ivHex,
        auth_tag_hex: enc.authTagHex,
        secret_masked: enc.keyMasked,
        is_active: item.isActive,
        updated_at: now,
      });
    }

    return {
      id: item.id,
      providerType: item.providerType,
      label: item.label,
      fromEmail: item.fromEmail,
      fromName: item.fromName,
      smtpHost: item.smtpHost,
      smtpPort: item.smtpPort,
      smtpSecure: item.smtpSecure,
      smtpUser: item.smtpUser,
      endpointUrl: item.endpointUrl,
      secretMasked: item.secretMasked,
      isActive: item.isActive,
      lastTestedAt: item.lastTestedAt,
      lastTestStatus: item.lastTestStatus,
      createdAt: item.createdAt,
    };
  }

  async activateEmailProvider(id: string): Promise<void> {
    const mem = getMemStore();
    for (const [k, v] of mem.emailProviders.entries()) {
      v.isActive = k === id;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('platform_email_provider_configs').update({ is_active: false }).neq('id', id);
      await admin.from('platform_email_provider_configs').update({ is_active: true }).eq('id', id);
    }
  }

  async deleteEmailProvider(id: string): Promise<void> {
    getMemStore().emailProviders.delete(id);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('platform_email_provider_configs').delete().eq('id', id);
    }
  }

  async recordEmailProviderTest(id: string, statusText: string): Promise<void> {
    const now = new Date().toISOString();
    const item = getMemStore().emailProviders.get(id);
    if (item) {
      item.lastTestedAt = now;
      item.lastTestStatus = statusText;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin
        .from('platform_email_provider_configs')
        .update({ last_tested_at: now, last_test_status: statusText })
        .eq('id', id);
    }
  }

  // ==================== SECURITY SETTINGS ====================

  async getSecuritySettings(): Promise<AuthSecuritySettings> {
    const cacheHolder = globalThis as typeof globalThis & {
      __authSecSettingsCache?: { value: AuthSecuritySettings; expiresAt: number };
    };
    const now = Date.now();
    if (cacheHolder.__authSecSettingsCache && cacheHolder.__authSecSettingsCache.expiresAt > now) {
      return cacheHolder.__authSecSettingsCache.value;
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('platform_auth_security_settings')
        .select('*')
        .eq('id', 'global')
        .maybeSingle();
      if (!error && data) {
        const parsed: AuthSecuritySettings = {
          otpRequiredOnSignup: true,
          otpRequiredOnLogin: Boolean(data.otp_required_on_login),
          otpExpiryMinutes: Number(data.otp_expiry_minutes || 10),
          otpMaxAttempts: Number(data.otp_max_attempts || 5),
          otpResendCooldownSeconds: Number(data.otp_resend_cooldown_seconds || 60),
          otpLockoutMinutes: Number(data.otp_lockout_minutes || 15),
          blockDisposableEmails: Boolean(data.block_disposable_emails),
          blockFakeAndTestEmails: Boolean(data.block_fake_and_test_emails),
          blockDuplicateCanonicalEmails: Boolean(data.block_duplicate_canonical_emails),
          verifyMxRecords: Boolean(data.verify_mx_records),
          twoFactorPolicy: (data.two_factor_policy || 'optional') as AuthSecuritySettings['twoFactorPolicy'],
          updatedAt: data.updated_at,
        };
        cacheHolder.__authSecSettingsCache = { value: parsed, expiresAt: now + 30 * 60_000 };
        return parsed;
      }
    }
    const fallback = { ...getMemStore().settings, otpRequiredOnSignup: true };
    cacheHolder.__authSecSettingsCache = { value: fallback, expiresAt: now + 5 * 60_000 };
    return fallback;
  }

  async updateSecuritySettings(patch: Partial<AuthSecuritySettings>): Promise<AuthSecuritySettings> {
    const cur = await this.getSecuritySettings();
    const next: AuthSecuritySettings = {
      otpRequiredOnSignup: true,
      otpRequiredOnLogin: patch.otpRequiredOnLogin ?? cur.otpRequiredOnLogin,
      otpExpiryMinutes: Math.min(30, Math.max(2, Number(patch.otpExpiryMinutes ?? cur.otpExpiryMinutes))),
      otpMaxAttempts: Math.min(10, Math.max(3, Number(patch.otpMaxAttempts ?? cur.otpMaxAttempts))),
      otpResendCooldownSeconds: Math.min(300, Math.max(30, Number(patch.otpResendCooldownSeconds ?? cur.otpResendCooldownSeconds))),
      otpLockoutMinutes: Math.min(120, Math.max(5, Number(patch.otpLockoutMinutes ?? cur.otpLockoutMinutes))),
      blockDisposableEmails: patch.blockDisposableEmails ?? cur.blockDisposableEmails,
      blockFakeAndTestEmails: patch.blockFakeAndTestEmails ?? cur.blockFakeAndTestEmails,
      blockDuplicateCanonicalEmails: patch.blockDuplicateCanonicalEmails ?? cur.blockDuplicateCanonicalEmails,
      verifyMxRecords: patch.verifyMxRecords ?? cur.verifyMxRecords,
      twoFactorPolicy: ['optional', 'recommended', 'required_non_admin'].includes(String(patch.twoFactorPolicy))
        ? (patch.twoFactorPolicy as AuthSecuritySettings['twoFactorPolicy'])
        : cur.twoFactorPolicy,
      updatedAt: new Date().toISOString(),
    };
    getMemStore().settings = next;

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('platform_auth_security_settings').upsert({
        id: 'global',
        otp_required_on_signup: true,
        otp_required_on_login: next.otpRequiredOnLogin,
        otp_expiry_minutes: next.otpExpiryMinutes,
        otp_max_attempts: next.otpMaxAttempts,
        otp_resend_cooldown_seconds: next.otpResendCooldownSeconds,
        otp_lockout_minutes: next.otpLockoutMinutes,
        block_disposable_emails: next.blockDisposableEmails,
        block_fake_and_test_emails: next.blockFakeAndTestEmails,
        block_duplicate_canonical_emails: next.blockDuplicateCanonicalEmails,
        verify_mx_records: next.verifyMxRecords,
        two_factor_policy: next.twoFactorPolicy,
        updated_at: next.updatedAt,
      });
    }
    const cacheHolder = globalThis as typeof globalThis & {
      __authSecSettingsCache?: { value: AuthSecuritySettings; expiresAt: number };
    };
    cacheHolder.__authSecSettingsCache = { value: next, expiresAt: Date.now() + 30 * 60_000 };
    return next;
  }

  // ==================== CANONICAL EMAILS & DOMAIN RULES ====================

  async isCanonicalEmailRegistered(canonicalHash: string): Promise<boolean> {
    const mem = getMemStore();
    if (mem.canonicalEmails.has(canonicalHash)) return true;
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('user_canonical_emails')
        .select('canonical_hash')
        .eq('canonical_hash', canonicalHash)
        .maybeSingle();
      if (!error && data) return true;
    }
    return false;
  }

  async registerCanonicalEmail(email: string, userId: string | null, emailVerified = true): Promise<void> {
    const canon = canonicalizeEmail(email);
    getMemStore().canonicalEmails.set(canon.canonicalHash, {
      userId,
      rawEmail: canon.normalizedEmail,
      domain: canon.domain,
      emailVerified,
    });
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('user_canonical_emails').upsert({
        canonical_hash: canon.canonicalHash,
        user_id: userId,
        raw_email: canon.normalizedEmail,
        domain: canon.domain,
        email_verified: emailVerified,
      });
    }
  }

  async unregisterCanonicalEmailByUser(userId: string, fallbackEmail?: string): Promise<void> {
    const mem = getMemStore();
    for (const [k, v] of mem.canonicalEmails.entries()) {
      if (v.userId === userId || (fallbackEmail && v.rawEmail === fallbackEmail.toLowerCase())) {
        mem.canonicalEmails.delete(k);
      }
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('user_canonical_emails').delete().eq('user_id', userId);
    }
  }

  async listCustomDomainRules(): Promise<CustomEmailDomainRule[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('disposable_email_domains_custom')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data.map((r) => ({
          domain: r.domain,
          action: r.action,
          reason: r.reason,
          createdAt: r.created_at,
        }));
      }
    }
    return Array.from(getMemStore().domainRules.values());
  }

  async upsertCustomDomainRule(domain: string, action: 'block' | 'allow', reason?: string): Promise<CustomEmailDomainRule> {
    const cleanDomain = domain.trim().toLowerCase().replace(/^@+/, '');
    const rule: CustomEmailDomainRule = {
      domain: cleanDomain,
      action,
      reason: reason?.trim() || null,
      createdAt: new Date().toISOString(),
    };
    getMemStore().domainRules.set(cleanDomain, rule);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('disposable_email_domains_custom').upsert({
        domain: cleanDomain,
        action,
        reason: rule.reason,
      });
    }
    return rule;
  }

  async deleteCustomDomainRule(domain: string): Promise<void> {
    const clean = domain.trim().toLowerCase();
    getMemStore().domainRules.delete(clean);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('disposable_email_domains_custom').delete().eq('domain', clean);
    }
  }

  // ==================== OTP CHALLENGES ====================

  async listRecentOtpsForGuard(canonicalHash: string, purpose: OtpPurpose, requesterIp: string | null) {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('email_otp_challenges')
        .select('*')
        .eq('canonical_email_hash', canonicalHash)
        .eq('purpose', purpose)
        .gte('created_at', oneHourAgo)
        .order('created_at', { ascending: false });
      if (!error && data) {
        let ipCount = 0;
        if (requesterIp) {
          const { count } = await admin
            .from('email_otp_challenges')
            .select('*', { count: 'exact', head: true })
            .eq('requester_ip', requesterIp)
            .gte('created_at', oneHourAgo);
          ipCount = count || 0;
        }
        return {
          items: data.map((r) => ({
            id: r.id,
            email: r.email,
            canonicalHash: r.canonical_email_hash,
            purpose: r.purpose as OtpPurpose,
            codeHmacHash: r.code_hmac_hash,
            salt: r.salt,
            attempts: r.attempts,
            maxAttempts: r.max_attempts,
            requesterIp: r.requester_ip,
            expiresAt: r.expires_at,
            consumedAt: r.consumed_at,
            revokedAt: r.revoked_at,
            createdAt: r.created_at,
          })),
          ipCountLastHour: ipCount,
        };
      }
    }

    const mem = getMemStore();
    const recent = mem.otpChallenges.filter(
      (c) => c.canonicalHash === canonicalHash && c.purpose === purpose && c.createdAt >= oneHourAgo,
    );
    const ipCount = requesterIp
      ? mem.otpChallenges.filter((c) => c.requesterIp === requesterIp && c.createdAt >= oneHourAgo).length
      : 0;
    return { items: recent.slice().reverse(), ipCountLastHour: ipCount };
  }

  async revokeActiveOtps(canonicalHash: string, purpose: OtpPurpose): Promise<void> {
    const now = new Date().toISOString();
    for (const c of getMemStore().otpChallenges) {
      if (c.canonicalHash === canonicalHash && c.purpose === purpose && !c.consumedAt && !c.revokedAt) {
        c.revokedAt = now;
      }
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin
        .from('email_otp_challenges')
        .update({ revoked_at: now })
        .eq('canonical_email_hash', canonicalHash)
        .eq('purpose', purpose)
        .is('consumed_at', null)
        .is('revoked_at', null);
      if (error) {
        console.warn('email_otp_challenges revoke warning:', error.message);
      }
    }
  }

  async createOtpChallenge(challenge: InternalOtpChallenge): Promise<void> {
    const mem = getMemStore();
    mem.otpChallenges.push(challenge);
    if (mem.otpChallenges.length > 500) mem.otpChallenges.splice(0, 100);

    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('email_otp_challenges').insert({
        id: challenge.id,
        email: challenge.email,
        canonical_email_hash: challenge.canonicalHash,
        purpose: challenge.purpose,
        code_hmac_hash: challenge.codeHmacHash,
        salt: challenge.salt,
        attempts: challenge.attempts,
        max_attempts: challenge.maxAttempts,
        requester_ip: challenge.requesterIp,
        expires_at: challenge.expiresAt,
        created_at: challenge.createdAt,
      });
      if (error) {
        console.warn('email_otp_challenges insert warning:', error.message);
      }
    }
  }

  async getOtpChallengeById(id: string): Promise<InternalOtpChallenge | null> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('email_otp_challenges')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return {
          id: data.id,
          email: data.email,
          canonicalHash: data.canonical_email_hash,
          purpose: data.purpose as OtpPurpose,
          codeHmacHash: data.code_hmac_hash,
          salt: data.salt,
          attempts: data.attempts,
          maxAttempts: data.max_attempts,
          requesterIp: data.requester_ip,
          expiresAt: data.expires_at,
          consumedAt: data.consumed_at,
          revokedAt: data.revoked_at,
          createdAt: data.created_at,
        };
      }
    }
    return getMemStore().otpChallenges.find((c) => c.id === id) || null;
  }

  async updateOtpChallengeState(
    id: string,
    patch: { attempts?: number; consumedAt?: string | null; revokedAt?: string | null },
  ): Promise<void> {
    const memItem = getMemStore().otpChallenges.find((c) => c.id === id);
    if (memItem) {
      if (typeof patch.attempts === 'number') memItem.attempts = patch.attempts;
      if (patch.consumedAt !== undefined) memItem.consumedAt = patch.consumedAt;
      if (patch.revokedAt !== undefined) memItem.revokedAt = patch.revokedAt;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const dbPatch: Record<string, unknown> = {};
      if (typeof patch.attempts === 'number') dbPatch.attempts = patch.attempts;
      if (patch.consumedAt !== undefined) dbPatch.consumed_at = patch.consumedAt;
      if (patch.revokedAt !== undefined) dbPatch.revoked_at = patch.revokedAt;
      const { error } = await admin.from('email_otp_challenges').update(dbPatch).eq('id', id);
      if (error) {
        console.warn('email_otp_challenges update warning:', error.message);
      }
    }
  }

  async consumeOtpChallengeAtomically(id: string): Promise<boolean> {
    const now = new Date().toISOString();
    const memItem = getMemStore().otpChallenges.find((c) => c.id === id);
    if (memItem) {
      if (memItem.consumedAt || memItem.revokedAt) {
        return false;
      }
      memItem.consumedAt = now;
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('email_otp_challenges')
        .update({ consumed_at: now })
        .eq('id', id)
        .is('consumed_at', null)
        .is('revoked_at', null)
        .select('id')
        .maybeSingle();
      if (!error) {
        return Boolean(data?.id);
      }
      console.warn('email_otp_challenges atomic consume warning:', error.message);
    }
    return Boolean(memItem);
  }

  // ==================== USER 2FA ====================

  async getUser2faConfig(userId: string): Promise<InternalUser2faConfig | null> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('user_2fa_configs')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (!error && data) {
        let secret = '';
        if (data.encrypted_totp_secret && data.iv_hex && data.auth_tag_hex) {
          try {
            secret = decryptSecretValue({
              encryptedPayload: data.encrypted_totp_secret,
              ivHex: data.iv_hex,
              authTagHex: data.auth_tag_hex,
            });
          } catch {
            secret = '';
          }
        }
        return {
          userId: data.user_id,
          method: (data.method || 'none') as TwoFactorMethod,
          enabled: Boolean(data.enabled),
          totpSecret: secret,
          recoveryCodesHashes: Array.isArray(data.recovery_codes_hashes) ? data.recovery_codes_hashes : [],
          lastUsedTotpStep: data.last_used_totp_step != null ? Number(data.last_used_totp_step) : null,
          failedAttempts: Number(data.failed_attempts || 0),
          lockedUntil: data.locked_until,
          verifiedAt: data.verified_at,
          updatedAt: data.updated_at,
        };
      }
    }
    return getMemStore().user2fa.get(userId) || null;
  }

  async saveUser2faConfig(cfg: InternalUser2faConfig): Promise<void> {
    getMemStore().user2fa.set(cfg.userId, cfg);
    const enc = cfg.totpSecret
      ? encryptSecretValue(cfg.totpSecret)
      : { encryptedPayload: '', ivHex: '', authTagHex: '' };

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('user_2fa_configs').upsert({
        user_id: cfg.userId,
        method: cfg.method,
        enabled: cfg.enabled,
        encrypted_totp_secret: enc.encryptedPayload,
        iv_hex: enc.ivHex,
        auth_tag_hex: enc.authTagHex,
        recovery_codes_hashes: cfg.recoveryCodesHashes,
        last_used_totp_step: cfg.lastUsedTotpStep,
        failed_attempts: cfg.failedAttempts,
        locked_until: cfg.lockedUntil,
        verified_at: cfg.verifiedAt,
        updated_at: cfg.updatedAt,
      });
    }
  }

  // ==================== DEMO ACCOUNTS REGISTRY ====================

  async listDemoAccounts(): Promise<DemoAccountRecord[]> {
    const cacheHolder = globalThis as typeof globalThis & {
      __demoAccountsCache?: { value: DemoAccountRecord[]; expiresAt: number };
    };
    const now = Date.now();
    if (cacheHolder.__demoAccountsCache && cacheHolder.__demoAccountsCache.expiresAt > now) {
      return cacheHolder.__demoAccountsCache.value;
    }

    const admin = getSupabaseAdmin();
    const order: DemoKey[] = ['admin', 'enterprise', 'individual'];
    if (admin) {
      const { data, error } = await admin.from('demo_accounts_registry').select('*');
      if (!error && data) {
        const byKey = new Map<DemoKey, DemoAccountRecord>();
        for (const r of data) {
          const k = r.demo_key as DemoKey;
          if (!DEFAULT_DEMOS[k]) continue;
          byKey.set(k, {
            ...DEFAULT_DEMOS[k],
            displayName: r.display_name,
            roleLabel: r.role_label,
            demoEmail: r.demo_email,
            userId: r.user_id,
            organizationId: r.organization_id,
            status: r.status,
            archivedAt: r.archived_at,
            deletedAt: r.deleted_at,
            resetCount: Number(r.reset_count || 0),
            updatedAt: r.updated_at,
          });
        }
        const list = order.map((k) => byKey.get(k) || { ...DEFAULT_DEMOS[k] });
        cacheHolder.__demoAccountsCache = { value: list, expiresAt: now + 30 * 60_000 };
        return list;
      }
    }
    const fallback = order.map((k) => getMemStore().demos.get(k) || { ...DEFAULT_DEMOS[k] });
    cacheHolder.__demoAccountsCache = { value: fallback, expiresAt: now + 5 * 60_000 };
    return fallback;
  }

  async getDemoAccount(demoKey: DemoKey): Promise<DemoAccountRecord> {
    const list = await this.listDemoAccounts();
    return list.find((d) => d.demoKey === demoKey) || { ...DEFAULT_DEMOS[demoKey] };
  }

  async upsertDemoAccount(record: DemoAccountRecord): Promise<DemoAccountRecord> {
    getMemStore().demos.set(record.demoKey, record);
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('demo_accounts_registry').upsert({
        demo_key: record.demoKey,
        display_name: record.displayName,
        role_label: record.roleLabel,
        demo_email: record.demoEmail,
        user_id: record.userId || null,
        organization_id: record.organizationId || null,
        status: record.status,
        archived_at: record.archivedAt || null,
        deleted_at: record.deletedAt || null,
        reset_count: record.resetCount,
        updated_at: record.updatedAt,
      });
    }
    const cacheHolder = globalThis as typeof globalThis & {
      __demoAccountsCache?: { value: DemoAccountRecord[]; expiresAt: number };
    };
    cacheHolder.__demoAccountsCache = undefined;
    return record;
  }

  // ==================== SECURITY EVENTS ====================

  async logSecurityEvent(input: {
    eventType: string;
    emailMasked?: string | null;
    provider?: string | null;
    ipAddress?: string | null;
    riskReason?: string | null;
  }): Promise<void> {
    const event: AuthSecurityEventRecord = {
      id: crypto.randomUUID(),
      eventType: input.eventType,
      emailMasked: input.emailMasked || null,
      provider: input.provider || null,
      ipAddress: input.ipAddress || null,
      riskReason: input.riskReason || null,
      createdAt: new Date().toISOString(),
    };
    const mem = getMemStore();
    mem.events.unshift(event);
    if (mem.events.length > 200) mem.events.length = 200;

    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('auth_security_events').insert({
        id: event.id,
        event_type: event.eventType,
        email_masked: event.emailMasked,
        provider: event.provider,
        ip_address: event.ipAddress,
        risk_reason: event.riskReason,
        created_at: event.createdAt,
      });
    }
  }

  async listSecurityEvents(limit = 40): Promise<AuthSecurityEventRecord[]> {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('auth_security_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && data) {
        return data.map((r) => ({
          id: r.id,
          eventType: r.event_type,
          emailMasked: r.email_masked,
          provider: r.provider,
          ipAddress: r.ip_address,
          riskReason: r.risk_reason,
          createdAt: r.created_at,
        }));
      }
    }
    return getMemStore().events.slice(0, limit);
  }

  // ==================== USER PROFILES (SUPABASE POSTGRES) ====================

  async getUserProfile(userId: string, email: string): Promise<UserProfileDetails> {
    const mem = getMemStore();
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const { data, error } = await admin
          .from('user_profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();
        if (!error && data) {
          const p: UserProfileDetails = {
            id: data.id,
            email: data.email || email,
            fullName: data.full_name || email.split('@')[0],
            phone: data.phone || '+33 6 12 34 56 78',
            jobTitle: data.job_title || 'Directeur Général & Fondateur',
            avatarUrl:
              data.avatar_url ||
              '/src/assets/images/avatar_africa_executive_1797195324855.jpg',
            country: data.country || 'FR',
            city: data.city || 'Paris',
            bio:
              data.bio ||
              'Supervision générale de l’espace de travail, gouvernance des équipes IA et pilotage des missions.',
            companyName: data.company_name || 'Groupe Genuis Box',
            notifyMissions: data.notify_missions !== false,
            notifySecurity: data.notify_security !== false,
            notifyApprovals: data.notify_approvals !== false,
            isPlatformAdmin: Boolean(data.is_platform_admin),
            updatedAt: data.updated_at || new Date().toISOString(),
          };
          mem.userProfiles.set(userId, p);
          mem.userProfiles.set(email.toLowerCase(), p);
          return p;
        }
      } catch {
        // fallback to memory
      }
    }

    const existing = mem.userProfiles.get(userId) || mem.userProfiles.get(email.toLowerCase());
    if (existing) return existing;

    const initialName = email.includes('@')
      ? email.split('@')[0].replace(/[._-]/g, ' ')
      : 'Administrateur';
    const capName = initialName.charAt(0).toUpperCase() + initialName.slice(1);
    const fallback: UserProfileDetails = {
      id: userId,
      email,
      fullName: capName,
      phone: '+33 6 12 34 56 78',
      jobTitle: 'Directeur Général & Fondateur',
      avatarUrl:
        '/src/assets/images/avatar_africa_executive_1797195324855.jpg',
      country: 'FR',
      city: 'Paris',
      bio:
        'Supervision générale de l’espace de travail, gouvernance des équipes IA et pilotage des missions.',
      companyName: 'Groupe Genuis Box',
      notifyMissions: true,
      notifySecurity: true,
      notifyApprovals: true,
      isPlatformAdmin:
        isOfficialDemoAdminEmail(email) || isConfiguredPlatformAdminEmail(email),
      updatedAt: new Date().toISOString(),
    };
    mem.userProfiles.set(userId, fallback);
    mem.userProfiles.set(email.toLowerCase(), fallback);
    return fallback;
  }

  async updateUserProfile(
    userId: string,
    email: string,
    updates: Partial<UserProfileDetails>,
  ): Promise<UserProfileDetails> {
    const current = await this.getUserProfile(userId, email);
    const updated: UserProfileDetails = {
      ...current,
      id: userId,
      email: current.email,
      isPlatformAdmin: current.isPlatformAdmin,
      fullName:
        typeof updates.fullName === 'string' && updates.fullName.trim()
          ? updates.fullName.trim().slice(0, 120)
          : current.fullName,
      phone: typeof updates.phone === 'string' ? updates.phone.trim().slice(0, 40) : current.phone,
      jobTitle:
        typeof updates.jobTitle === 'string' ? updates.jobTitle.trim().slice(0, 120) : current.jobTitle,
      avatarUrl:
        typeof updates.avatarUrl === 'string' ? updates.avatarUrl.trim().slice(0, 500) : current.avatarUrl,
      country: typeof updates.country === 'string' ? updates.country.trim().slice(0, 10) : current.country,
      city: typeof updates.city === 'string' ? updates.city.trim().slice(0, 100) : current.city,
      bio: typeof updates.bio === 'string' ? updates.bio.trim().slice(0, 1000) : current.bio,
      companyName:
        typeof updates.companyName === 'string'
          ? updates.companyName.trim().slice(0, 160)
          : current.companyName,
      notifyMissions:
        typeof updates.notifyMissions === 'boolean' ? updates.notifyMissions : current.notifyMissions,
      notifySecurity:
        typeof updates.notifySecurity === 'boolean' ? updates.notifySecurity : current.notifySecurity,
      notifyApprovals:
        typeof updates.notifyApprovals === 'boolean' ? updates.notifyApprovals : current.notifyApprovals,
      updatedAt: new Date().toISOString(),
    };

    const mem = getMemStore();
    mem.userProfiles.set(userId, updated);
    mem.userProfiles.set(updated.email.toLowerCase(), updated);

    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        await admin.from('user_profiles').upsert({
          id: userId,
          email: updated.email,
          full_name: updated.fullName,
          phone: updated.phone,
          job_title: updated.jobTitle,
          avatar_url: updated.avatarUrl,
          country: updated.country,
          city: updated.city,
          bio: updated.bio,
          company_name: updated.companyName,
          notify_missions: updated.notifyMissions,
          notify_security: updated.notifySecurity,
          notify_approvals: updated.notifyApprovals,
          is_platform_admin: updated.isPlatformAdmin,
          updated_at: updated.updatedAt,
        });
      } catch (err) {
        console.warn('user_profiles sync warning:', (err as Error)?.message);
      }
    }

    return updated;
  }

  setLocalPreviewPassword(email: string, password: string): void {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) return;
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    getMemStore().localPasswords.set(cleanEmail, `${salt}:${derived}`);
  }

  hasLocalPreviewPassword(email: string): boolean {
    const cleanEmail = email.trim().toLowerCase();
    return getMemStore().localPasswords.has(cleanEmail);
  }

  verifyLocalPreviewPassword(email: string, password: string): boolean {
    const cleanEmail = email.trim().toLowerCase();
    const stored = getMemStore().localPasswords.get(cleanEmail);
    if (!stored || !password) return false;
    const [salt, hashHex] = stored.split(':');
    if (!salt || !hashHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  async getOrganizationMembers(organizationId: string): Promise<TeamMemberRecord[]> {
    const admin = getSupabaseAdmin();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(organizationId);

    if (admin && isUuid) {
      try {
        const { data, error } = await admin
          .from('organization_team_members')
          .select('*')
          .eq('organization_id', organizationId)
          .order('invited_at', { ascending: false });

        if (!error && data && data.length > 0) {
          const list: TeamMemberRecord[] = data.map((r: any) => ({
            id: r.id,
            organizationId: r.organization_id,
            userId: r.user_id || undefined,
            fullName: r.full_name,
            email: r.email,
            role: r.role as TeamMemberRole,
            department: r.department || 'Général',
            avatarUrl: r.avatar_url || '',
            status: r.status as 'active' | 'invited' | 'suspended',
            invitedAt: r.invited_at,
            lastActiveAt: r.last_active_at || null,
          }));
          getMemStore().teamMembers.set(organizationId, list);
          return list;
        }

        if (!error && (!data || data.length === 0)) {
          // Seed ONLY the real authenticated owner of this organization (never fake colleagues)
          const { data: orgRow } = await admin
            .from('organizations')
            .select('owner_user_id')
            .eq('id', organizationId)
            .maybeSingle();
          if (orgRow?.owner_user_id) {
            const { data: ownerProf } = await admin
              .from('user_profiles')
              .select('id, email, full_name, job_title, avatar_url')
              .eq('id', orgRow.owner_user_id)
              .maybeSingle();
            if (ownerProf?.email) {
              const ownerMember: TeamMemberRecord = {
                id: `mem-${organizationId}-owner`,
                organizationId,
                userId: ownerProf.id,
                fullName: ownerProf.full_name || String(ownerProf.email).split('@')[0],
                email: String(ownerProf.email).toLowerCase(),
                role: 'owner',
                department: ownerProf.job_title || 'Direction Générale',
                avatarUrl: ownerProf.avatar_url || '',
                status: 'active',
                invitedAt: new Date().toISOString(),
                lastActiveAt: new Date().toISOString(),
              };
              await admin.from('organization_team_members').insert({
                id: ownerMember.id,
                organization_id: ownerMember.organizationId,
                user_id: ownerMember.userId,
                full_name: ownerMember.fullName,
                email: ownerMember.email,
                role: ownerMember.role,
                department: ownerMember.department,
                avatar_url: ownerMember.avatarUrl,
                status: ownerMember.status,
                invited_at: ownerMember.invitedAt,
                last_active_at: ownerMember.lastActiveAt,
              });
              getMemStore().teamMembers.set(organizationId, [ownerMember]);
              return [ownerMember];
            }
          }
          getMemStore().teamMembers.set(organizationId, []);
          return [];
        }
      } catch {
        // fallback to memory
      }
    }

    const mem = getMemStore();
    return mem.teamMembers.get(organizationId) || [];
  }

  async addOrganizationMember(input: {
    organizationId: string;
    email: string;
    fullName: string;
    role: TeamMemberRole;
    department?: string;
  }): Promise<TeamMemberRecord> {
    const members = await this.getOrganizationMembers(input.organizationId);
    const newMember: TeamMemberRecord = {
      id: `mem-${crypto.randomUUID().slice(0, 8)}`,
      organizationId: input.organizationId,
      email: input.email.trim().toLowerCase(),
      fullName: input.fullName.trim(),
      role: input.role,
      department: input.department || 'Général',
      avatarUrl: '/src/assets/images/avatar_exec_classic_1797192275768.jpg',
      status: 'invited',
      invitedAt: new Date().toISOString(),
      lastActiveAt: null,
    };

    const admin = getSupabaseAdmin();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.organizationId);

    if (admin && isUuid) {
      try {
        await admin.from('organization_team_members').insert({
          id: newMember.id,
          organization_id: newMember.organizationId,
          full_name: newMember.fullName,
          email: newMember.email,
          role: newMember.role,
          department: newMember.department,
          avatar_url: newMember.avatarUrl,
          status: newMember.status,
          invited_at: newMember.invitedAt,
          last_active_at: null,
        });
      } catch (err) {
        console.warn('organization_team_members insert warning:', (err as Error)?.message);
      }
    }

    const updated = [newMember, ...members];
    const mem = getMemStore();
    mem.teamMembers.set(input.organizationId, updated);
    return newMember;
  }

  async updateOrganizationMemberRole(
    organizationId: string,
    memberId: string,
    role: TeamMemberRole,
  ): Promise<TeamMemberRecord | null> {
    const members = await this.getOrganizationMembers(organizationId);
    let updatedMember: TeamMemberRecord | null = null;
    const next = members.map((m) => {
      if (m.id === memberId && m.role !== 'owner') {
        updatedMember = { ...m, role };
        return updatedMember;
      }
      return m;
    });

    const admin = getSupabaseAdmin();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(organizationId);
    if (admin && isUuid && updatedMember) {
      try {
        await admin
          .from('organization_team_members')
          .update({ role })
          .eq('organization_id', organizationId)
          .eq('id', memberId);
      } catch (err) {
        console.warn('organization_team_members role update warning:', (err as Error)?.message);
      }
    }

    const mem = getMemStore();
    mem.teamMembers.set(organizationId, next);
    return updatedMember;
  }

  async removeOrganizationMember(organizationId: string, memberId: string): Promise<void> {
    const members = await this.getOrganizationMembers(organizationId);
    const filtered = members.filter((m) => m.id !== memberId && m.role !== 'owner');

    const admin = getSupabaseAdmin();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(organizationId);
    if (admin && isUuid) {
      try {
        await admin
          .from('organization_team_members')
          .delete()
          .eq('organization_id', organizationId)
          .eq('id', memberId);
      } catch (err) {
        console.warn('organization_team_members delete warning:', (err as Error)?.message);
      }
    }

    const mem = getMemStore();
    mem.teamMembers.set(organizationId, filtered);
  }
}

export const authSecurityStore = new AuthSecurityStore();


