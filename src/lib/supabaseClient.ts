import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { IntegrationReadiness } from '../shared/types';

let supabaseInstance: SupabaseClient | null = null;
let platformSessionTokenMemory: string | null = null;

export function setPlatformSessionToken(token: string | null) {
  platformSessionTokenMemory = token;
}

export function getPlatformSessionToken(): string | null {
  return platformSessionTokenMemory;
}

export interface PublicSystemConfig {
  readiness: IntegrationReadiness;
  supabase: { url: string; anonKey: string } | null;
}

export async function fetchPublicConfig(): Promise<PublicSystemConfig> {
  const res = await fetch('/api/system/public-config');
  if (!res.ok) {
    throw new Error('Impossible de lire la configuration système.');
  }
  return res.json();
}

export function initSupabaseBrowserClient(cfg: { url: string; anonKey: string }): SupabaseClient {
  if (!supabaseInstance) {
    supabaseInstance = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return supabaseInstance;
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  return supabaseInstance;
}

async function resolveAuthToken(): Promise<string | null> {
  if (platformSessionTokenMemory) return platformSessionTokenMemory;
  if (supabaseInstance) {
    const { data } = await supabaseInstance.auth.getSession();
    if (data.session?.access_token) return data.session.access_token;
  }
  return null;
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = await resolveAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...options, headers, credentials: 'include' });
  const rawText = await response.text().catch(() => '');
  let json: any = {};
  if (rawText.trim()) {
    try {
      json = JSON.parse(rawText);
    } catch {
      if (!response.ok) {
        throw new Error(`Erreur serveur (${response.status})`);
      }
      throw new Error('Réponse serveur inattendue (format non JSON).');
    }
  }
  if (!response.ok) {
    const err = new Error(json?.error || `Erreur serveur (${response.status})`) as Error & {
      status?: number;
      code?: string;
      data?: any;
    };
    err.status = response.status;
    err.code = json?.code;
    err.data = json;
    throw err;
  }
  return json as T;
}

export async function downloadAuthenticatedBinary(url: string, fallbackFilename: string): Promise<void> {
  const headers = new Headers();
  const token = await resolveAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(url, { headers, credentials: 'include' });
  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson?.error || `Téléchargement impossible (${response.status})`);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
}
