import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { IntegrationReadiness } from '../shared/types';
import {
  ActionCancelledError,
  describeApiAction,
  emitGlobalToast,
  isActionCancelled,
  requestGlobalConfirmation,
  shouldSkipAutoConfirm,
} from './actionConfirmBus';
import { getEncodedDeviceSignalHeader } from './deviceFingerprint';

export { ActionCancelledError, isActionCancelled };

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

export interface ApiFetchOptions extends RequestInit {
  skipConfirm?: boolean;
  confirmTitle?: string;
  confirmDescription?: string;
  successMessage?: string;
}

export async function apiFetch<T = any>(
  url: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { skipConfirm, confirmTitle, confirmDescription, successMessage, ...fetchOptions } = options;
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const needsConfirmation = !skipConfirm && !shouldSkipAutoConfirm(url, method);
  const actionMeta = describeApiAction(url, method);

  if (needsConfirmation) {
    const confirmed = await requestGlobalConfirmation({
      title: confirmTitle || actionMeta.title,
      description: confirmDescription || actionMeta.description,
      tone: actionMeta.tone,
    });
    if (!confirmed) {
      emitGlobalToast({
        type: 'warning',
        title: 'Action annulée',
        message: `${confirmTitle || actionMeta.title} n’a pas été exécutée.`,
      });
      throw new ActionCancelledError();
    }
    emitGlobalToast({
      type: 'info',
      title: 'Action confirmée · En cours',
      message: confirmTitle || actionMeta.title,
    });
  }

  const headers = new Headers(fetchOptions.headers);
  const [token, deviceHeader] = await Promise.all([
    resolveAuthToken(),
    getEncodedDeviceSignalHeader().catch(() => null),
  ]);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (deviceHeader && !headers.has('X-Geniis-Device-Signal')) {
    headers.set('X-Geniis-Device-Signal', deviceHeader);
  }
  if (typeof fetchOptions.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...fetchOptions, headers, credentials: 'include' });
  const rawText = await response.text().catch(() => '');
  let json: any = {};
  if (rawText.trim()) {
    try {
      json = JSON.parse(rawText);
    } catch {
      if (!response.ok) {
        const msg = `Erreur serveur (${response.status})`;
        if (needsConfirmation) {
          emitGlobalToast({ type: 'error', title: 'Action non aboutie', message: msg });
        }
        throw new Error(msg);
      }
      throw new Error('Réponse serveur inattendue (format non JSON).');
    }
  }
  if (!response.ok) {
    const msg = json?.error || json?.message || `Erreur serveur (${response.status})`;
    if (needsConfirmation) {
      emitGlobalToast({ type: 'error', title: 'Action non aboutie', message: msg });
    }
    const err = new Error(msg) as Error & {
      status?: number;
      code?: string;
      data?: any;
    };
    err.status = response.status;
    err.code = json?.code;
    err.data = json;
    throw err;
  }

  if (needsConfirmation) {
    emitGlobalToast({
      type: 'success',
      title: 'Confirmation : action effectuée',
      message: successMessage || json?.message || actionMeta.successTitle,
    });
  }
  return json as T;
}

export async function downloadAuthenticatedBinary(url: string, fallbackFilename: string): Promise<void> {
  const confirmed = await requestGlobalConfirmation({
    title: 'Télécharger / Exporter le document',
    description: `Confirmez le téléchargement du fichier « ${fallbackFilename} ».`,
  });
  if (!confirmed) {
    emitGlobalToast({
      type: 'warning',
      title: 'Téléchargement annulé',
      message: `Le fichier ${fallbackFilename} n’a pas été téléchargé.`,
    });
    throw new ActionCancelledError();
  }

  emitGlobalToast({
    type: 'info',
    title: 'Préparation du téléchargement',
    message: fallbackFilename,
  });

  const headers = new Headers();
  const token = await resolveAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(url, { headers, credentials: 'include' });
  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    const msg = errJson?.error || `Téléchargement impossible (${response.status})`;
    emitGlobalToast({ type: 'error', title: 'Échec du téléchargement', message: msg });
    throw new Error(msg);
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

  emitGlobalToast({
    type: 'success',
    title: 'Confirmation : téléchargement réussi',
    message: `${filename} prêt dans vos téléchargements.`,
  });
}
