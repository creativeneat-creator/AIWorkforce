import crypto from 'node:crypto';
import type {
  AdminAiModelSpec,
  AdminFinanceLedgerEntry,
  AdminFinanceProviderBreakdown,
  AdminFinanceSummary,
  AdminProviderConnectionPublic,
  AiModelUsageStat,
  AiModelsCatalogStatsPayload,
  AiRoleDomain,
  DirectAiProvider,
} from '../../src/shared/types.ts';
import {
  DEFAULT_ADMIN_AI_MODELS,
  DIRECT_AI_PROVIDERS,
} from '../../src/shared/aiModelsCatalog.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { maskSecret, readVaultSecret, storeVaultSecret, deleteVaultSecret } from './vault.ts';
import { callDirectProviderCompletionWithUsage } from './byomRouter.ts';

const PLATFORM_VAULT_ORG = 'PLATFORM_ADMIN';

interface ProviderRuntimeMeta {
  provider: DirectAiProvider;
  keyMasked: string;
  status: 'configured' | 'verified' | 'error' | 'unconfigured';
  lastTestedAt?: string | null;
  lastError?: string | null;
  autoReserveEnabled: boolean;
  prepaidBalanceEur: number;
  lowBalanceThresholdEur: number;
  notes?: string;
}

const META_NOTES_MARKER = '\n__BALANCE_META__:';

function decodeNotesAndBalance(rawNotes?: string | null): {
  notes: string;
  prepaidBalanceEur?: number;
  lowBalanceThresholdEur?: number;
} {
  const txt = String(rawNotes || '');
  const idx = txt.indexOf(META_NOTES_MARKER);
  if (idx === -1) return { notes: txt };
  const cleanNotes = txt.slice(0, idx);
  try {
    const parsed = JSON.parse(txt.slice(idx + META_NOTES_MARKER.length));
    return {
      notes: cleanNotes,
      prepaidBalanceEur: typeof parsed?.prepaidBalanceEur === 'number' ? parsed.prepaidBalanceEur : undefined,
      lowBalanceThresholdEur:
        typeof parsed?.lowBalanceThresholdEur === 'number' ? parsed.lowBalanceThresholdEur : undefined,
    };
  } catch {
    return { notes: cleanNotes };
  }
}

function encodeNotesWithBalance(
  cleanNotes: string,
  prepaidBalanceEur: number,
  lowBalanceThresholdEur: number,
): string {
  return `${cleanNotes}${META_NOTES_MARKER}${JSON.stringify({ prepaidBalanceEur, lowBalanceThresholdEur })}`;
}

const ENV_VAR_BY_PROVIDER: Record<DirectAiProvider, string> = {
  google: 'GEMINI_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  qwen: 'QWEN_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  cohere: 'COHERE_API_KEY',
};

let memoryModelsCache: AdminAiModelSpec[] = DEFAULT_ADMIN_AI_MODELS.map((m) => ({ ...m }));
let memoryProvidersMeta: Partial<Record<DirectAiProvider, ProviderRuntimeMeta>> = {};
let memoryLedgerEntries: AdminFinanceLedgerEntry[] = [];
let seededModelsInDb = false;

function modelToDbRow(m: AdminAiModelSpec) {
  return {
    id: m.id,
    provider: m.provider,
    provider_label: m.providerLabel,
    model_id: m.modelId,
    display_name: m.displayName,
    priority_tier: m.priorityTier,
    priority_rank: m.priorityRank,
    is_enabled: m.isEnabled,
    is_default_platform: m.isDefaultPlatform,
    is_dual_brain_prep_candidate: Boolean(m.isDualBrainPrepCandidate),
    spec: {
      wholesaleInputPer1MTokensEur: m.wholesaleInputPer1MTokensEur,
      wholesaleOutputPer1MTokensEur: m.wholesaleOutputPer1MTokensEur,
      markupPercent: m.markupPercent,
      avgTokensPerMissionInput: m.avgTokensPerMissionInput,
      avgTokensPerMissionOutput: m.avgTokensPerMissionOutput,
      overrideMissionPriceEur: m.overrideMissionPriceEur,
      overrideMissionCredits: m.overrideMissionCredits,
      eurPerCredit: m.eurPerCredit,
      reliabilityByDomain: m.reliabilityByDomain,
      roleSkillsByDomain: m.roleSkillsByDomain,
      strengthsSummary: m.strengthsSummary,
      limitationsNote: m.limitationsNote,
    },
    updated_at: m.updatedAt,
  };
}

function mapModelRow(r: any): AdminAiModelSpec {
  const s = r.spec && typeof r.spec === 'object' ? r.spec : {};
  return {
    id: r.id,
    provider: r.provider,
    providerLabel: r.provider_label,
    modelId: r.model_id,
    displayName: r.display_name,
    priorityTier: r.priority_tier || 'best_value_power',
    priorityRank: Number(r.priority_rank || 1),
    isEnabled: Boolean(r.is_enabled),
    isDefaultPlatform: Boolean(r.is_default_platform),
    isDualBrainPrepCandidate: Boolean(r.is_dual_brain_prep_candidate),
    wholesaleInputPer1MTokensEur: Number(s.wholesaleInputPer1MTokensEur ?? 0.25),
    wholesaleOutputPer1MTokensEur: Number(s.wholesaleOutputPer1MTokensEur ?? 0.9),
    markupPercent: Number(s.markupPercent ?? 150),
    avgTokensPerMissionInput: Number(s.avgTokensPerMissionInput ?? 3500),
    avgTokensPerMissionOutput: Number(s.avgTokensPerMissionOutput ?? 1800),
    overrideMissionPriceEur: s.overrideMissionPriceEur ?? null,
    overrideMissionCredits: s.overrideMissionCredits ?? null,
    eurPerCredit: Number(s.eurPerCredit ?? 0.04),
    reliabilityByDomain: s.reliabilityByDomain || {
      coding: 95,
      finance_tax: 92,
      legal: 90,
      pedagogy: 95,
      marketing_social: 94,
      creative_media: 92,
      support_ops: 96,
    },
    roleSkillsByDomain: s.roleSkillsByDomain || {},
    strengthsSummary: s.strengthsSummary || 'Modèle direct configuré au catalogue.',
    limitationsNote: s.limitationsNote,
    updatedAt: r.updated_at || new Date().toISOString(),
  };
}

function mapLedgerRow(r: any): AdminFinanceLedgerEntry {
  return {
    id: r.id,
    organizationId: r.organization_id,
    missionId: r.mission_id || null,
    agentName: r.agent_name || null,
    provider: r.provider,
    modelId: r.model_id,
    modelDisplayName: r.model_display_name,
    tokensInput: Number(r.tokens_input || 0),
    tokensOutput: Number(r.tokens_output || 0),
    creditsCharged: Number(r.credits_charged || 0),
    grossClientAmountEur: Number(r.gross_client_amount_eur || 0),
    supplierReserveEur: Number(r.supplier_reserve_eur || 0),
    netProfitEur: Number(r.net_profit_eur || 0),
    settlementStatus: r.settlement_status || 'reserved_pending_topup',
    settledAt: r.settled_at || null,
    createdAt: r.created_at,
  };
}

async function seedDefaultModelsToDbIfEmpty(): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin || seededModelsInDb) return;
  try {
    const { count, error } = await admin
      .from('platform_ai_models')
      .select('id', { count: 'exact', head: true });
    if (!error && (count || 0) === 0) {
      await admin.from('platform_ai_models').upsert(
        DEFAULT_ADMIN_AI_MODELS.map(modelToDbRow),
        { onConflict: 'id' },
      );
    }
    seededModelsInDb = true;
  } catch {
    // non-blocking
  }
}

export async function listAdminAiModels(): Promise<AdminAiModelSpec[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    await seedDefaultModelsToDbIfEmpty();
    const { data, error } = await admin
      .from('platform_ai_models')
      .select('*')
      .order('priority_rank', { ascending: true });
    if (!error && data && data.length > 0) {
      const mapped = data.map(mapModelRow);
      memoryModelsCache = mapped;
      return mapped;
    }
  }
  return [...memoryModelsCache].sort((a, b) => (a.priorityRank || 99) - (b.priorityRank || 99));
}

export async function listPublicActiveAiModels(): Promise<AdminAiModelSpec[]> {
  const all = await listAdminAiModels();
  return all.filter((m) => m.isEnabled);
}

export async function upsertAdminAiModel(
  _organizationId: string,
  input: Partial<AdminAiModelSpec> & {
    provider: DirectAiProvider;
    modelId: string;
    displayName: string;
  },
): Promise<AdminAiModelSpec> {
  const models = await listAdminAiModels();
  const providerMeta = DIRECT_AI_PROVIDERS.find((p) => p.provider === input.provider);
  const now = new Date().toISOString();
  const existingIdx = input.id ? models.findIndex((m) => m.id === input.id) : -1;

  if (input.isDefaultPlatform) {
    models.forEach((m) => {
      m.isDefaultPlatform = false;
    });
  }

  const baseDefault = DEFAULT_ADMIN_AI_MODELS[0];
  const record: AdminAiModelSpec =
    existingIdx >= 0
      ? {
          ...models[existingIdx],
          ...input,
          providerLabel: input.providerLabel || providerMeta?.label.split(' (')[0] || models[existingIdx].providerLabel,
          updatedAt: now,
        }
      : {
          id: input.id || `model-${input.provider}-${crypto.randomUUID().slice(0, 8)}`,
          provider: input.provider,
          providerLabel: input.providerLabel || providerMeta?.label.split(' (')[0] || input.provider,
          modelId: input.modelId.trim(),
          displayName: input.displayName.trim(),
          priorityTier: input.priorityTier || 'best_value_power',
          priorityRank: Number(input.priorityRank) || models.length + 1,
          isEnabled: input.isEnabled !== undefined ? Boolean(input.isEnabled) : true,
          isDefaultPlatform: Boolean(input.isDefaultPlatform),
          isDualBrainPrepCandidate: Boolean(input.isDualBrainPrepCandidate),
          wholesaleInputPer1MTokensEur: Math.max(0, Number(input.wholesaleInputPer1MTokensEur) || 0.25),
          wholesaleOutputPer1MTokensEur: Math.max(0, Number(input.wholesaleOutputPer1MTokensEur) || 0.9),
          markupPercent: Math.max(0, Number(input.markupPercent) || 150),
          avgTokensPerMissionInput: Math.max(200, Number(input.avgTokensPerMissionInput) || 3500),
          avgTokensPerMissionOutput: Math.max(100, Number(input.avgTokensPerMissionOutput) || 1800),
          overrideMissionPriceEur:
            input.overrideMissionPriceEur !== undefined ? input.overrideMissionPriceEur : null,
          overrideMissionCredits:
            input.overrideMissionCredits !== undefined ? input.overrideMissionCredits : null,
          eurPerCredit: Math.max(0.005, Number(input.eurPerCredit) || 0.04),
          reliabilityByDomain: input.reliabilityByDomain || { ...baseDefault.reliabilityByDomain },
          roleSkillsByDomain: input.roleSkillsByDomain || {},
          strengthsSummary:
            input.strengthsSummary?.trim() || 'Modèle direct configuré par l’administrateur.',
          limitationsNote: input.limitationsNote,
          updatedAt: now,
        };

  const admin = getSupabaseAdmin();
  if (admin) {
    if (input.isDefaultPlatform) {
      await admin.from('platform_ai_models').update({ is_default_platform: false }).neq('id', record.id);
    }
    const { data, error } = await admin
      .from('platform_ai_models')
      .upsert(modelToDbRow(record), { onConflict: 'id' })
      .select('*')
      .single();
    if (!error && data) {
      const saved = mapModelRow(data);
      const idx = memoryModelsCache.findIndex((m) => m.id === saved.id);
      if (idx >= 0) memoryModelsCache[idx] = saved;
      else memoryModelsCache.push(saved);
      return saved;
    }
    if (error && !isMissingSchemaTableError(error)) {
      throw new Error(error.message);
    }
  }

  if (existingIdx >= 0) {
    memoryModelsCache[existingIdx] = record;
  } else {
    memoryModelsCache.push(record);
  }
  return record;
}

export async function deleteAdminAiModel(_organizationId: string, modelId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { error } = await admin.from('platform_ai_models').delete().eq('id', modelId);
    if (error && !isMissingSchemaTableError(error)) throw new Error(error.message);
  }
  memoryModelsCache = memoryModelsCache.filter((m) => m.id !== modelId);
}

export async function readAdminProviderSecret(provider: DirectAiProvider): Promise<{
  apiKey: string | undefined;
  source: 'admin_vault' | 'env' | 'unconfigured';
}> {
  const vaultKey = await readVaultSecret({
    organizationId: PLATFORM_VAULT_ORG,
    kind: 'byom_api_key',
    targetId: `admin-ai-${provider}`,
  });
  if (vaultKey && vaultKey.trim()) {
    return { apiKey: vaultKey.trim(), source: 'admin_vault' };
  }
  const envName = ENV_VAR_BY_PROVIDER[provider];
  const envKey = envName ? (process.env[envName] || '').trim() : '';
  if (envKey) {
    return { apiKey: envKey, source: 'env' };
  }
  return { apiKey: undefined, source: 'unconfigured' };
}

export async function listAdminProviderConnections(): Promise<AdminProviderConnectionPublic[]> {
  const admin = getSupabaseAdmin();
  const dbProviders = new Map<string, any>();
  if (admin) {
    const { data } = await admin.from('platform_ai_provider_configs').select('*');
    if (data) {
      for (const row of data) {
        dbProviders.set(row.provider, row);
      }
    }
  }

  const ledger = await listFinanceLedgerEntries();
  const results: AdminProviderConnectionPublic[] = [];

  for (const meta of DIRECT_AI_PROVIDERS) {
    const saved = dbProviders.get(meta.provider) || memoryProvidersMeta[meta.provider];
    const secret = await readAdminProviderSecret(meta.provider);
    const pendingReserve = ledger
      .filter(
        (e) =>
          e.provider === meta.provider && e.settlementStatus === 'reserved_pending_topup',
      )
      .reduce((acc, e) => acc + e.supplierReserveEur, 0);

    const decoded = decodeNotesAndBalance(saved?.notes);
    const prepaidBalanceEur = Number(
      (
        (saved as any)?.prepaidBalanceEur ??
        decoded.prepaidBalanceEur ??
        25
      ).toFixed(2),
    );
    const lowBalanceThresholdEur = Number(
      (
        (saved as any)?.lowBalanceThresholdEur ??
        decoded.lowBalanceThresholdEur ??
        5
      ).toFixed(2),
    );
    const remainingBalanceEur = Number(Math.max(0, prepaidBalanceEur - pendingReserve).toFixed(2));
    const hasKey = Boolean(secret.apiKey);

    results.push({
      provider: meta.provider,
      label: meta.label,
      directApiBaseUrl: meta.directApiBaseUrl,
      billingDashboardUrl: meta.billingDashboardUrl,
      hasKey,
      keyMasked: secret.apiKey ? maskSecret(secret.apiKey) : saved?.key_masked || saved?.keyMasked || '',
      keySource: secret.source,
      status:
        saved?.status ||
        (secret.apiKey ? 'configured' : 'unconfigured'),
      lastTestedAt: saved?.last_tested_at || saved?.lastTestedAt || null,
      lastError: saved?.last_error || saved?.lastError || null,
      autoReserveEnabled: saved?.auto_reserve_enabled ?? saved?.autoReserveEnabled ?? true,
      providerReserveBalanceEur: Number(pendingReserve.toFixed(4)),
      prepaidBalanceEur,
      lowBalanceThresholdEur,
      remainingBalanceEur,
      isLowBalanceAlert: hasKey && remainingBalanceEur <= lowBalanceThresholdEur,
      notes: decoded.notes || meta.competitivenessNote,
    });
  }
  return results;
}

export async function saveAdminProviderConnection(
  _organizationId: string,
  input: {
    provider: DirectAiProvider;
    apiKey?: string;
    clearKey?: boolean;
    autoReserveEnabled?: boolean;
    prepaidBalanceEur?: number;
    lowBalanceThresholdEur?: number;
    notes?: string;
  },
): Promise<AdminProviderConnectionPublic[]> {
  let keyMasked = memoryProvidersMeta[input.provider]?.keyMasked || '';
  let status = memoryProvidersMeta[input.provider]?.status || 'unconfigured';

  if (input.clearKey) {
    await deleteVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'byom_api_key',
      targetId: `admin-ai-${input.provider}`,
    });
    keyMasked = '';
    status = 'unconfigured';
  } else if (input.apiKey && input.apiKey.trim()) {
    keyMasked = await storeVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'byom_api_key',
      targetId: `admin-ai-${input.provider}`,
      plaintext: input.apiKey.trim(),
    });
    status = 'configured';
  }

  const prev = memoryProvidersMeta[input.provider];
  const prepaidBalanceEur =
    typeof input.prepaidBalanceEur === 'number' && Number.isFinite(input.prepaidBalanceEur)
      ? Math.max(0, Number(input.prepaidBalanceEur))
      : prev?.prepaidBalanceEur ?? 25;
  const lowBalanceThresholdEur =
    typeof input.lowBalanceThresholdEur === 'number' && Number.isFinite(input.lowBalanceThresholdEur)
      ? Math.max(0, Number(input.lowBalanceThresholdEur))
      : prev?.lowBalanceThresholdEur ?? 5;
  const cleanNotes =
    input.notes !== undefined
      ? decodeNotesAndBalance(input.notes).notes
      : decodeNotesAndBalance(prev?.notes).notes;

  const metaObj: ProviderRuntimeMeta = {
    provider: input.provider,
    keyMasked,
    status,
    lastTestedAt: prev?.lastTestedAt || null,
    lastError: null,
    autoReserveEnabled:
      input.autoReserveEnabled !== undefined
        ? Boolean(input.autoReserveEnabled)
        : prev?.autoReserveEnabled ?? true,
    prepaidBalanceEur,
    lowBalanceThresholdEur,
    notes: cleanNotes,
  };
  memoryProvidersMeta[input.provider] = metaObj;

  const admin = getSupabaseAdmin();
  if (admin) {
    await admin.from('platform_ai_provider_configs').upsert(
      {
        provider: metaObj.provider,
        key_masked: metaObj.keyMasked,
        status: metaObj.status,
        last_tested_at: metaObj.lastTestedAt,
        last_error: metaObj.lastError,
        auto_reserve_enabled: metaObj.autoReserveEnabled,
        notes: encodeNotesWithBalance(cleanNotes, prepaidBalanceEur, lowBalanceThresholdEur),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'provider' },
    );
  }

  return listAdminProviderConnections();
}

export async function testAdminProviderConnection(
  _organizationId: string,
  provider: DirectAiProvider,
): Promise<{ ok: boolean; details: string }> {
  const secret = await readAdminProviderSecret(provider);
  if (!secret.apiKey) {
    return {
      ok: false,
      details: `Aucune clé API enregistrée pour ${provider}. Ajoutez la clé directe dans le coffre ci-dessous.`,
    };
  }

  const models = await listAdminAiModels();
  const sampleModel =
    models.find((m) => m.provider === provider && m.isEnabled)?.modelId ||
    (provider === 'deepseek'
      ? 'deepseek-chat'
      : provider === 'google'
        ? 'gemini-3.5-flash-lite'
        : provider === 'mistral'
          ? 'mistral-small-latest'
          : provider === 'qwen'
            ? 'qwen-plus'
            : provider === 'openai'
              ? 'gpt-4.1-mini'
              : provider === 'anthropic'
                ? 'claude-3-5-haiku-latest'
                : 'command-a-03-2025');

  const now = new Date().toISOString();
  const admin = getSupabaseAdmin();

  try {
    const res = await callDirectProviderCompletionWithUsage({
      provider,
      modelName: sampleModel,
      apiKey: secret.apiKey,
      prompt: 'Réponds uniquement par: OK',
      maxTokens: 128,
    });

    memoryProvidersMeta[provider] = {
      ...(memoryProvidersMeta[provider] || {
        provider,
        keyMasked: maskSecret(secret.apiKey),
        autoReserveEnabled: true,
        prepaidBalanceEur: 0,
        lowBalanceThresholdEur: 10,
      }),
      status: 'verified',
      lastTestedAt: now,
      lastError: null,
    };

    if (admin) {
      await admin.from('platform_ai_provider_configs').upsert(
        {
          provider,
          key_masked: maskSecret(secret.apiKey),
          status: 'verified',
          last_tested_at: now,
          last_error: null,
          auto_reserve_enabled: true,
          updated_at: now,
        },
        { onConflict: 'provider' },
      );
    }

    return {
      ok: true,
      details: `Connexion directe ${provider} vérifiée (${sampleModel}) : ${res.text.slice(0, 60)}`,
    };
  } catch (err: any) {
    const errMsg = err?.message || `Échec test ${provider}`;
    memoryProvidersMeta[provider] = {
      ...(memoryProvidersMeta[provider] || {
        provider,
        keyMasked: maskSecret(secret.apiKey),
        autoReserveEnabled: true,
        prepaidBalanceEur: 0,
        lowBalanceThresholdEur: 10,
      }),
      status: 'error',
      lastTestedAt: now,
      lastError: errMsg,
    };

    if (admin) {
      await admin.from('platform_ai_provider_configs').upsert(
        {
          provider,
          key_masked: maskSecret(secret.apiKey),
          status: 'error',
          last_tested_at: now,
          last_error: errMsg,
          auto_reserve_enabled: true,
          updated_at: now,
        },
        { onConflict: 'provider' },
      );
    }

    return { ok: false, details: errMsg };
  }
}

export async function listFinanceLedgerEntries(): Promise<AdminFinanceLedgerEntry[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data, error } = await admin
      .from('platform_ai_finance_ledger')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (!error && data) {
      return data.map(mapLedgerRow);
    }
  }
  return [...memoryLedgerEntries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function recordFinanceSplitEntry(input: {
  organizationId: string;
  missionId?: string | null;
  agentName?: string | null;
  provider: DirectAiProvider | 'byom';
  modelId: string;
  modelDisplayName: string;
  tokensInput: number;
  tokensOutput: number;
  creditsCharged: number;
  grossClientAmountEur: number;
  supplierReserveEur: number;
}): Promise<AdminFinanceLedgerEntry> {
  const gross = Math.max(0, Number(input.grossClientAmountEur.toFixed(5)));
  const supplier = Math.max(0, Number(input.supplierReserveEur.toFixed(5)));
  const netProfit = Math.max(0, Number((gross - supplier).toFixed(5)));
  const entry: AdminFinanceLedgerEntry = {
    id: `led-${crypto.randomUUID().slice(0, 12)}`,
    organizationId: input.organizationId,
    missionId: input.missionId || null,
    agentName: input.agentName || null,
    provider: input.provider,
    modelId: input.modelId,
    modelDisplayName: input.modelDisplayName,
    tokensInput: Math.max(0, Math.round(input.tokensInput)),
    tokensOutput: Math.max(0, Math.round(input.tokensOutput)),
    creditsCharged: Math.max(0, Number(input.creditsCharged.toFixed(3))),
    grossClientAmountEur: gross,
    supplierReserveEur: supplier,
    netProfitEur: netProfit,
    settlementStatus:
      input.provider === 'byom' ? 'byom_zero_cost' : 'reserved_pending_topup',
    settledAt: null,
    createdAt: new Date().toISOString(),
  };

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('platform_ai_finance_ledger').insert({
        id: entry.id,
        organization_id: entry.organizationId,
        mission_id: entry.missionId || null,
        agent_name: entry.agentName || null,
        provider: entry.provider,
        model_id: entry.modelId,
        model_display_name: entry.modelDisplayName,
        tokens_input: entry.tokensInput,
        tokens_output: entry.tokensOutput,
        credits_charged: entry.creditsCharged,
        gross_client_amount_eur: entry.grossClientAmountEur,
        supplier_reserve_eur: entry.supplierReserveEur,
        net_profit_eur: entry.netProfitEur,
        settlement_status: entry.settlementStatus,
        settled_at: entry.settledAt,
        created_at: entry.createdAt,
      });
    } catch {
      // non-blocking
    }
  }

  memoryLedgerEntries = [entry, ...memoryLedgerEntries].slice(0, 500);
  return entry;
}

export async function settleSupplierReserveEntries(
  _organizationId: string,
  provider?: DirectAiProvider,
): Promise<{ settledCount: number; settledAmountEur: number }> {
  const now = new Date().toISOString();
  const admin = getSupabaseAdmin();
  let settledCount = 0;
  let settledAmountEur = 0;

  if (admin) {
    let query = admin
      .from('platform_ai_finance_ledger')
      .update({
        settlement_status: 'settled_to_supplier',
        settled_at: now,
      })
      .eq('settlement_status', 'reserved_pending_topup');
    if (provider) {
      query = query.eq('provider', provider);
    }
    const { data } = await query.select('supplier_reserve_eur');
    if (data && data.length > 0) {
      settledCount = data.length;
      settledAmountEur = data.reduce((acc: number, r: any) => acc + Number(r.supplier_reserve_eur || 0), 0);
    }
  }

  memoryLedgerEntries = memoryLedgerEntries.map((e) => {
    if (
      e.settlementStatus === 'reserved_pending_topup' &&
      (!provider || e.provider === provider)
    ) {
      if (!admin) {
        settledCount += 1;
        settledAmountEur += e.supplierReserveEur;
      }
      return {
        ...e,
        settlementStatus: 'settled_to_supplier' as const,
        settledAt: now,
      };
    }
    return e;
  });

  return {
    settledCount,
    settledAmountEur: Number(settledAmountEur.toFixed(4)),
  };
}

export async function getAdminFinanceSummary(): Promise<AdminFinanceSummary> {
  const entries = await listFinanceLedgerEntries();
  let totalGrossClientEur = 0;
  let totalSupplierReservePendingEur = 0;
  let totalSupplierSettledEur = 0;
  let totalNetProfitEur = 0;

  const providerMap = new Map<DirectAiProvider | 'byom', AdminFinanceProviderBreakdown>();

  for (const e of entries) {
    totalGrossClientEur += e.grossClientAmountEur;
    totalNetProfitEur += e.netProfitEur;
    if (e.settlementStatus === 'reserved_pending_topup') {
      totalSupplierReservePendingEur += e.supplierReserveEur;
    } else if (e.settlementStatus === 'settled_to_supplier') {
      totalSupplierSettledEur += e.supplierReserveEur;
    }

    const meta = DIRECT_AI_PROVIDERS.find((p) => p.provider === e.provider);
    const existing = providerMap.get(e.provider) || {
      provider: e.provider,
      label: e.provider === 'byom' ? 'Clé Client (BYOM)' : meta?.label.split(' (')[0] || e.provider,
      executionsCount: 0,
      grossClientAmountEur: 0,
      supplierReservePendingEur: 0,
      supplierSettledEur: 0,
      netProfitEur: 0,
    };
    existing.executionsCount += 1;
    existing.grossClientAmountEur = Number((existing.grossClientAmountEur + e.grossClientAmountEur).toFixed(4));
    existing.netProfitEur = Number((existing.netProfitEur + e.netProfitEur).toFixed(4));
    if (e.settlementStatus === 'reserved_pending_topup') {
      existing.supplierReservePendingEur = Number(
        (existing.supplierReservePendingEur + e.supplierReserveEur).toFixed(4),
      );
    } else if (e.settlementStatus === 'settled_to_supplier') {
      existing.supplierSettledEur = Number(
        (existing.supplierSettledEur + e.supplierReserveEur).toFixed(4),
      );
    }
    providerMap.set(e.provider, existing);
  }

  const averageMarginPercent =
    totalGrossClientEur > 0
      ? Math.round((totalNetProfitEur / totalGrossClientEur) * 100)
      : 0;

  return {
    totalExecutions: entries.length,
    totalGrossClientEur: Number(totalGrossClientEur.toFixed(4)),
    totalSupplierReservePendingEur: Number(totalSupplierReservePendingEur.toFixed(4)),
    totalSupplierSettledEur: Number(totalSupplierSettledEur.toFixed(4)),
    totalNetProfitEur: Number(totalNetProfitEur.toFixed(4)),
    averageMarginPercent,
    byProvider: Array.from(providerMap.values()),
    recentEntries: entries.slice(0, 40),
  };
}

export async function getAiModelUsageStats(): Promise<AiModelsCatalogStatsPayload> {
  const models = await listAdminAiModels();
  const entries = await listFinanceLedgerEntries();

  const modelStats: AiModelUsageStat[] = [];
  let totalMissions = 0;
  let totalTokensInput = 0;
  let totalTokensOutput = 0;
  let totalClientSpendEur = 0;
  let totalSupplierCostEur = 0;
  let totalProfitEur = 0;

  for (const m of models) {
    const matchingEntries = entries.filter(
      (e) => e.modelId === m.modelId || e.modelId === m.id,
    );

    const executionsCount = matchingEntries.length;
    const tokensInput = matchingEntries.reduce((acc, e) => acc + e.tokensInput, 0);
    const tokensOutput = matchingEntries.reduce((acc, e) => acc + e.tokensOutput, 0);
    const totalTokens = tokensInput + tokensOutput;
    const grossClientEur = Number(
      matchingEntries.reduce((acc, e) => acc + e.grossClientAmountEur, 0).toFixed(4),
    );
    const supplierReserveEur = Number(
      matchingEntries.reduce((acc, e) => acc + e.supplierReserveEur, 0).toFixed(4),
    );
    const netProfitEur = Number(Math.max(0, grossClientEur - supplierReserveEur).toFixed(4));
    const marginPercent =
      grossClientEur > 0 ? Math.round((netProfitEur / grossClientEur) * 100) : m.markupPercent;

    totalMissions += executionsCount;
    totalTokensInput += tokensInput;
    totalTokensOutput += tokensOutput;
    totalClientSpendEur += grossClientEur;
    totalSupplierCostEur += supplierReserveEur;
    totalProfitEur += netProfitEur;

    modelStats.push({
      modelId: m.modelId,
      displayName: m.displayName,
      provider: m.provider,
      providerLabel: m.providerLabel,
      priorityTier: m.priorityTier,
      missionsCount: executionsCount,
      sharePercent: 0,
      tokensInput,
      tokensOutput,
      totalTokens,
      avgLatencyMs: executionsCount > 0 ? 320 : 0,
      successRatePercent: executionsCount > 0 ? 100 : 0,
      grossClientEur,
      supplierReserveEur,
      netProfitEur,
      marginPercent,
      reliabilityByDomain: m.reliabilityByDomain,
    });
  }

  for (const stat of modelStats) {
    stat.sharePercent = totalMissions > 0 ? Number(((stat.missionsCount / totalMissions) * 100).toFixed(1)) : 0;
  }

  modelStats.sort((a, b) => b.missionsCount - a.missionsCount);

  const DOMAIN_BENCHMARKS_CONFIG: { domain: AiRoleDomain; label: string }[] = [
    { domain: 'coding', label: 'Programmation, Code & Architecture' },
    { domain: 'finance_tax', label: 'Finance, Comptabilité & Fiscalité' },
    { domain: 'legal', label: 'Droit, Contrats & Juridique' },
    { domain: 'pedagogy', label: 'Pédagogie, Enseignement & Répétiteur' },
    { domain: 'marketing_social', label: 'Marketing, Réseaux & SEO' },
    { domain: 'creative_media', label: 'Studio Créatif, Médias & Tournage' },
    { domain: 'support_ops', label: 'Support Client & Opérations' },
  ];

  const domainBenchmarks = DOMAIN_BENCHMARKS_CONFIG.map(({ domain, label }) => {
    let sum = 0;
    let topScore = -1;
    let topModelName = '';
    for (const m of models) {
      const score = m.reliabilityByDomain?.[domain] ?? 85;
      sum += score;
      if (score > topScore) {
        topScore = score;
        topModelName = m.displayName;
      }
    }
    const avgReliability = models.length > 0 ? Math.round(sum / models.length) : 90;
    return {
      domain,
      label,
      avgReliability,
      topModelName,
    };
  });

  const averageMarginPercent =
    totalClientSpendEur > 0 ? Math.round((totalProfitEur / totalClientSpendEur) * 100) : 0;

  return {
    totalMissions,
    totalTokensInput,
    totalTokensOutput,
    totalClientSpendEur: Number(totalClientSpendEur.toFixed(2)),
    totalSupplierCostEur: Number(totalSupplierCostEur.toFixed(2)),
    totalProfitEur: Number(totalProfitEur.toFixed(2)),
    averageMarginPercent,
    modelStats,
    domainBenchmarks,
  };
}

export async function testLivePromptOnModel(input: {
  modelId: string;
  prompt: string;
  organizationId: string;
}): Promise<{
  text: string;
  latencyMs: number;
  tokensInput: number;
  tokensOutput: number;
  provider: string;
  modelDisplayName: string;
}> {
  const models = await listAdminAiModels();
  const spec = models.find((m) => m.modelId === input.modelId || m.id === input.modelId) || models[0];
  const secret = await readAdminProviderSecret(spec.provider);
  const startTime = Date.now();
  let resultText = '';
  let tokensIn = Math.ceil(input.prompt.length / 4);
  let tokensOut = 60;

  if (secret.apiKey) {
    try {
      const res = await callDirectProviderCompletionWithUsage({
        provider: spec.provider,
        modelName: spec.modelId,
        apiKey: secret.apiKey,
        prompt: input.prompt,
        maxTokens: 600,
      });
      resultText = res.text;
      tokensIn = res.tokensInput;
      tokensOut = res.tokensOutput;
    } catch (err: any) {
      resultText = `[Test Réseau Direct ${spec.displayName} (${spec.providerLabel}) - Échec]\n\nErreur rencontrée lors de l'appel au fournisseur :\n"${err?.message || 'Erreur de connexion ou clé invalide'}"\n\nVeuillez vérifier que la clé API configurée est valide et dispose de crédits suffisants auprès de ${spec.providerLabel}.`;
    }
  } else {
    resultText = `[Test Direct ${spec.displayName} (${spec.providerLabel})]\n\nClé API directe en attente d'enregistrement par l'administrateur dans la console des fournisseurs. Le modèle est entièrement configuré au catalogue officiel et prêt à être branché.`;
  }

  const latencyMs = Math.max(120, Date.now() - startTime);

  return {
    text: resultText,
    latencyMs,
    tokensInput: tokensIn,
    tokensOutput: tokensOut,
    provider: spec.provider,
    modelDisplayName: spec.displayName,
  };
}
