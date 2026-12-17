import crypto from 'node:crypto';
import type { Request } from 'express';

const OFFICIAL_DEMO_ADMIN_EMAIL = 'demo.admin@workforce.demo';
const NON_ADMIN_DEMO_EMAILS = new Set([
  'demo.entreprise@workforce.demo',
  'demo.particulier@workforce.demo',
]);

let claimedDemoAdminPasscodeHash: string | null = null;
let demoAdminClaimedLocked = false;

export function getConfiguredAdminEmails(): Set<string> {
  const raw = (process.env.PLATFORM_ADMIN_EMAILS || '').trim();
  const set = new Set<string>();
  if (raw) {
    for (const part of raw.split(',')) {
      const clean = part.trim().toLowerCase();
      if (clean && clean.includes('@')) {
        set.add(clean);
      }
    }
  }
  return set;
}

export function isNonAdminDemoEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return NON_ADMIN_DEMO_EMAILS.has(email.trim().toLowerCase());
}

export function isOfficialDemoAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OFFICIAL_DEMO_ADMIN_EMAIL;
}

export function isConfiguredPlatformAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  if (isNonAdminDemoEmail(clean)) return false;
  return getConfiguredAdminEmails().has(clean);
}

function hashPasscodeWithSalt(passcode: string, saltHex?: string): string {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeAgainstHash(passcode: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(passcode, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function getDemoAdminAuthStatus(): {
  enabledInEnv: boolean;
  hasEnvPasscode: boolean;
  hasClaimedPasscode: boolean;
  isProduction: boolean;
} {
  const isProduction = process.env.NODE_ENV === 'production';
  const enabledInEnv = process.env.ALLOW_DEMO_ADMIN_LOGIN === 'true';
  const hasEnvPasscode = Boolean((process.env.DEMO_ADMIN_PASSCODE || '').trim());
  return {
    enabledInEnv,
    hasEnvPasscode,
    hasClaimedPasscode: demoAdminClaimedLocked && Boolean(claimedDemoAdminPasscodeHash),
    isProduction,
  };
}

export function verifyOrClaimDemoAdminPasscode(
  suppliedPasscode: string | undefined,
): { ok: true } | { ok: false; code: 'ADMIN_DEMO_DISABLED' | 'ADMIN_PASSCODE_REQUIRED' | 'ADMIN_PASSCODE_CLAIM_REQUIRED' | 'ADMIN_PASSCODE_INVALID'; message: string } {
  const status = getDemoAdminAuthStatus();
  const envPasscode = (process.env.DEMO_ADMIN_PASSCODE || '').trim();
  const cleanSupplied = typeof suppliedPasscode === 'string' ? suppliedPasscode.trim() : '';

  // In production, Demo Admin is disabled unless explicitly enabled AND protected by DEMO_ADMIN_PASSCODE
  if (status.isProduction && (!status.enabledInEnv || !envPasscode)) {
    return {
      ok: false,
      code: 'ADMIN_DEMO_DISABLED',
      message:
        'La connexion rapide Démo Administrateur est désactivée en production. Connectez-vous avec votre compte administrateur vérifié.',
    };
  }

  // If DEMO_ADMIN_PASSCODE is configured in env, ALWAYS require exact constant-time match
  if (envPasscode) {
    if (!cleanSupplied) {
      return {
        ok: false,
        code: 'ADMIN_PASSCODE_REQUIRED',
        message: 'Veuillez saisir le code d’accès administrateur démo.',
      };
    }
    const a = crypto.createHash('sha256').update(cleanSupplied, 'utf8').digest();
    const b = crypto.createHash('sha256').update(envPasscode, 'utf8').digest();
    if (!crypto.timingSafeEqual(a, b)) {
      return {
        ok: false,
        code: 'ADMIN_PASSCODE_INVALID',
        message: 'Code d’accès administrateur démo incorrect.',
      };
    }
    return { ok: true };
  }

  // Optional explicit dev bypass only if ALLOW_DEMO_ADMIN_LOGIN=true in non-production
  if (!status.isProduction && status.enabledInEnv) {
    return { ok: true };
  }

  // Preview / non-production first-run claim flow:
  // First operator sets a passcode (min 8 chars), stored scrypt-hashed in server memory
  if (!demoAdminClaimedLocked || !claimedDemoAdminPasscodeHash) {
    if (!cleanSupplied || cleanSupplied.length < 8) {
      return {
        ok: false,
        code: 'ADMIN_PASSCODE_CLAIM_REQUIRED',
        message:
          'Première activation Démo Admin : définissez un mot de passe d’accès temporaire (8 caractères minimum) ou configurez DEMO_ADMIN_PASSCODE.',
      };
    }
    claimedDemoAdminPasscodeHash = hashPasscodeWithSalt(cleanSupplied);
    demoAdminClaimedLocked = true;
    return { ok: true };
  }

  if (!cleanSupplied) {
    return {
      ok: false,
      code: 'ADMIN_PASSCODE_REQUIRED',
      message: 'Veuillez saisir le code d’accès Démo Administrateur défini précédemment.',
    };
  }

  if (!verifyPasscodeAgainstHash(cleanSupplied, claimedDemoAdminPasscodeHash)) {
    return {
      ok: false,
      code: 'ADMIN_PASSCODE_INVALID',
      message: 'Code d’accès Démo Administrateur incorrect.',
    };
  }

  return { ok: true };
}

export function getRequestIp(req: Request): string {
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf.trim()) return cf.trim();
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}
