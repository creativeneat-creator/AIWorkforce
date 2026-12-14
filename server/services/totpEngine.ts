import crypto from 'node:crypto';
import QRCode from 'qrcode';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const EPHEMERAL_RECOVERY_PEPPER = crypto.randomBytes(32).toString('hex');

function getRecoveryPepper(): string {
  return (
    (process.env.VAULT_ENCRYPTION_KEY || '').trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    EPHEMERAL_RECOVERY_PEPPER
  );
}

export function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

export function computeHotp(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const msg = Buffer.alloc(8);
  let tmp = Math.floor(counter);
  for (let i = 7; i >= 0; i--) {
    msg[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (binary % 1_000_000).toString().padStart(6, '0');
}

export function verifyTotpWithReplayProtection(params: {
  secretBase32: string;
  code: string;
  lastUsedStep?: number | null;
  nowMs?: number;
  windowSteps?: number;
}): { valid: boolean; matchedStep: number | null; replayBlocked: boolean } {
  const cleanCode = params.code.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, matchedStep: null, replayBlocked: false };
  }
  const step = Math.floor((params.nowMs ?? Date.now()) / 1000 / 30);
  const window = params.windowSteps ?? 1;
  const codeBuf = Buffer.from(cleanCode, 'utf8');

  for (let delta = -window; delta <= window; delta++) {
    const candidateStep = step + delta;
    const expected = computeHotp(params.secretBase32, candidateStep);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === codeBuf.length && crypto.timingSafeEqual(expectedBuf, codeBuf)) {
      if (typeof params.lastUsedStep === 'number' && candidateStep <= params.lastUsedStep) {
        return { valid: false, matchedStep: candidateStep, replayBlocked: true };
      }
      return { valid: true, matchedStep: candidateStep, replayBlocked: false };
    }
  }
  return { valid: false, matchedStep: null, replayBlocked: false };
}

export function buildOtpAuthUri(params: {
  secretBase32: string;
  accountEmail: string;
  issuer?: string;
}): string {
  const issuer = params.issuer || 'Universal AI Workforce';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.accountEmail)}`;
  return `otpauth://totp/${label}?secret=${params.secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpQrDataUrl(otpAuthUri: string): Promise<string> {
  return QRCode.toDataURL(otpAuthUri, {
    width: 240,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export function generateRecoveryCodes(count = 8): {
  plaintextCodes: string[];
  hashedCodes: string[];
} {
  const plaintextCodes: string[] = [];
  const hashedCodes: string[] = [];
  for (let i = 0; i < count; i++) {
    let raw = '';
    for (let j = 0; j < 10; j++) {
      raw += RECOVERY_ALPHABET[crypto.randomInt(0, RECOVERY_ALPHABET.length)];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 10)}`;
    plaintextCodes.push(formatted);
    hashedCodes.push(hashRecoveryCode(formatted));
  }
  return { plaintextCodes, hashedCodes };
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto
    .createHmac('sha256', getRecoveryPepper())
    .update(normalized, 'utf8')
    .digest('hex');
}

export function consumeRecoveryCode(
  storedHashes: string[],
  candidateCode: string,
): { matched: boolean; remainingHashes: string[] } {
  const candidateHash = hashRecoveryCode(candidateCode);
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    const itemBuf = Buffer.from(storedHashes[i], 'hex');
    if (itemBuf.length === candidateBuf.length && crypto.timingSafeEqual(itemBuf, candidateBuf)) {
      matchedIndex = i;
      break;
    }
  }
  if (matchedIndex === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { matched: true, remainingHashes };
}
