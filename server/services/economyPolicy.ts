import type { NextGenEconomyPolicy, PlanTier } from '../../src/shared/types.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';
import { listByomConfigs } from './byomRouter.ts';
import { listConnectedIntegrations } from './integrationsHubEngine.ts';
import { repository } from './repository.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { readVaultSecret } from './vault.ts';

export const SWARMS_DAILY_FREE_LIMIT = 2;
export const PROACTIVE_MIN_CRON_FREE = 60;
export const PROACTIVE_MIN_CRON_PAID = 15;
export const PROACTIVE_MAX_ACTIVE_FREE = 3;
export const LIVE_VOICE_CREDITS_PER_MINUTE = 2;

export interface ResolvedGeminiKey {
  apiKey: string;
  source: 'user_byom_vault' | 'platform_server' | 'none';
  label?: string;
}

/**
 * Resolves a personal BYOM Gemini / Google AI key from the organization's encrypted AES-256-GCM vault
 * FIRST (from `byom_provider_configs` or connected `org_integrations` like `google-gemini` / `google-ai-studio`),
 * falling back to server `GEMINI_API_KEY` only when no personal key is present.
 */
export async function resolveOrganizationGeminiKey(
  organizationId?: string,
): Promise<ResolvedGeminiKey> {
  if (organizationId) {
    try {
      const byoms = await listByomConfigs(organizationId);
      for (const cfg of byoms) {
        const prov = String(cfg.provider || '').toLowerCase();
        const mdl = String(cfg.modelName || '').toLowerCase();
        if (prov === 'google' || mdl.includes('gemini')) {
          const secret = await readVaultSecret({
            organizationId,
            kind: 'byom_api_key',
            targetId: cfg.id,
          }).catch(() => '');
          if (secret && secret.trim()) {
            return {
              apiKey: secret.trim(),
              source: 'user_byom_vault',
              label: cfg.label || 'Clé Gemini BYOM',
            };
          }
        }
      }
    } catch {
      // continue checking org_integrations
    }

    try {
      const integrations = await listConnectedIntegrations(organizationId);
      for (const conn of integrations) {
        const slug = String(conn.slug || '').toLowerCase();
        const name = String(conn.name || '').toLowerCase();
        if (
          conn.status === 'active' &&
          conn.hasSecret &&
          (slug.includes('gemini') || slug.includes('google-ai') || name.includes('gemini'))
        ) {
          const secret = await readVaultSecret({
            organizationId,
            kind: 'cms_token',
            targetId: `int_api_${conn.id}`,
          }).catch(() => '');
          if (secret && secret.trim()) {
            return {
              apiKey: secret.trim(),
              source: 'user_byom_vault',
              label: conn.name || 'Connecteur Gemini BYOM',
            };
          }
        }
      }
    } catch {
      // fallback below
    }
  }

  const serverKey = (process.env.GEMINI_API_KEY || '').trim();
  if (serverKey) {
    return {
      apiKey: serverKey,
      source: 'platform_server',
      label: 'Serveur Geniis',
    };
  }
  return { apiKey: '', source: 'none' };
}

export async function countTodaySwarmRuns(
  organizationId: string,
  memSwarmList: Array<{ createdAt: string }> = [],
): Promise<number> {
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const localCount = memSwarmList.filter((s) => String(s.createdAt || '').startsWith(todayPrefix)).length;

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const startIso = `${todayPrefix}T00:00:00.000Z`;
      const { count, error } = await admin
        .from('agent_swarm_runs')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .gte('created_at', startIso);
      if (!error && typeof count === 'number') {
        return Math.max(count, localCount);
      }
    } catch {
      // fallback
    }
  }
  return localCount;
}

export async function getNextGenEconomyPolicy(
  organizationId: string,
  memSwarmList: Array<{ createdAt: string }> = [],
): Promise<NextGenEconomyPolicy> {
  const [runtime, wallet, geminiResolved, byoms, swarmsUsedToday] = await Promise.all([
    adminPlatformStore.getOrganizationPlanRuntime(organizationId).catch(() => null),
    repository.getWalletSnapshot(organizationId).catch(() => ({
      organizationId,
      purchasedCredits: 0,
      monthlyIncludedCredits: 0,
      updatedAt: new Date().toISOString(),
    })),
    resolveOrganizationGeminiKey(organizationId),
    listByomConfigs(organizationId).catch(() => []),
    countTodaySwarmRuns(organizationId, memSwarmList),
  ]);

  const planTier = (runtime?.planTier || 'free') as PlanTier;
  const planName = runtime?.planSpec?.name || 'Découverte';
  const microPassActive = Boolean(runtime?.microPassActive);
  const isFreePlan = planTier === 'free' && !microPassActive;
  const availableCredits =
    Number(wallet?.purchasedCredits || 0) + Number(wallet?.monthlyIncludedCredits || 0);
  const hasPersonalGeminiByomKey = geminiResolved.source === 'user_byom_vault';
  const hasAnyByomConnector = hasPersonalGeminiByomKey || byoms.length > 0;

  let liveVoiceGeminiAllowed = false;
  let liveVoiceBlockReason: string | null = null;

  if (hasPersonalGeminiByomKey) {
    liveVoiceGeminiAllowed = true;
  } else if (isFreePlan && availableCredits < LIVE_VOICE_CREDITS_PER_MINUTE) {
    liveVoiceGeminiAllowed = false;
    liveVoiceBlockReason =
      'Voix Live HD réservée aux comptes avec clé IA personnelle (BYOM), Pass 24h ou crédits disponibles. Mode Économie (Micro + Voix Navigateur gratuite) activé automatiquement.';
  } else if (!isFreePlan && availableCredits < 1 && !microPassActive) {
    liveVoiceGeminiAllowed = false;
    liveVoiceBlockReason =
      'Solde de crédits insuffisant pour le streaming audio serveur. Utilisez le Mode Économie (Gratuit) ou rechargez vos crédits.';
  } else if (!geminiResolved.apiKey) {
    liveVoiceGeminiAllowed = false;
    liveVoiceBlockReason = 'Clé IA vocale serveur non configurée.';
  } else {
    liveVoiceGeminiAllowed = true;
  }

  const liveVoiceDefaultMode: NextGenEconomyPolicy['liveVoiceDefaultMode'] = hasPersonalGeminiByomKey
    ? 'gemini_live_byom'
    : liveVoiceGeminiAllowed
      ? 'gemini_live_paid'
      : 'eco_browser';

  const liveVoiceMaxSeconds = hasPersonalGeminiByomKey
    ? 1800
    : planTier === 'pro' || planTier === 'business' || planTier === 'business_plus' || planTier === 'enterprise'
      ? 600
      : 180;

  return {
    organizationId,
    planTier,
    planName,
    isFreePlan,
    microPassActive,
    availableCredits,
    hasPersonalGeminiByomKey,
    hasAnyByomConnector,
    liveVoiceDefaultMode,
    liveVoiceGeminiAllowed,
    liveVoiceMaxSeconds,
    liveVoiceCreditsPerMinute: hasPersonalGeminiByomKey ? 0 : LIVE_VOICE_CREDITS_PER_MINUTE,
    liveVoiceBlockReason,
    ragDefaultMode: !isFreePlan || hasPersonalGeminiByomKey ? 'gemini_embedding_2' : 'eco_sparse',
    proactiveMinCronMinutes: isFreePlan ? PROACTIVE_MIN_CRON_FREE : PROACTIVE_MIN_CRON_PAID,
    proactiveMaxActiveJobsFree: PROACTIVE_MAX_ACTIVE_FREE,
    swarmsDailyFreeLimit: SWARMS_DAILY_FREE_LIMIT,
    swarmsUsedToday,
  };
}
