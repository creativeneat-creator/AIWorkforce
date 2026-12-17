import crypto from 'node:crypto';
import type {
  AdminFreePoolStatePayload,
  AiRoleDomain,
  FreePoolDurationType,
  FreePoolFailoverEvent,
  FreePoolGlobalConfig,
  FreePoolModelSpec,
  FreePoolProviderConfig,
  FreePoolProviderId,
  FreePoolProviderTelemetry,
  FreePoolTelemetrySummary,
  ModelTargetedCreditAllocation,
  UserFreeAvailabilityStatus,
} from '../../src/shared/types.ts';
import {
  createDefaultFreePoolModels,
  FREE_POOL_PROVIDERS_META,
  inferRoleDomainForFreePool,
} from '../../src/shared/freeAiPoolCatalog.ts';
import { callDirectProviderCompletionWithUsage } from './byomRouter.ts';
import { deleteVaultSecret, maskSecret, readVaultSecret, storeVaultSecret } from './vault.ts';
import { getOrgAntiAbuseSnapshot } from './antiAbuseEngine.ts';

const PLATFORM_VAULT_ORG = 'PLATFORM_ADMIN';
const CONFIG_TARGET_ID = 'free_ai_pool_config_v1';
const USAGE_TARGET_ID = 'free_ai_pool_usage_v1';

interface StoredProviderMeta {
  provider: FreePoolProviderId;
  isEnabled: boolean;
  keyMasked: string;
  status: FreePoolProviderConfig['status'];
  lastTestedAt?: string | null;
  lastError?: string | null;
  durationType: FreePoolDurationType;
  trialStartAt?: string | null;
  trialDurationDays?: number | null;
  dailyRequestLimit: number;
  monthlyRequestLimit: number;
  dailyTokenLimit: number;
  priorityOrder: number;
  notes?: string;
}

interface StoredPoolConfig {
  global: FreePoolGlobalConfig;
  providers: Partial<Record<FreePoolProviderId, StoredProviderMeta>>;
  models: FreePoolModelSpec[];
}

interface ProviderUsageCounters {
  dayKey: string;
  monthKey: string;
  requestsToday: number;
  requestsThisMonth: number;
  tokensToday: number;
  tokensThisMonth: number;
  errorsToday: number;
  failoversOutToday: number;
}

interface StoredPoolUsage {
  dayKey: string;
  monthKey: string;
  providers: Partial<Record<FreePoolProviderId, ProviderUsageCounters>>;
  recentFailovers: FreePoolFailoverEvent[];
}

function getCurrentDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function getNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
  return next.toISOString();
}

function getNextMonthStartIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return next.toISOString();
}

function buildDefaultConfig(): StoredPoolConfig {
  const now = new Date().toISOString();
  const providers: Partial<Record<FreePoolProviderId, StoredProviderMeta>> = {};
  for (const meta of FREE_POOL_PROVIDERS_META) {
    providers[meta.provider] = {
      provider: meta.provider,
      isEnabled: true,
      keyMasked: '',
      status: 'unconfigured',
      lastTestedAt: null,
      lastError: null,
      durationType: meta.defaultDurationType,
      trialStartAt: meta.defaultDurationType === 'trial_days' ? now : null,
      trialDurationDays: meta.defaultTrialDays,
      dailyRequestLimit: meta.defaultDailyRequestLimit,
      monthlyRequestLimit: meta.defaultMonthlyRequestLimit,
      dailyTokenLimit: meta.defaultDailyTokenLimit,
      priorityOrder: meta.defaultPriorityOrder,
      notes: '',
    };
  }
  return {
    global: {
      engineEnabled: true,
      autoFailoverEnabled: true,
      fallbackToPlatformKeyWhenUnconfigured: true,
      userDailyFairUseCap: 15,
      publicStatusMessage:
        'Accès IA Découverte piloté selon la capacité serveur partagée. Passez au Pass Journée 24h ou achetez des crédits pour un modèle précis à tout moment.',
      updatedAt: now,
    },
    providers,
    models: createDefaultFreePoolModels(),
  };
}

function buildDefaultUsage(): StoredPoolUsage {
  return {
    dayKey: getCurrentDayKey(),
    monthKey: getCurrentMonthKey(),
    providers: {},
    recentFailovers: [],
  };
}

let configCache: StoredPoolConfig | null = null;
let configLoaded = false;
let usageCache: StoredPoolUsage | null = null;
let usageLoaded = false;

async function ensureConfigLoaded(): Promise<StoredPoolConfig> {
  if (configLoaded && configCache) return configCache;
  const fallback = buildDefaultConfig();
  try {
    const raw = await readVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: CONFIG_TARGET_ID,
    });
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPoolConfig>;
      const mergedProviders: Partial<Record<FreePoolProviderId, StoredProviderMeta>> = {
        ...fallback.providers,
      };
      if (parsed.providers && typeof parsed.providers === 'object') {
        for (const meta of FREE_POOL_PROVIDERS_META) {
          const p = parsed.providers[meta.provider];
          if (p) {
            mergedProviders[meta.provider] = {
              ...fallback.providers[meta.provider]!,
              ...p,
              provider: meta.provider,
            };
          }
        }
      }
      configCache = {
        global: {
          ...fallback.global,
          ...(parsed.global || {}),
        },
        providers: mergedProviders,
        models:
          Array.isArray(parsed.models) && parsed.models.length > 0
            ? parsed.models
            : fallback.models,
      };
    } else {
      configCache = fallback;
    }
  } catch {
    configCache = fallback;
  } finally {
    configLoaded = true;
  }
  return configCache!;
}

async function persistConfig(cfg: StoredPoolConfig): Promise<void> {
  configCache = cfg;
  configLoaded = true;
  await storeVaultSecret({
    organizationId: PLATFORM_VAULT_ORG,
    kind: 'platform_secret',
    targetId: CONFIG_TARGET_ID,
    plaintext: JSON.stringify(cfg),
  }).catch(() => undefined);
}

function normalizeUsageRollover(usage: StoredPoolUsage): StoredPoolUsage {
  const dayKey = getCurrentDayKey();
  const monthKey = getCurrentMonthKey();
  const nextProviders: Partial<Record<FreePoolProviderId, ProviderUsageCounters>> = {};
  for (const meta of FREE_POOL_PROVIDERS_META) {
    const cur = usage.providers[meta.provider];
    if (!cur) {
      nextProviders[meta.provider] = {
        dayKey,
        monthKey,
        requestsToday: 0,
        requestsThisMonth: 0,
        tokensToday: 0,
        tokensThisMonth: 0,
        errorsToday: 0,
        failoversOutToday: 0,
      };
    } else {
      const sameDay = cur.dayKey === dayKey;
      const sameMonth = cur.monthKey === monthKey;
      nextProviders[meta.provider] = {
        dayKey,
        monthKey,
        requestsToday: sameDay ? Number(cur.requestsToday || 0) : 0,
        requestsThisMonth: sameMonth ? Number(cur.requestsThisMonth || 0) : 0,
        tokensToday: sameDay ? Number(cur.tokensToday || 0) : 0,
        tokensThisMonth: sameMonth ? Number(cur.tokensThisMonth || 0) : 0,
        errorsToday: sameDay ? Number(cur.errorsToday || 0) : 0,
        failoversOutToday: sameDay ? Number(cur.failoversOutToday || 0) : 0,
      };
    }
  }
  return {
    dayKey,
    monthKey,
    providers: nextProviders,
    recentFailovers:
      usage.dayKey === dayKey && Array.isArray(usage.recentFailovers)
        ? usage.recentFailovers.slice(0, 40)
        : [],
  };
}

async function ensureUsageLoaded(): Promise<StoredPoolUsage> {
  if (usageLoaded && usageCache) {
    usageCache = normalizeUsageRollover(usageCache);
    return usageCache;
  }
  let base = buildDefaultUsage();
  try {
    const raw = await readVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: USAGE_TARGET_ID,
    });
    if (raw) {
      const parsed = JSON.parse(raw) as StoredPoolUsage;
      if (parsed && typeof parsed === 'object') {
        base = normalizeUsageRollover({
          dayKey: parsed.dayKey || getCurrentDayKey(),
          monthKey: parsed.monthKey || getCurrentMonthKey(),
          providers: parsed.providers || {},
          recentFailovers: Array.isArray(parsed.recentFailovers) ? parsed.recentFailovers : [],
        });
      }
    } else {
      base = normalizeUsageRollover(base);
    }
  } catch {
    base = normalizeUsageRollover(base);
  } finally {
    usageCache = base;
    usageLoaded = true;
  }
  return usageCache!;
}

async function persistUsage(usage: StoredPoolUsage): Promise<void> {
  usageCache = normalizeUsageRollover(usage);
  usageLoaded = true;
  await storeVaultSecret({
    organizationId: PLATFORM_VAULT_ORG,
    kind: 'platform_secret',
    targetId: USAGE_TARGET_ID,
    plaintext: JSON.stringify(usageCache),
  }).catch(() => undefined);
}

export async function readFreePoolProviderSecret(
  provider: FreePoolProviderId,
): Promise<{ apiKey: string; source: 'admin_vault' | 'env' | 'unconfigured' }> {
  const vaultKey = await readVaultSecret({
    organizationId: PLATFORM_VAULT_ORG,
    kind: 'platform_secret',
    targetId: `free_pool_key_${provider}`,
  }).catch(() => null);
  if (vaultKey && vaultKey.trim()) {
    return { apiKey: vaultKey.trim(), source: 'admin_vault' };
  }
  const meta = FREE_POOL_PROVIDERS_META.find((m) => m.provider === provider);
  if (meta) {
    const envVal = (process.env[meta.envVarHint] || '').trim();
    if (envVal) return { apiKey: envVal, source: 'env' };
  }
  return { apiKey: '', source: 'unconfigured' };
}

function computeProviderAvailability(
  cfg: StoredProviderMeta,
  hasKey: boolean,
  usage: ProviderUsageCounters,
): FreePoolProviderTelemetry {
  let trialDaysRemaining: number | null = null;
  let isExpired = false;
  if (cfg.durationType === 'trial_days' && cfg.trialDurationDays && cfg.trialDurationDays > 0) {
    const startMs = cfg.trialStartAt ? Date.parse(cfg.trialStartAt) : Date.now();
    const endMs = startMs + cfg.trialDurationDays * 24 * 3600 * 1000;
    const diffMs = endMs - Date.now();
    trialDaysRemaining = Math.max(0, Math.ceil(diffMs / (24 * 3600 * 1000)));
    if (diffMs <= 0) isExpired = true;
  }

  const dailyLimit = Math.max(1, Number(cfg.dailyRequestLimit || 1));
  const monthlyLimit = Math.max(1, Number(cfg.monthlyRequestLimit || 1));
  const tokenLimit = Math.max(1000, Number(cfg.dailyTokenLimit || 1000));

  const dailyPct = Math.max(0, Math.min(100, Math.round(((dailyLimit - usage.requestsToday) / dailyLimit) * 100)));
  const monthlyPct = Math.max(
    0,
    Math.min(100, Math.round(((monthlyLimit - usage.requestsThisMonth) / monthlyLimit) * 100)),
  );

  let isAvailableNow = true;
  let unavailableReason: string | null = null;
  if (!cfg.isEnabled) {
    isAvailableNow = false;
    unavailableReason = 'Désactivé par l’Admin';
  } else if (!hasKey) {
    isAvailableNow = false;
    unavailableReason = 'Clé API non configurée';
  } else if (isExpired) {
    isAvailableNow = false;
    unavailableReason = 'Période d’essai expirée';
  } else if (usage.requestsToday >= dailyLimit) {
    isAvailableNow = false;
    unavailableReason = 'Quota journalier atteint';
  } else if (usage.requestsThisMonth >= monthlyLimit) {
    isAvailableNow = false;
    unavailableReason = 'Plafond mensuel atteint';
  } else if (usage.tokensToday >= tokenLimit) {
    isAvailableNow = false;
    unavailableReason = 'Quota tokens/jour atteint';
  }

  return {
    provider: cfg.provider,
    requestsToday: usage.requestsToday,
    requestsThisMonth: usage.requestsThisMonth,
    tokensToday: usage.tokensToday,
    tokensThisMonth: usage.tokensThisMonth,
    errorsToday: usage.errorsToday,
    failoversOutToday: usage.failoversOutToday,
    dailyCapacityRemainingPercent: dailyPct,
    monthlyCapacityRemainingPercent: monthlyPct,
    trialDaysRemaining,
    isAvailableNow,
    unavailableReason,
    nextResetAt:
      cfg.durationType === 'monthly_limit'
        ? getNextMonthStartIso()
        : cfg.durationType === 'trial_days' && cfg.trialStartAt && cfg.trialDurationDays
          ? new Date(Date.parse(cfg.trialStartAt) + cfg.trialDurationDays * 86400000).toISOString()
          : getNextUtcMidnightIso(),
  };
}

export async function getFreePoolAdminState(): Promise<AdminFreePoolStatePayload> {
  const [cfg, usage] = await Promise.all([ensureConfigLoaded(), ensureUsageLoaded()]);

  const providers: FreePoolProviderConfig[] = [];
  const byProvider: Partial<Record<FreePoolProviderId, FreePoolProviderTelemetry>> = {};

  let totalRequestsToday = 0;
  let totalRequestsThisMonth = 0;
  let totalTokensToday = 0;
  let totalDailyCapacityRequests = 0;
  let totalRemainingRequestsToday = 0;
  let activeReadyProvidersCount = 0;
  let totalEnabledProvidersCount = 0;
  let failoversToday = 0;

  for (const meta of FREE_POOL_PROVIDERS_META) {
    const pCfg = cfg.providers[meta.provider]!;
    const secret = await readFreePoolProviderSecret(meta.provider);
    const hasKey = Boolean(secret.apiKey);
    const pUsage = usage.providers[meta.provider] || {
      dayKey: usage.dayKey,
      monthKey: usage.monthKey,
      requestsToday: 0,
      requestsThisMonth: 0,
      tokensToday: 0,
      tokensThisMonth: 0,
      errorsToday: 0,
      failoversOutToday: 0,
    };

    const telemetry = computeProviderAvailability(pCfg, hasKey, pUsage);
    byProvider[meta.provider] = telemetry;

    totalRequestsToday += pUsage.requestsToday;
    totalRequestsThisMonth += pUsage.requestsThisMonth;
    totalTokensToday += pUsage.tokensToday;
    failoversToday += pUsage.failoversOutToday;

    if (pCfg.isEnabled) {
      totalEnabledProvidersCount += 1;
    }
    if (pCfg.isEnabled && hasKey) {
      totalDailyCapacityRequests += pCfg.dailyRequestLimit;
      totalRemainingRequestsToday += Math.max(0, pCfg.dailyRequestLimit - pUsage.requestsToday);
    }
    if (telemetry.isAvailableNow) {
      activeReadyProvidersCount += 1;
    }

    let computedStatus: FreePoolProviderConfig['status'] = pCfg.status;
    if (!hasKey) computedStatus = 'unconfigured';
    else if (telemetry.trialDaysRemaining === 0 && pCfg.durationType === 'trial_days') computedStatus = 'expired';
    else if (!telemetry.isAvailableNow && pCfg.isEnabled) computedStatus = 'exhausted';
    else if (pCfg.status === 'unconfigured') computedStatus = 'configured';

    providers.push({
      provider: meta.provider,
      label: meta.label,
      description: meta.description,
      portalUrl: meta.portalUrl,
      apiBaseUrl: meta.apiBaseUrl,
      envVarHint: meta.envVarHint,
      isEnabled: pCfg.isEnabled,
      hasKey,
      keyMasked: hasKey ? pCfg.keyMasked || maskSecret(secret.apiKey) : '',
      keySource: secret.source,
      status: computedStatus,
      lastTestedAt: pCfg.lastTestedAt || null,
      lastError: pCfg.lastError || null,
      durationType: pCfg.durationType,
      trialStartAt: pCfg.trialStartAt || null,
      trialDurationDays: pCfg.trialDurationDays ?? meta.defaultTrialDays,
      dailyRequestLimit: pCfg.dailyRequestLimit,
      monthlyRequestLimit: pCfg.monthlyRequestLimit,
      dailyTokenLimit: pCfg.dailyTokenLimit,
      priorityOrder: pCfg.priorityOrder,
      notes: pCfg.notes || '',
    });
  }

  providers.sort((a, b) => a.priorityOrder - b.priorityOrder);

  const globalRemainingPercent =
    totalDailyCapacityRequests > 0
      ? Math.max(0, Math.min(100, Math.round((totalRemainingRequestsToday / totalDailyCapacityRequests) * 100)))
      : 0;

  return {
    global: cfg.global,
    providers,
    models: [...cfg.models].sort((a, b) => a.priorityRank - b.priorityRank),
    telemetry: {
      dayKey: usage.dayKey,
      monthKey: usage.monthKey,
      totalRequestsToday,
      totalRequestsThisMonth,
      totalTokensToday,
      totalDailyCapacityRequests,
      totalRemainingRequestsToday,
      globalRemainingPercent,
      activeReadyProvidersCount,
      totalEnabledProvidersCount,
      failoversToday,
      lastFailoverAt: usage.recentFailovers[0]?.at || null,
      recentFailovers: usage.recentFailovers,
      byProvider: byProvider as Record<FreePoolProviderId, FreePoolProviderTelemetry>,
    },
  };
}

export async function saveFreePoolGlobalConfig(
  patch: Partial<FreePoolGlobalConfig>,
): Promise<AdminFreePoolStatePayload> {
  const cfg = await ensureConfigLoaded();
  cfg.global = {
    ...cfg.global,
    ...(patch.engineEnabled !== undefined ? { engineEnabled: Boolean(patch.engineEnabled) } : {}),
    ...(patch.autoFailoverEnabled !== undefined
      ? { autoFailoverEnabled: Boolean(patch.autoFailoverEnabled) }
      : {}),
    ...(patch.fallbackToPlatformKeyWhenUnconfigured !== undefined
      ? { fallbackToPlatformKeyWhenUnconfigured: Boolean(patch.fallbackToPlatformKeyWhenUnconfigured) }
      : {}),
    ...(patch.userDailyFairUseCap !== undefined
      ? { userDailyFairUseCap: Math.max(0, Math.min(500, Number(patch.userDailyFairUseCap || 0))) }
      : {}),
    ...(patch.publicStatusMessage !== undefined
      ? { publicStatusMessage: String(patch.publicStatusMessage || '').trim() }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  await persistConfig(cfg);
  return getFreePoolAdminState();
}

export async function saveFreePoolProviderConfig(
  provider: FreePoolProviderId,
  patch: {
    apiKey?: string;
    clearKey?: boolean;
    isEnabled?: boolean;
    durationType?: FreePoolDurationType;
    trialStartAt?: string | null;
    trialDurationDays?: number | null;
    dailyRequestLimit?: number;
    monthlyRequestLimit?: number;
    dailyTokenLimit?: number;
    priorityOrder?: number;
    notes?: string;
  },
): Promise<AdminFreePoolStatePayload> {
  const cfg = await ensureConfigLoaded();
  const existing = cfg.providers[provider];
  if (!existing) {
    throw new Error(`Fournisseur gratuit inconnu : ${provider}`);
  }

  let keyMasked = existing.keyMasked;
  let status = existing.status;

  if (patch.clearKey) {
    await deleteVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: `free_pool_key_${provider}`,
    }).catch(() => undefined);
    keyMasked = '';
    status = 'unconfigured';
  } else if (patch.apiKey && patch.apiKey.trim()) {
    const cleanKey = patch.apiKey.trim();
    await storeVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: `free_pool_key_${provider}`,
      plaintext: cleanKey,
    });
    keyMasked = maskSecret(cleanKey);
    status = 'configured';
  }

  const nextDuration = patch.durationType || existing.durationType;
  const nextTrialStart =
    patch.trialStartAt !== undefined
      ? patch.trialStartAt
      : nextDuration === 'trial_days' && !existing.trialStartAt
        ? new Date().toISOString()
        : existing.trialStartAt;

  cfg.providers[provider] = {
    ...existing,
    isEnabled: patch.isEnabled !== undefined ? Boolean(patch.isEnabled) : existing.isEnabled,
    keyMasked,
    status,
    durationType: nextDuration,
    trialStartAt: nextTrialStart,
    trialDurationDays:
      patch.trialDurationDays !== undefined
        ? patch.trialDurationDays === null
          ? null
          : Math.max(1, Number(patch.trialDurationDays))
        : existing.trialDurationDays,
    dailyRequestLimit:
      patch.dailyRequestLimit !== undefined
        ? Math.max(1, Number(patch.dailyRequestLimit))
        : existing.dailyRequestLimit,
    monthlyRequestLimit:
      patch.monthlyRequestLimit !== undefined
        ? Math.max(1, Number(patch.monthlyRequestLimit))
        : existing.monthlyRequestLimit,
    dailyTokenLimit:
      patch.dailyTokenLimit !== undefined
        ? Math.max(1000, Number(patch.dailyTokenLimit))
        : existing.dailyTokenLimit,
    priorityOrder:
      patch.priorityOrder !== undefined ? Math.max(1, Number(patch.priorityOrder)) : existing.priorityOrder,
    notes: patch.notes !== undefined ? String(patch.notes) : existing.notes,
  };

  await persistConfig(cfg);
  return getFreePoolAdminState();
}

export async function updateFreePoolModelSpec(
  modelSpecId: string,
  patch: Partial<Pick<FreePoolModelSpec, 'isEnabled' | 'priorityRank' | 'domains' | 'bestForSummary'>>,
): Promise<AdminFreePoolStatePayload> {
  const cfg = await ensureConfigLoaded();
  const idx = cfg.models.findIndex((m) => m.id === modelSpecId);
  if (idx === -1) throw new Error('Modèle gratuit introuvable.');
  cfg.models[idx] = {
    ...cfg.models[idx],
    ...(patch.isEnabled !== undefined ? { isEnabled: Boolean(patch.isEnabled) } : {}),
    ...(patch.priorityRank !== undefined ? { priorityRank: Math.max(1, Number(patch.priorityRank)) } : {}),
    ...(Array.isArray(patch.domains) ? { domains: patch.domains } : {}),
    ...(patch.bestForSummary !== undefined ? { bestForSummary: String(patch.bestForSummary) } : {}),
    updatedAt: new Date().toISOString(),
  };
  await persistConfig(cfg);
  return getFreePoolAdminState();
}

export async function testFreePoolProvider(
  provider: FreePoolProviderId,
): Promise<{ ok: boolean; latencyMs: number; message: string; state: AdminFreePoolStatePayload }> {
  const cfg = await ensureConfigLoaded();
  const pCfg = cfg.providers[provider];
  if (!pCfg) throw new Error('Fournisseur gratuit inconnu.');
  const secret = await readFreePoolProviderSecret(provider);
  if (!secret.apiKey) {
    throw new Error(`Aucune clé configurée pour ${provider}.`);
  }
  const model =
    cfg.models.find((m) => m.provider === provider && m.isEnabled) ||
    cfg.models.find((m) => m.provider === provider);
  if (!model) {
    throw new Error('Aucun modèle associé à ce fournisseur.');
  }

  const startedAt = Date.now();
  try {
    const out = await callDirectProviderCompletionWithUsage({
      provider,
      modelName: model.modelId,
      apiKey: secret.apiKey,
      prompt: 'Réponds uniquement par "OK".',
      maxTokens: 20,
    });
    const latencyMs = Date.now() - startedAt;
    pCfg.status = 'verified';
    pCfg.lastTestedAt = new Date().toISOString();
    pCfg.lastError = null;
    await persistConfig(cfg);
    return {
      ok: true,
      latencyMs,
      message: `Connexion validée sur ${model.displayName} (${latencyMs} ms) : "${out.text.slice(0, 40)}"`,
      state: await getFreePoolAdminState(),
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    pCfg.status = 'error';
    pCfg.lastTestedAt = new Date().toISOString();
    pCfg.lastError = err?.message || 'Erreur inconnue';
    await persistConfig(cfg);
    return {
      ok: false,
      latencyMs,
      message: err?.message || 'Échec du test de connexion.',
      state: await getFreePoolAdminState(),
    };
  }
}

export async function resetFreePoolUsageCounters(): Promise<AdminFreePoolStatePayload> {
  const fresh = normalizeUsageRollover(buildDefaultUsage());
  await persistUsage(fresh);
  return getFreePoolAdminState();
}

export async function getFreePoolOperationalSummary(): Promise<{
  engineEnabled: boolean;
  readyCount: number;
  fallbackToPlatformKeyWhenUnconfigured: boolean;
  userDailyFairUseCap: number;
  globalRemainingPercent: number;
}> {
  const state = await getFreePoolAdminState();
  return {
    engineEnabled: state.global.engineEnabled,
    readyCount: state.telemetry.activeReadyProvidersCount,
    fallbackToPlatformKeyWhenUnconfigured: state.global.fallbackToPlatformKeyWhenUnconfigured,
    userDailyFairUseCap: state.global.userDailyFairUseCap,
    globalRemainingPercent: state.telemetry.globalRemainingPercent,
  };
}

export async function buildUserFreeAvailabilityStatus(input: {
  organizationId?: string;
  planTier: string;
  microPassActive: boolean;
  microPassExpiresAt: string | null;
  dailyUsed: number;
  modelCreditBalances: ModelTargetedCreditAllocation[];
}): Promise<UserFreeAvailabilityStatus> {
  const state = await getFreePoolAdminState();
  const isFreeTier = input.planTier === 'free' && !input.microPassActive;
  const dailyCap = state.global.userDailyFairUseCap;

  const abuseSnap =
    input.organizationId && isFreeTier
      ? await getOrgAntiAbuseSnapshot({
          organizationId: input.organizationId,
          userDailyUsed: input.dailyUsed,
          userDailyCap: dailyCap,
          planTier: input.planTier,
        }).catch(() => null)
      : null;

  const effectiveUsed = abuseSnap ? Math.max(input.dailyUsed, abuseSnap.clusterEffectiveUsed) : input.dailyUsed;
  const dailyRemaining = dailyCap > 0 ? Math.max(0, dailyCap - effectiveUsed) : 999;

  const hasPlatformFallback =
    state.global.fallbackToPlatformKeyWhenUnconfigured && Boolean((process.env.GEMINI_API_KEY || '').trim());
  const freeEngineOperational =
    state.global.engineEnabled &&
    (state.telemetry.activeReadyProvidersCount > 0 || hasPlatformFallback);

  let availabilityLevel: UserFreeAvailabilityStatus['availabilityLevel'] = 'optimal';
  let availabilityLabel = 'Capacité serveur optimale';
  if (!state.global.engineEnabled) {
    availabilityLevel = 'unavailable';
    availabilityLabel = 'Moteur découverte temporairement en pause';
  } else if (abuseSnap?.phoneStepUpRequired) {
    availabilityLevel = 'busy';
    availabilityLabel = 'Vérification SMS requise pour continuer';
  } else if (
    !freeEngineOperational ||
    (state.telemetry.activeReadyProvidersCount > 0 &&
      state.telemetry.globalRemainingPercent <= 0 &&
      !hasPlatformFallback)
  ) {
    availabilityLevel = 'unavailable';
    availabilityLabel = 'Serveur gratuit saturé pour le moment';
  } else if (dailyCap > 0 && dailyRemaining <= 0) {
    availabilityLevel = 'busy';
    availabilityLabel = 'Limite journalière gratuite atteinte';
  } else if (
    (state.telemetry.activeReadyProvidersCount > 0 && state.telemetry.globalRemainingPercent < 25) ||
    (dailyCap > 0 && dailyRemaining <= 3)
  ) {
    availabilityLevel = 'moderate';
    availabilityLabel = 'Capacité modérée (forte affluence)';
  }

  const modelCreditsTotal = input.modelCreditBalances.reduce(
    (sum, item) => sum + Number(item.creditsRemaining || 0),
    0,
  );

  return {
    planTier: input.planTier,
    isFreeTier,
    microPassActive: input.microPassActive,
    microPassExpiresAt: input.microPassExpiresAt,
    availabilityLevel,
    availabilityLabel,
    availabilityDetail:
      state.global.publicStatusMessage ||
      'Accès gratuit soumis à la capacité serveur partagée. Passez au Pass Journée 24h ou achetez des crédits pour un modèle précis.',
    dailyUsed: effectiveUsed,
    dailyCap,
    dailyRemaining,
    freeEngineOperational,
    modelCreditsTotal: Number(modelCreditsTotal.toFixed(2)),
    modelCreditBalances: input.modelCreditBalances,
    phoneStepUpRequired: Boolean(abuseSnap?.phoneStepUpRequired),
    phoneStepUpReason: abuseSnap?.phoneStepUpReason || null,
    phoneVerified: Boolean(abuseSnap?.phoneVerified),
    softDegraded: Boolean(abuseSnap?.softDegraded),
    clusterEffectiveUsed: effectiveUsed,
    clusterEffectiveCap: dailyCap,
  };
}

export async function callFreePoolWithAutoFailover(input: {
  prompt: string;
  systemInstruction?: string;
  agentRole?: string | null;
  maxTokens?: number;
  jsonMode?: boolean;
  preferLightweight?: boolean;
}): Promise<{
  text: string;
  provider: FreePoolProviderId;
  modelId: string;
  modelDisplayName: string;
  tokensInput: number;
  tokensOutput: number;
  domain: AiRoleDomain;
}> {
  const [cfg, usage] = await Promise.all([ensureConfigLoaded(), ensureUsageLoaded()]);
  if (!cfg.global.engineEnabled) {
    throw new Error('FREE_POOL_DISABLED');
  }

  const domain = inferRoleDomainForFreePool(input.agentRole, input.prompt);
  const candidates: Array<{ model: FreePoolModelSpec; providerCfg: StoredProviderMeta; apiKey: string; score: number }> = [];

  for (const model of cfg.models) {
    if (!model.isEnabled) continue;
    const pCfg = cfg.providers[model.provider];
    if (!pCfg || !pCfg.isEnabled) continue;
    const secret = await readFreePoolProviderSecret(model.provider);
    if (!secret.apiKey) continue;

    const pUsage = usage.providers[model.provider] || {
      dayKey: usage.dayKey,
      monthKey: usage.monthKey,
      requestsToday: 0,
      requestsThisMonth: 0,
      tokensToday: 0,
      tokensThisMonth: 0,
      errorsToday: 0,
      failoversOutToday: 0,
    };
    const telemetry = computeProviderAvailability(pCfg, true, pUsage);
    if (!telemetry.isAvailableNow) continue;

    const domainMatchBonus = model.domains.includes(domain) ? -500 : model.domains.includes('general') ? -100 : 0;
    const isLiteModel = /lite|8b|nano|mini|gemma/i.test(`${model.modelId} ${model.displayName}`);
    const liteBonus = input.preferLightweight && isLiteModel ? -350 : 0;
    const score = domainMatchBonus + liteBonus + pCfg.priorityOrder * 10 + model.priorityRank;
    candidates.push({ model, providerCfg: pCfg, apiKey: secret.apiKey, score });
  }

  if (candidates.length === 0) {
    throw new Error('FREE_POOL_NO_CAPACITY');
  }

  candidates.sort((a, b) => a.score - b.score);
  const maxAttempts = cfg.global.autoFailoverEnabled ? candidates.length : 1;
  let lastErrorMsg = 'Aucune réponse';

  for (let i = 0; i < maxAttempts; i++) {
    const candidate = candidates[i];
    const pUsage = usage.providers[candidate.model.provider]!;
    try {
      const effectiveMaxTokens = input.preferLightweight
        ? Math.min(1150, candidate.model.maxOutputTokens || 1150, input.maxTokens || 1150)
        : Math.min(candidate.model.maxOutputTokens || 4096, input.maxTokens || 2400);
      const out = await callDirectProviderCompletionWithUsage({
        provider: candidate.model.provider,
        modelName: candidate.model.modelId,
        apiKey: candidate.apiKey,
        prompt: input.prompt,
        systemInstruction: input.systemInstruction,
        maxTokens: effectiveMaxTokens,
        jsonMode: input.jsonMode,
      });

      pUsage.requestsToday += 1;
      pUsage.requestsThisMonth += 1;
      pUsage.tokensToday += out.tokensInput + out.tokensOutput;
      pUsage.tokensThisMonth += out.tokensInput + out.tokensOutput;
      await persistUsage(usage);

      return {
        text: out.text,
        provider: candidate.model.provider,
        modelId: candidate.model.modelId,
        modelDisplayName: `${candidate.model.displayName} · Mode Découverte`,
        tokensInput: out.tokensInput,
        tokensOutput: out.tokensOutput,
        domain,
      };
    } catch (err: any) {
      lastErrorMsg = err?.message || 'Provider error';
      pUsage.errorsToday += 1;
      const nextCandidate = i + 1 < maxAttempts ? candidates[i + 1] : null;
      if (nextCandidate) {
        pUsage.failoversOutToday += 1;
        usage.recentFailovers = [
          {
            id: `fo-${crypto.randomUUID().slice(0, 8)}`,
            at: new Date().toISOString(),
            fromProvider: candidate.model.provider,
            fromModelId: candidate.model.modelId,
            toProvider: nextCandidate.model.provider,
            toModelId: nextCandidate.model.modelId,
            reason: lastErrorMsg.slice(0, 120),
            domain,
          },
          ...usage.recentFailovers,
        ].slice(0, 40);
      }
      await persistUsage(usage);
    }
  }

  throw new Error(`FREE_POOL_EXHAUSTED:${lastErrorMsg}`);
}
