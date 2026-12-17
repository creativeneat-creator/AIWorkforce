import crypto from 'node:crypto';
import type { DemoKey, OAuthProviderId } from '../../src/shared/types.ts';
import { getAppBaseUrl } from './authSecurityStore.ts';

export const STATE_COOKIE_NAME = 'uaw_oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'uaw_platform_session';

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
let sessionKeyWarned = false;

function getSessionSigningKey(): string {
  const configured =
    (process.env['SESSION_SIGNING_SECRET'] || '').trim() ||
    (process.env['COOKIE_SECRET'] || '').trim() ||
    (process.env['VAULT_ENCRYPTION_KEY'] || '').trim();
  if (configured) return configured;
  if (!sessionKeyWarned && process.env['NODE_ENV'] === 'production') {
    sessionKeyWarned = true;
    console.warn('[Session] SESSION_SIGNING_SECRET non configuré : les sessions seront invalidées au redémarrage.');
  }
  return EPHEMERAL_SIGNING_SECRET;
}

export interface PlatformSessionPayload {
  sub: string;
  email: string;
  fullName?: string;
  authProvider: 'email_otp' | 'google' | 'facebook' | 'x' | 'demo';
  demoKey?: DemoKey;
  isPlatformAdmin?: boolean;
  exp: number;
}

export interface PendingTwoFactorTicket {
  sub: string;
  email: string;
  fullName?: string;
  authProvider: PlatformSessionPayload['authProvider'];
  method: 'totp' | 'email_otp';
  otpChallengeId?: string;
  exp: number;
}

function signTokenPayload(prefix: string, payloadObj: object): string {
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`${prefix}.${encoded}`, 'utf8')
    .digest('base64url');
  return `${prefix}.${encoded}.${sig}`;
}

function verifyTokenPayload<T extends { exp: number }>(token: string, expectedPrefix: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== expectedPrefix) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`${expectedPrefix}.${encoded}`, 'utf8')
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function createPlatformSessionToken(
  payload: Omit<PlatformSessionPayload, 'exp'>,
  ttlMs = 7 * 24 * 60 * 60 * 1000,
): string {
  return signTokenPayload('uaw1', { ...payload, exp: Date.now() + ttlMs });
}

export function verifyPlatformSessionToken(token: string): PlatformSessionPayload | null {
  return verifyTokenPayload<PlatformSessionPayload>(token, 'uaw1');
}

export function createPending2faTicket(
  payload: Omit<PendingTwoFactorTicket, 'exp'>,
  ttlMs = 10 * 60 * 1000,
): string {
  return signTokenPayload('uaw2fa', { ...payload, exp: Date.now() + ttlMs });
}

export function verifyPending2faTicket(token: string): PendingTwoFactorTicket | null {
  return verifyTokenPayload<PendingTwoFactorTicket>(token, 'uaw2fa');
}

// ==================== BOUNDED OAUTH STATE + PKCE STORE ====================

interface PendingOAuthState {
  provider: OAuthProviderId;
  nonceHash: string;
  codeVerifier?: string;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __uawOAuthStates?: Map<string, PendingOAuthState>;
  __uawOAuthPopupSessions?: Map<
    string,
    {
      sessionToken: string;
      requires2faTicket?: string;
      method?: string;
      user?: { userId: string; email: string; fullName?: string };
      expiresAt: number;
    }
  >;
};

const pendingOAuthStates = (g.__uawOAuthStates ??= new Map());
const popupSessionTokens = (g.__uawOAuthPopupSessions ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function createOAuthStateEntry(provider: OAuthProviderId, codeVerifier?: string) {
  const now = Date.now();
  for (const [k, v] of pendingOAuthStates.entries()) {
    if (v.expiresAt <= now) pendingOAuthStates.delete(k);
  }
  while (pendingOAuthStates.size >= 1000) {
    const oldest = pendingOAuthStates.keys().next().value;
    if (!oldest) break;
    pendingOAuthStates.delete(oldest);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingOAuthStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + 10 * 60 * 1000,
  });
  return { state, nonce };
}

export function consumeOAuthStateEntry(
  provider: OAuthProviderId,
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { valid: boolean; codeVerifier?: string } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingOAuthStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingOAuthStates.delete(incomingState); // single-use
  if (entry.provider !== provider || entry.expiresAt <= Date.now()) {
    return { valid: false };
  }
  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const match =
    expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  return match ? { valid: true, codeVerifier: entry.codeVerifier } : { valid: false };
}

export function storePopupOAuthResult(result: {
  sessionToken: string;
  requires2faTicket?: string;
  method?: string;
  user?: { userId: string; email: string; fullName?: string };
}): string {
  const now = Date.now();
  for (const [k, v] of popupSessionTokens.entries()) {
    if (v.expiresAt <= now) popupSessionTokens.delete(k);
  }
  const sessionKey = crypto.randomBytes(32).toString('hex');
  popupSessionTokens.set(sessionKey, {
    ...result,
    expiresAt: now + 5 * 60 * 1000,
  });
  return sessionKey;
}

export function consumePopupOAuthResult(sessionKey: string | undefined) {
  if (!sessionKey) return null;
  const entry = popupSessionTokens.get(sessionKey);
  if (!entry) return null;
  popupSessionTokens.delete(sessionKey);
  if (entry.expiresAt <= Date.now()) return null;
  return entry;
}

export function isAllowedOriginHeader(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    return originHeader === new URL(getAppBaseUrl()).origin;
  } catch {
    return false;
  }
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Échec de l’authentification OAuth.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentification réussie. Cette fenêtre va se fermer automatiquement.'
    : errorMessage || 'Authentification annulée ou échouée. Vous pouvez fermer cette fenêtre.';

  return `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8" /><title>Authentification</title></head>
  <body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#0f172a;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText.replace(/</g, '&lt;')}</p>
  </body>
</html>`;
}
