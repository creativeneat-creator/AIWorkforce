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

export function getPgConnectionStringFromEnv(): string {
  return (
    process.env.SUPABASE_DB_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    ''
  ).trim();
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

export function getSupabaseAdmin(): SupabaseClient | null {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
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
  if (!supabaseAuthReady) {
    req.isPreviewSession = true;
    next();
    return;
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentification requise pour accéder à cet espace.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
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
    req.authUser = data.user;
    req.isPreviewSession = false;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(401).json({ error: 'Échec de vérification de session.' });
  }
}
