import crypto from 'node:crypto';
import type { TwilioAdminConfigPublic } from '../../src/shared/types.ts';
import { deleteVaultSecret, maskSecret, readVaultSecret, storeVaultSecret } from './vault.ts';

const PLATFORM_VAULT_ORG = 'PLATFORM_ADMIN';
const TWILIO_META_TARGET_ID = 'twilio_sms_config_v1';
const TWILIO_TOKEN_TARGET_ID = 'twilio_sms_auth_token_v1';

interface StoredTwilioMeta {
  accountSid: string;
  fromNumber: string;
  verifyServiceSid: string;
  status: TwilioAdminConfigPublic['status'];
  lastTestedAt?: string | null;
  lastError?: string | null;
}

interface ResolvedTwilioCredentials {
  accountSid: string;
  authToken: string;
  fromNumber: string;
  verifyServiceSid: string;
  source: 'admin_vault' | 'env' | 'unconfigured';
  meta: StoredTwilioMeta;
}

interface PendingPhoneOtpChallenge {
  challengeId: string;
  organizationId: string;
  userId: string;
  e164Masked: string;
  phoneHash: string;
  codeHash: string;
  providerMode: 'twilio_verify' | 'twilio_sms' | 'sandbox_preview';
  attempts: number;
  maxAttempts: number;
  expiresAtMs: number;
  createdAtMs: number;
  deviceHash: string;
  ipAddress: string;
}

const KNOWN_DISPOSABLE_SMS_PREFIXES = [
  '+1201',
  '+1555',
  '+447700900',
  '+336446',
  '+337568',
  '+337569',
];

const KNOWN_TEST_VIRTUAL_NUMBERS = new Set([
  '+15005550006',
  '+15005550001',
  '+33600000000',
  '+33611111111',
  '+33612345678',
]);

const gTwilio = globalThis as typeof globalThis & {
  __geniisTwilioOtpStore?: {
    challenges: Map<string, PendingPhoneOtpChallenge>;
    smsBudgetHits: Array<{ key: string; ts: number }>;
  };
};

function getOtpMemStore() {
  if (!gTwilio.__geniisTwilioOtpStore) {
    gTwilio.__geniisTwilioOtpStore = {
      challenges: new Map(),
      smsBudgetHits: [],
    };
  }
  return gTwilio.__geniisTwilioOtpStore;
}

export function normalizeE164Phone(raw: string): string {
  const trimmed = String(raw || '').trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return '';
  if (hasPlus) return `+${digits}`;
  if (digits.startsWith('00') && digits.length > 6) {
    return `+${digits.slice(2)}`;
  }
  return `+${digits}`;
}

export function isValidE164Phone(e164: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(e164);
}

export function hashPhoneNumber(e164: string): string {
  const pepper = process.env.COOKIE_SECRET || process.env.VAULT_ENCRYPTION_KEY || 'geniis-phone-pepper';
  return crypto.createHmac('sha256', pepper).update(e164).digest('hex');
}

export function maskPhoneNumber(e164: string): string {
  if (e164.length <= 6) return '***';
  return `${e164.slice(0, 4)}••••${e164.slice(-3)}`;
}

function hashOtpCode(challengeId: string, code: string): string {
  const pepper = process.env.COOKIE_SECRET || process.env.VAULT_ENCRYPTION_KEY || 'geniis-otp-pepper';
  return crypto.createHmac('sha256', pepper).update(`${challengeId}:${code}`).digest('hex');
}

async function loadTwilioMeta(): Promise<StoredTwilioMeta> {
  try {
    const raw = await readVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: TWILIO_META_TARGET_ID,
    });
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredTwilioMeta>;
      return {
        accountSid: String(parsed.accountSid || '').trim(),
        fromNumber: String(parsed.fromNumber || '').trim(),
        verifyServiceSid: String(parsed.verifyServiceSid || '').trim(),
        status: parsed.status || 'unconfigured',
        lastTestedAt: parsed.lastTestedAt || null,
        lastError: parsed.lastError || null,
      };
    }
  } catch {
    // ignore
  }
  return {
    accountSid: '',
    fromNumber: '',
    verifyServiceSid: '',
    status: 'unconfigured',
    lastTestedAt: null,
    lastError: null,
  };
}

async function persistTwilioMeta(meta: StoredTwilioMeta): Promise<void> {
  await storeVaultSecret({
    organizationId: PLATFORM_VAULT_ORG,
    kind: 'platform_secret',
    targetId: TWILIO_META_TARGET_ID,
    plaintext: JSON.stringify(meta),
  }).catch(() => undefined);
}

async function resolveTwilioCredentials(): Promise<ResolvedTwilioCredentials> {
  const meta = await loadTwilioMeta();
  const vaultToken = (
    await readVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: TWILIO_TOKEN_TARGET_ID,
    }).catch(() => '')
  ) || '';

  if (meta.accountSid && vaultToken.trim() && (meta.fromNumber || meta.verifyServiceSid)) {
    return {
      accountSid: meta.accountSid,
      authToken: vaultToken.trim(),
      fromNumber: meta.fromNumber,
      verifyServiceSid: meta.verifyServiceSid,
      source: 'admin_vault',
      meta,
    };
  }

  const envSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const envToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const envFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const envVerify = (process.env.TWILIO_VERIFY_SERVICE_SID || '').trim();

  if (envSid && envToken && (envFrom || envVerify)) {
    return {
      accountSid: envSid,
      authToken: envToken,
      fromNumber: envFrom,
      verifyServiceSid: envVerify,
      source: 'env',
      meta,
    };
  }

  return {
    accountSid: meta.accountSid || envSid,
    authToken: vaultToken.trim() || envToken,
    fromNumber: meta.fromNumber || envFrom,
    verifyServiceSid: meta.verifyServiceSid || envVerify,
    source: 'unconfigured',
    meta,
  };
}

export async function getTwilioVoiceCredentials(): Promise<{
  accountSid: string;
  authToken: string;
  fromNumber: string;
  configured: boolean;
}> {
  const creds = await resolveTwilioCredentials();
  return {
    accountSid: creds.accountSid,
    authToken: creds.authToken,
    fromNumber: creds.fromNumber,
    configured: Boolean(creds.accountSid && creds.authToken && creds.fromNumber),
  };
}

export async function getTwilioPublicConfig(): Promise<TwilioAdminConfigPublic> {
  const creds = await resolveTwilioCredentials();
  const isConfigured =
    Boolean(creds.accountSid) &&
    Boolean(creds.authToken) &&
    Boolean(creds.fromNumber || creds.verifyServiceSid);

  return {
    isConfigured,
    source: isConfigured ? creds.source : 'unconfigured',
    accountSidMasked: creds.accountSid ? maskSecret(creds.accountSid) : '',
    hasAuthToken: Boolean(creds.authToken),
    fromNumber: creds.fromNumber || '',
    verifyServiceSidMasked: creds.verifyServiceSid ? maskSecret(creds.verifyServiceSid) : '',
    status: !isConfigured
      ? 'unconfigured'
      : creds.meta.status === 'unconfigured'
        ? 'configured'
        : creds.meta.status,
    lastTestedAt: creds.meta.lastTestedAt || null,
    lastError: creds.meta.lastError || null,
  };
}

export async function saveTwilioAdminConfig(input: {
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
  verifyServiceSid?: string;
  clearCredentials?: boolean;
}): Promise<TwilioAdminConfigPublic> {
  if (input.clearCredentials) {
    await Promise.all([
      deleteVaultSecret({
        organizationId: PLATFORM_VAULT_ORG,
        kind: 'platform_secret',
        targetId: TWILIO_TOKEN_TARGET_ID,
      }).catch(() => undefined),
      persistTwilioMeta({
        accountSid: '',
        fromNumber: '',
        verifyServiceSid: '',
        status: 'unconfigured',
        lastTestedAt: null,
        lastError: null,
      }),
    ]);
    return getTwilioPublicConfig();
  }

  const prev = await loadTwilioMeta();
  const nextMeta: StoredTwilioMeta = {
    accountSid: input.accountSid !== undefined ? String(input.accountSid).trim() : prev.accountSid,
    fromNumber:
      input.fromNumber !== undefined
        ? normalizeE164Phone(input.fromNumber) || String(input.fromNumber).trim()
        : prev.fromNumber,
    verifyServiceSid:
      input.verifyServiceSid !== undefined ? String(input.verifyServiceSid).trim() : prev.verifyServiceSid,
    status: prev.status === 'error' ? 'configured' : prev.status,
    lastTestedAt: prev.lastTestedAt || null,
    lastError: null,
  };

  if (input.authToken && input.authToken.trim()) {
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: TWILIO_TOKEN_TARGET_ID,
      plaintext: input.authToken.trim(),
    });
    nextMeta.status = 'configured';
  }
  if (nextMeta.accountSid && (nextMeta.fromNumber || nextMeta.verifyServiceSid)) {
    if (nextMeta.status === 'unconfigured') nextMeta.status = 'configured';
  }
  await persistTwilioMeta(nextMeta);
  return getTwilioPublicConfig();
}

export async function testTwilioConnection(): Promise<{
  ok: boolean;
  message: string;
  twilio: TwilioAdminConfigPublic;
}> {
  const creds = await resolveTwilioCredentials();
  if (!creds.accountSid || !creds.authToken) {
    return {
      ok: false,
      message: 'Renseignez votre Account SID et Auth Token Twilio pour tester la connexion.',
      twilio: await getTwilioPublicConfig(),
    };
  }
  const meta = await loadTwilioMeta();
  try {
    const basic = Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64');
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(creds.accountSid)}.json`,
      {
        headers: { Authorization: `Basic ${basic}` },
        signal: AbortSignal.timeout(8000),
      },
    );
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok) {
      const errMsg = data?.message || `Erreur Twilio HTTP ${resp.status}`;
      await persistTwilioMeta({
        ...meta,
        status: 'error',
        lastTestedAt: new Date().toISOString(),
        lastError: errMsg,
      });
      return { ok: false, message: errMsg, twilio: await getTwilioPublicConfig() };
    }
    await persistTwilioMeta({
      ...meta,
      status: 'verified',
      lastTestedAt: new Date().toISOString(),
      lastError: null,
    });
    return {
      ok: true,
      message: `Compte Twilio vérifié : ${data?.friendly_name || creds.accountSid} (statut : ${data?.status || 'active'}).`,
      twilio: await getTwilioPublicConfig(),
    };
  } catch (err: any) {
    const errMsg = err?.message || 'Délai ou erreur réseau Twilio.';
    await persistTwilioMeta({
      ...meta,
      status: 'error',
      lastTestedAt: new Date().toISOString(),
      lastError: errMsg,
    });
    return { ok: false, message: errMsg, twilio: await getTwilioPublicConfig() };
  }
}

async function checkTwilioLookupLineType(
  creds: ResolvedTwilioCredentials,
  e164: string,
): Promise<{ isVoipOrVirtual: boolean; lineType: string | null }> {
  if (KNOWN_TEST_VIRTUAL_NUMBERS.has(e164)) {
    return { isVoipOrVirtual: true, lineType: 'known_virtual_test' };
  }
  if (KNOWN_DISPOSABLE_SMS_PREFIXES.some((p) => e164.startsWith(p))) {
    return { isVoipOrVirtual: true, lineType: 'disposable_prefix' };
  }
  if (!creds.accountSid || !creds.authToken) {
    return { isVoipOrVirtual: false, lineType: null };
  }
  try {
    const basic = Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64');
    const resp = await fetch(
      `https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(e164)}?Fields=line_type_intelligence`,
      {
        headers: { Authorization: `Basic ${basic}` },
        signal: AbortSignal.timeout(4500),
      },
    );
    if (!resp.ok) {
      return { isVoipOrVirtual: false, lineType: null };
    }
    const data = (await resp.json().catch(() => ({}))) as any;
    const rawType = String(data?.line_type_intelligence?.type || '').toLowerCase();
    const voipTypes = ['voip', 'nonfixedvoip', 'tollfree', 'personal', 'pager', 'uan'];
    return {
      isVoipOrVirtual: voipTypes.includes(rawType),
      lineType: rawType || null,
    };
  } catch {
    return { isVoipOrVirtual: false, lineType: null };
  }
}

export async function requestTwilioPhoneOtp(input: {
  organizationId: string;
  userId: string;
  rawPhoneNumber: string;
  deviceHash: string;
  ipAddress: string;
  blockVoipNumbers: boolean;
  maxSmsPerDevicePer24h: number;
}): Promise<{
  challengeId: string;
  maskedPhone: string;
  phoneHash: string;
  expiresInMinutes: number;
  cooldownSeconds: number;
  deliveryMode: 'twilio_verify' | 'twilio_sms' | 'sandbox_preview';
  previewCode?: string;
}> {
  const e164 = normalizeE164Phone(input.rawPhoneNumber);
  if (!isValidE164Phone(e164)) {
    throw new Error(
      'Numéro de téléphone invalide. Saisissez un numéro mobile au format international (ex: +22901..., +336...).',
    );
  }

  const store = getOtpMemStore();
  const now = Date.now();
  const cutoff24h = now - 24 * 3600_000;
  store.smsBudgetHits = store.smsBudgetHits.filter((h) => h.ts >= cutoff24h);

  const phoneHash = hashPhoneNumber(e164);
  const deviceKey = `dev:${input.deviceHash}`;
  const ipKey = `ip:${input.ipAddress}`;
  const phoneKey = `ph:${phoneHash}`;

  const cap = Math.max(1, Number(input.maxSmsPerDevicePer24h || 2));
  const deviceCount = store.smsBudgetHits.filter((h) => h.key === deviceKey).length;
  const ipCount = store.smsBudgetHits.filter((h) => h.key === ipKey).length;
  const phoneCount = store.smsBudgetHits.filter((h) => h.key === phoneKey).length;

  if (deviceCount >= cap || phoneCount >= cap + 1 || ipCount >= cap * 3) {
    throw new Error(
      'Limite d’envoi de codes SMS atteinte pour cet appareil sur 24h. Réessayez plus tard ou activez un Pass 24h.',
    );
  }

  // Cooldown 60s check on recent challenges for this org
  for (const ch of store.challenges.values()) {
    if (ch.organizationId === input.organizationId && now - ch.createdAtMs < 60_000) {
      const wait = Math.max(1, Math.ceil((60_000 - (now - ch.createdAtMs)) / 1000));
      throw new Error(`Veuillez patienter ${wait} seconde(s) avant de demander un autre code SMS.`);
    }
  }

  const creds = await resolveTwilioCredentials();
  if (input.blockVoipNumbers) {
    const lookup = await checkTwilioLookupLineType(creds, e164);
    if (lookup.isVoipOrVirtual) {
      throw new Error(
        'Les numéros virtuels, VoIP ou temporaires ne sont pas acceptés. Utilisez un numéro mobile réel d’opérateur.',
      );
    }
  }

  const challengeId = `p-otp-${crypto.randomUUID()}`;
  const code = String(crypto.randomInt(100000, 1000000));
  const basicAuth =
    creds.accountSid && creds.authToken
      ? Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64')
      : '';

  let deliveryMode: PendingPhoneOtpChallenge['providerMode'] = 'sandbox_preview';
  let previewCode: string | undefined;

  if (creds.verifyServiceSid && basicAuth) {
    const body = new URLSearchParams({ To: e164, Channel: 'sms' });
    const resp = await fetch(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(creds.verifyServiceSid)}/Verifications`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok) {
      throw new Error(data?.message || `Échec d’envoi SMS Twilio Verify (${resp.status}).`);
    }
    deliveryMode = 'twilio_verify';
  } else if (creds.fromNumber && basicAuth) {
    const body = new URLSearchParams({
      To: e164,
      From: creds.fromNumber,
      Body: `Geniis : votre code de vérification est ${code} (valable 10 min). Ne le partagez avec personne.`,
    });
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(creds.accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok) {
      throw new Error(data?.message || `Échec d’envoi SMS (${resp.status}).`);
    }
    deliveryMode = 'twilio_sms';
  } else if (process.env.ALLOW_OTP_PREVIEW === 'true') {
    deliveryMode = 'sandbox_preview';
    previewCode = code;
  } else {
    throw new Error(
      'La passerelle d’envoi SMS n’est pas encore configurée par l’administrateur. Contactez le support ou activez un Pass Journée 24h.',
    );
  }

  store.challenges.set(challengeId, {
    challengeId,
    organizationId: input.organizationId,
    userId: input.userId,
    e164Masked: maskPhoneNumber(e164),
    phoneHash,
    codeHash: hashOtpCode(challengeId, code),
    providerMode: deliveryMode,
    attempts: 0,
    maxAttempts: 5,
    expiresAtMs: now + 10 * 60_000,
    createdAtMs: now,
    deviceHash: input.deviceHash,
    ipAddress: input.ipAddress,
  });

  store.smsBudgetHits.push({ key: deviceKey, ts: now });
  store.smsBudgetHits.push({ key: ipKey, ts: now });
  store.smsBudgetHits.push({ key: phoneKey, ts: now });

  // Clean expired challenges
  for (const [id, ch] of store.challenges.entries()) {
    if (ch.expiresAtMs < now - 3600_000) {
      store.challenges.delete(id);
    }
  }

  return {
    challengeId,
    maskedPhone: maskPhoneNumber(e164),
    phoneHash,
    expiresInMinutes: 10,
    cooldownSeconds: 60,
    deliveryMode,
    ...(previewCode ? { previewCode } : {}),
  };
}

export async function verifyTwilioPhoneOtp(input: {
  organizationId: string;
  challengeId: string;
  code: string;
  rawPhoneNumber?: string;
}): Promise<{
  verified: boolean;
  phoneHash: string;
  maskedPhone: string;
}> {
  const store = getOtpMemStore();
  const ch = store.challenges.get(input.challengeId);
  if (!ch || ch.organizationId !== input.organizationId) {
    throw new Error('Session de vérification SMS introuvable ou expirée. Demandez un nouveau code.');
  }
  const now = Date.now();
  if (now > ch.expiresAtMs) {
    store.challenges.delete(input.challengeId);
    throw new Error('Ce code SMS a expiré. Demandez un nouveau code.');
  }
  if (ch.attempts >= ch.maxAttempts) {
    store.challenges.delete(input.challengeId);
    throw new Error('Nombre maximal d’essais dépassé. Demandez un nouveau code SMS.');
  }

  const cleanCode = String(input.code || '').replace(/\s+/g, '');
  if (!/^\d{4,8}$/.test(cleanCode)) {
    ch.attempts += 1;
    throw new Error('Saisissez le code numérique reçu par SMS.');
  }

  if (ch.providerMode === 'twilio_verify') {
    const creds = await resolveTwilioCredentials();
    const e164 = input.rawPhoneNumber ? normalizeE164Phone(input.rawPhoneNumber) : '';
    if (!e164 || hashPhoneNumber(e164) !== ch.phoneHash) {
      throw new Error('Le numéro saisi ne correspond pas à la demande de code en cours.');
    }
    const basic = Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64');
    const body = new URLSearchParams({ To: e164, Code: cleanCode });
    const resp = await fetch(
      `https://verify.twilio.com/v2/Services/${encodeURIComponent(creds.verifyServiceSid)}/VerificationCheck`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || data?.status !== 'approved') {
      ch.attempts += 1;
      throw new Error('Code SMS incorrect ou expiré.');
    }
  } else {
    const candidateHash = hashOtpCode(ch.challengeId, cleanCode);
    const expectedBuf = Buffer.from(ch.codeHash, 'hex');
    const actualBuf = Buffer.from(candidateHash, 'hex');
    const matches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    if (!matches) {
      ch.attempts += 1;
      throw new Error('Code SMS incorrect. Vérifiez les chiffres reçus.');
    }
  }

  store.challenges.delete(input.challengeId);
  return {
    verified: true,
    phoneHash: ch.phoneHash,
    maskedPhone: ch.e164Masked,
  };
}
