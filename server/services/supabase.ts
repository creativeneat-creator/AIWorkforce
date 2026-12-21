import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Request, Response, NextFunction } from 'express';
import type { IntegrationReadiness } from '../../src/shared/types.ts';

let cachedAdminClient: SupabaseClient | null = null;
let cachedPublicClient: SupabaseClient | null = null;

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceRoleKey };
}

export function isValidPgUrlScheme(value: string): boolean {
  const v = value.trim().toLowerCase();
  return v.startsWith('postgres://') || v.startsWith('postgresql://');
}

export function normalizePgConnectionString(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/^['"]|['"]$/g, '');
  if (!isValidPgUrlScheme(cleaned)) return cleaned;

  const schemeEnd = cleaned.indexOf('://');
  if (schemeEnd === -1) return cleaned;
  const scheme = cleaned.slice(0, schemeEnd);
  const rest = cleaned.slice(schemeEnd + 3);

  // Split path/query from authority using first '/', '?', or '#'
  let pathIdx = rest.length;
  for (const sep of ['/', '?', '#']) {
    const idx = rest.indexOf(sep);
    if (idx !== -1 && idx < pathIdx) pathIdx = idx;
  }

  const authority = rest.slice(0, pathIdx);
  const pathAndQuery = rest.slice(pathIdx);

  // Use the LAST '@' in authority so passwords containing '@' (e.g. "Pass93@") split properly
  const lastAt = authority.lastIndexOf('@');
  if (lastAt === -1) return cleaned;

  const credentials = authority.slice(0, lastAt);
  const hostPort = authority.slice(lastAt + 1);
  const colonIdx = credentials.indexOf(':');
  if (colonIdx === -1) return cleaned;

  const user = credentials.slice(0, colonIdx);
  const rawPassword = credentials.slice(colonIdx + 1);

  let decodedPassword = rawPassword;
  try {
    decodedPassword = decodeURIComponent(rawPassword);
  } catch {
    decodedPassword = rawPassword;
  }
  const encodedPassword = encodeURIComponent(decodedPassword);

  return `${scheme}://${user}:${encodedPassword}@${hostPort}${pathAndQuery}`;
}

export function getPgEnvDiagnostics(): {
  activeSource: 'DATABASE_URL' | 'POSTGRES_URL' | 'SUPABASE_DB_URL' | null;
  ignoredVars: { name: string; reason: string }[];
  connectionString: string;
} {
  const candidates: { name: 'DATABASE_URL' | 'POSTGRES_URL' | 'SUPABASE_DB_URL'; value: string }[] = [
    { name: 'DATABASE_URL', value: (process.env.DATABASE_URL || '').trim() },
    { name: 'POSTGRES_URL', value: (process.env.POSTGRES_URL || '').trim() },
    { name: 'SUPABASE_DB_URL', value: (process.env.SUPABASE_DB_URL || '').trim() },
  ];

  const ignoredVars: { name: string; reason: string }[] = [];
  let activeSource: 'DATABASE_URL' | 'POSTGRES_URL' | 'SUPABASE_DB_URL' | null = null;
  let connectionString = '';

  for (const cand of candidates) {
    if (!cand.value) continue;
    if (isValidPgUrlScheme(cand.value)) {
      if (!connectionString) {
        activeSource = cand.name;
        connectionString = normalizePgConnectionString(cand.value);
      }
    } else {
      ignoredVars.push({
        name: cand.name,
        reason: cand.value.toLowerCase().startsWith('http')
          ? 'Contient une URL HTTPS au lieu d’une URI postgres:// ou postgresql://'
          : 'Ne commence pas par postgres:// ou postgresql://',
      });
    }
  }

  return { activeSource, ignoredVars, connectionString };
}

export function getPgConnectionStringFromEnv(): string {
  return getPgEnvDiagnostics().connectionString;
}

export function extractSupabaseProjectRef(supabaseUrl: string): string | null {
  try {
    const host = new URL(supabaseUrl).hostname;
    const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function isMissingSchemaTableError(
  err: { code?: string; message?: string; details?: string; hint?: string } | null | undefined,
): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST204' || code === '42703' || code === '42501') {
    return true;
  }
  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the') ||
    msg.includes('schema cache') ||
    msg.includes('permission denied') ||
    msg.includes('relation "')
  );
}

export function getIntegrationReadiness(): IntegrationReadiness {
  const supa = getSupabaseConfig();
  const r2Account = (process.env.R2_ACCOUNT_ID || '').trim();
  const r2Key = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const r2Secret = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const r2Bucket = (process.env.R2_BUCKET_NAME || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  const missingEnvVars: string[] = [];
  if (!supa.url) missingEnvVars.push('SUPABASE_URL');
  if (!supa.anonKey) missingEnvVars.push('SUPABASE_ANON_KEY');
  if (!supa.serviceRoleKey) missingEnvVars.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!r2Account) missingEnvVars.push('R2_ACCOUNT_ID');
  if (!r2Key) missingEnvVars.push('R2_ACCESS_KEY_ID');
  if (!r2Secret) missingEnvVars.push('R2_SECRET_ACCESS_KEY');
  if (!r2Bucket) missingEnvVars.push('R2_BUCKET_NAME');

  const supabaseAuthReady = Boolean(supa.url && supa.anonKey);
  const supabaseDbReady = Boolean(supa.url && supa.serviceRoleKey);
  const r2StorageReady = Boolean(r2Account && r2Key && r2Secret && r2Bucket);
  const geminiReady = Boolean(geminiKey);

  return {
    supabaseAuthReady,
    supabaseDbReady,
    r2StorageReady,
    geminiReady,
    persistenceMode: supabaseDbReady ? 'supabase_postgres' : 'session_preview_unconfigured',
    missingEnvVars,
  };
}

function getSupabaseTimeoutFetch(): typeof globalThis.fetch {
  const timeoutMs = Math.max(2000, Number(process.env.SUPABASE_FETCH_TIMEOUT_MS || 12000));
  return async (input: Parameters<typeof globalThis.fetch>[0], init?: Parameters<typeof globalThis.fetch>[1]) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Supabase timeout after ${timeoutMs}ms`)), timeoutMs);
    const outerSignal = init?.signal;
    const onOuterAbort = () => controller.abort(outerSignal?.reason);
    if (outerSignal) {
      if (outerSignal.aborted) {
        clearTimeout(timer);
        controller.abort(outerSignal.reason);
      } else {
        outerSignal.addEventListener('abort', onOuterAbort, { once: true });
      }
    }
    try {
      return await globalThis.fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  };
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: getSupabaseTimeoutFetch() },
    });
  }
  return cachedAdminClient;
}

export function getSupabasePublic(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  if (!cachedPublicClient) {
    cachedPublicClient = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: getSupabaseTimeoutFetch() },
    });
  }
  return cachedPublicClient;
}

import { verifyPlatformSessionToken, type PlatformSessionPayload } from './oauthAndSession.ts';

export interface AuthenticatedRequest extends Request {
  authUser?: User;
  platformSession?: PlatformSessionPayload;
  isPreviewSession?: boolean;
}

export async function verifySupabaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer uaw1.')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const session = verifyPlatformSessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
      return;
    }
    req.platformSession = session;
    req.authUser = {
      id: session.sub,
      email: session.email,
      app_metadata: { provider: session.authProvider },
      user_metadata: {
        full_name: session.fullName || '',
        demo_key: session.demoKey || null,
        is_demo_non_admin: session.demoKey === 'enterprise' || session.demoKey === 'individual',
      },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    } as unknown as User;
    req.isPreviewSession = !getIntegrationReadiness().supabaseDbReady;
    next();
    return;
  }

  const { supabaseAuthReady } = getIntegrationReadiness();
  const allowUnauthPreview =
    process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNAUTH_PREVIEW === 'true';

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    if (!supabaseAuthReady && allowUnauthPreview) {
      req.isPreviewSession = true;
      next();
      return;
    }
    res.status(401).json({
      error: 'Authentification requise pour accéder à cet espace.',
    });
    return;
  }

  if (!supabaseAuthReady) {
    res.status(401).json({
      error: 'Session invalide ou expirée. Veuillez vous connecter.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const { createHash } = await import('node:crypto');
  const tokenKey = createHash('sha256').update(token).digest('hex');
  const gAuth = globalThis as typeof globalThis & {
    __supaAuthCache?: Map<string, { user: User; expiresAt: number }>;
  };
  if (!gAuth.__supaAuthCache) gAuth.__supaAuthCache = new Map();
  const cachedAuth = gAuth.__supaAuthCache.get(tokenKey);
  if (cachedAuth && cachedAuth.expiresAt > Date.now()) {
    req.authUser = cachedAuth.user;
    req.isPreviewSession = false;
    next();
    return;
  }

  const verifierClient = getSupabaseAdmin() ?? getSupabasePublic();
  if (!verifierClient) {
    res.status(503).json({ error: 'Service d’identification momentanément indisponible.' });
    return;
  }

  try {
    const { data, error } = await verifierClient.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({ error: 'Session invalide ou expirée.' });
      return;
    }
    if (gAuth.__supaAuthCache.size >= 300) {
      const oldest = gAuth.__supaAuthCache.keys().next().value;
      if (oldest) gAuth.__supaAuthCache.delete(oldest);
    }
    gAuth.__supaAuthCache.set(tokenKey, { user: data.user, expiresAt: Date.now() + 60_000 });
    req.authUser = data.user;
    req.isPreviewSession = false;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(401).json({ error: 'Échec de vérification de session.' });
  }
}
