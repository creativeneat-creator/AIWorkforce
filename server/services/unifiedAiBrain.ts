import { GoogleGenAI } from '@google/genai';
import type {
  AgentAiModelPreference,
  AiRoleDomain,
  DirectAiProvider,
  FreePoolProviderId,
} from '../../src/shared/types.ts';
import { computeModelMissionEconomics } from '../../src/shared/aiModelsCatalog.ts';
import { resolveAiRoleDomain } from '../../src/shared/roleQaChecklists.ts';
import {
  listPublicActiveAiModels,
  readAdminProviderSecret,
  recordFinanceSplitEntry,
} from './adminAiCatalogStore.ts';
import {
  callDirectProviderCompletionWithUsage,
  listByomConfigs,
} from './byomRouter.ts';
import { readVaultSecret } from './vault.ts';
import { fetchOrganizationMemoryDigest } from './enterpriseMemory.ts';
import {
  buildGrandRagContext,
  lookupAgentIntelligenceCache,
  recordAgentIntelligenceCache,
  resolveGrandRagSignature,
} from './grandRagAndCacheService.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';
import {
  callFreePoolWithAutoFailover,
  getFreePoolOperationalSummary,
} from './freeAiPoolStore.ts';
import {
  embedFreeTierWatermark,
  enforceAndConsumeFreePoolAntiAbuseGate,
} from './antiAbuseEngine.ts';

export interface UnifiedAiRequest {
  organizationId?: string;
  userId?: string;
  preference?: AgentAiModelPreference;
  prompt: string;
  /** Optional clean question/instruction key used for exact + semantic cache matching (ideal when `prompt` wraps dynamic history/metadata). */
  cachePrompt?: string;
  contentsParts?: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  >;
  systemInstruction?: string;
  jsonMode?: boolean;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
  maxTokens?: number;
  fallbackGeminiModel?: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  includeOrgMemory?: boolean;
  bypassCache?: boolean;
  cacheTtlDays?: number;
  missionId?: string | null;
  agentName?: string | null;
  agentId?: string | null;
  agentRole?: string | null;
  agentDepartment?: string | null;
  roleDomain?: AiRoleDomain;
  operationLabel?: string;
  recordLedger?: boolean;
  availableCredits?: number;
  /** When true, strictly uses Cache -> BYOM -> Free AI Pool (0 € / 0 credit), never falling back to paid Catalog or paid server GEMINI_API_KEY. */
  ecoOnly?: boolean;
}

export interface UnifiedAiResponse {
  text: string;
  provider: DirectAiProvider | FreePoolProviderId | 'byom';
  modelId: string;
  modelUsed?: string;
  modelDisplayName: string;
  tokensInput: number;
  tokensOutput: number;
  creditsCharged: number;
  grossClientAmountEur: number;
  supplierReserveEur: number;
  cacheHit?: boolean;
  cacheMatchType?: 'exact' | 'semantic';
}

export function parseJsonSafely<T>(rawText: string | undefined | null, fallback: T): T {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf(']');
    const isArrayFirst =
      firstArr >= 0 && (firstObj === -1 || firstArr < firstObj) && lastArr > firstArr;
    const slice = isArrayFirst
      ? cleaned.slice(firstArr, lastArr + 1)
      : firstObj >= 0 && lastObj > firstObj
        ? cleaned.slice(firstObj, lastObj + 1)
        : '';
    if (!slice) return fallback;
    try {
      return JSON.parse(slice) as T;
    } catch {
      return fallback;
    }
  }
}

async function runGoogleNativeWithParts(input: {
  apiKey: string;
  modelName: string;
  prompt: string;
  contentsParts?: UnifiedAiRequest['contentsParts'];
  systemInstruction?: string;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
}): Promise<{ text: string; tokensInput: number; tokensOutput: number }> {
  const ai = new GoogleGenAI({
    apiKey: input.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const contents =
    input.contentsParts && input.contentsParts.length > 0
      ? { parts: input.contentsParts }
      : input.prompt;
  const response = await ai.models.generateContent({
    model: input.modelName || 'gemini-4-hydrogen',
    contents,
    config: {
      ...(input.systemInstruction ? { systemInstruction: input.systemInstruction } : {}),
      ...(input.jsonMode || input.responseSchema ? { responseMimeType: 'application/json' } : {}),
      ...(input.responseSchema ? { responseSchema: input.responseSchema } : {}),
    },
  });
  const text = (response.text || '').trim();
  const usage = (response as any)?.usageMetadata;
  return {
    text,
    tokensInput: Number(usage?.promptTokenCount) || Math.ceil(input.prompt.length / 4),
    tokensOutput: Number(usage?.candidatesTokenCount) || Math.ceil(text.length / 4),
  };
}

/**
 * Unified "One Brain Router":
 * 1) User's own BYOM connector (when text-only & configured)
 * 2) Enabled Admin AI Catalog models with valid keys (ordered by explicit choice -> default -> priorityRank)
 * 3) Built-in GEMINI_API_KEY fallback
 * Transparently falls through if any provider errors out mid-chain and logs real usage into the finance ledger.
 */
export async function generateUnifiedAiTextOrJson(
  req: UnifiedAiRequest,
): Promise<UnifiedAiResponse> {
  const hasBinaryAttachment = Boolean(
    req.contentsParts?.some((p) => 'inlineData' in p && p.inlineData?.data),
  );

  const cacheablePromptBase = (req.cachePrompt ?? req.prompt).trim();

  let effectiveSystem = req.systemInstruction || '';
  if (req.includeOrgMemory && req.organizationId) {
    const ragContext = await buildGrandRagContext({
      organizationId: req.organizationId,
      agentId: req.agentId || undefined,
      agentRole: req.agentRole || undefined,
      queryText: cacheablePromptBase,
    });
    if (ragContext) {
      effectiveSystem = `${effectiveSystem}\n\n${ragContext}`.trim();
    } else {
      const digest = await fetchOrganizationMemoryDigest(req.organizationId);
      if (digest) {
        effectiveSystem = `${effectiveSystem}\n\nMémoire partagée de l'organisation :\n${digest}`.trim();
      }
    }
  }

  // 0) Persistent & Semantic Cache Check: zero-credit instant response if already answered
  const requestedModel =
    req.preference?.mode === 'admin_catalog'
      ? req.preference.catalogModelId
      : req.preference?.mode === 'user_byom'
        ? 'byom'
        : req.fallbackGeminiModel || 'gemini-4-hydrogen';

  const ragSig =
    req.organizationId && req.includeOrgMemory
      ? await resolveGrandRagSignature(req.organizationId)
      : '';

  if (!hasBinaryAttachment && req.organizationId && !req.bypassCache && cacheablePromptBase.length >= 6) {
    try {
      const cached = await lookupAgentIntelligenceCache({
        organizationId: req.organizationId,
        agentId: req.agentId || req.agentName,
        userId: req.userId,
        ragSignature: ragSig,
        modelId: requestedModel,
        prompt: cacheablePromptBase,
        ttlDays: req.cacheTtlDays,
      });
      if (cached.hit && cached.entry) {
        const cachedModelLower = String(cached.entry.modelId || '').toLowerCase();
        const inferredProvider: DirectAiProvider | 'byom' =
          req.preference?.mode === 'user_byom'
            ? 'byom'
            : cachedModelLower.includes('gpt') || cachedModelLower.startsWith('o1') || cachedModelLower.startsWith('o3')
              ? 'openai'
              : cachedModelLower.includes('claude')
                ? 'anthropic'
                : cachedModelLower.includes('grok')
                  ? 'byom'
                  : cachedModelLower.includes('mistral') || cachedModelLower.includes('codestral')
                    ? 'mistral'
                    : cachedModelLower.includes('deepseek')
                      ? 'deepseek'
                      : cachedModelLower.includes('gemini')
                        ? 'google'
                        : 'google';
        return {
          text: cached.entry.responseText,
          provider: inferredProvider,
          modelId: cached.entry.modelId,
          modelUsed: cached.entry.modelId,
          modelDisplayName: `${cached.entry.modelId} · ⚡ ${cached.matchType === 'semantic' ? 'Cache Sémantique' : 'Cache Exact'} (0 crédit)`,
          tokensInput: 0,
          tokensOutput: 0,
          creditsCharged: 0,
          grossClientAmountEur: 0,
          supplierReserveEur: 0,
          cacheHit: true,
          cacheMatchType: cached.matchType,
        };
      }
    } catch {
      // non-blocking cache lookup error
    }
  }

  const cacheSuccessResponse = (
    text: string,
    modelId: string,
    tokensIn: number,
    tokensOut: number,
    credits: number,
  ) => {
    if (!hasBinaryAttachment && req.organizationId && text && !req.bypassCache && cacheablePromptBase.length >= 6) {
      void recordAgentIntelligenceCache({
        organizationId: req.organizationId,
        agentId: req.agentId || req.agentName,
        userId: req.userId,
        ragSignature: ragSig,
        modelId,
        prompt: cacheablePromptBase,
        responseText: text,
        tokensInput: tokensIn,
        tokensOutput: tokensOut,
        creditsCharged: credits,
      });
    }
  };

  const errors: string[] = [];

  // 1) User BYOM route (text-only workloads)
  if (!hasBinaryAttachment && req.organizationId) {
    try {
      const configs = await listByomConfigs(req.organizationId);
      const chosenByom =
        (req.preference?.mode === 'user_byom' && req.preference.byomConfigId
          ? configs.find((c) => c.id === req.preference?.byomConfigId)
          : undefined) ||
        (req.preference?.mode === 'user_byom'
          ? configs.find((c) => c.isDefault) || configs[0]
          : undefined);

      if (chosenByom) {
        const userKey = await readVaultSecret({
          organizationId: req.organizationId,
          kind: 'byom_api_key',
          targetId: chosenByom.id,
        });
        if (userKey || chosenByom.provider === 'ollama_compatible') {
          const out = await callDirectProviderCompletionWithUsage({
            provider: chosenByom.provider,
            modelName: chosenByom.modelName,
            apiKey: userKey || '',
            prompt: req.prompt,
            systemInstruction: effectiveSystem || undefined,
            endpointUrl: chosenByom.endpointUrl,
            maxTokens: req.maxTokens || 2600,
            jsonMode: Boolean(req.jsonMode || req.responseSchema),
          });
          if (req.recordLedger !== false && req.organizationId) {
            await recordFinanceSplitEntry({
              organizationId: req.organizationId,
              missionId: req.missionId || null,
              agentName: req.agentName || null,
              provider: 'byom',
              modelId: chosenByom.modelName,
              modelDisplayName: `${chosenByom.label} (BYOM)`,
              tokensInput: out.tokensInput,
              tokensOutput: out.tokensOutput,
              creditsCharged: 0,
              grossClientAmountEur: 0,
              supplierReserveEur: 0,
            });
          }
          cacheSuccessResponse(out.text, chosenByom.modelName, out.tokensInput, out.tokensOutput, 0);
          return {
            text: out.text,
            provider: 'byom',
            modelId: chosenByom.modelName,
            modelDisplayName: `${chosenByom.label} (${chosenByom.modelName}) · BYOM`,
            tokensInput: out.tokensInput,
            tokensOutput: out.tokensOutput,
            creditsCharged: 0,
            grossClientAmountEur: 0,
            supplierReserveEur: 0,
          };
        }
      }
    } catch (err: any) {
      errors.push(`BYOM: ${err?.message || 'error'}`);
    }
  }

  const runtime = req.organizationId
    ? await adminPlatformStore.getOrganizationPlanRuntime(req.organizationId).catch(() => null)
    : null;
  const isFreeDiscoveryMode = Boolean(
    runtime && runtime.planTier === 'free' && !runtime.microPassActive,
  );
  const targetedModelBalance =
    isFreeDiscoveryMode &&
    req.organizationId &&
    req.preference?.mode === 'admin_catalog' &&
    req.preference.catalogModelId
      ? await adminPlatformStore
          .getModelTargetedBalance(req.organizationId, req.preference.catalogModelId)
          .catch(() => 0)
      : 0;
  const hasTargetedModelAllowance = targetedModelBalance > 0;
  const useEcoPoolRoute = Boolean(
    req.ecoOnly || (isFreeDiscoveryMode && !hasTargetedModelAllowance && req.preference?.mode !== 'user_byom'),
  );

  // 1a) Zero-Burn Eco / Free Discovery Mode routing (uses Admin Free AI Pool, 0 paid credits burned)
  if (useEcoPoolRoute) {
    const freeSummary = await getFreePoolOperationalSummary();
    if (!freeSummary.engineEnabled && !req.ecoOnly) {
      throw new Error(
        'Le mode Découverte gratuit est temporairement en pause sur nos serveurs. Activez le Pass Journée 24h ou achetez des crédits pour un modèle précis pour continuer immédiatement.',
      );
    }

    let gateResult = { softDegraded: false, preferLightweight: false };
    if (req.organizationId) {
      gateResult = await enforceAndConsumeFreePoolAntiAbuseGate({
        organizationId: req.organizationId,
        userId: req.userId,
        prompt: cacheablePromptBase || req.prompt,
        agentRole: req.agentRole,
        dailyCap: freeSummary.userDailyFairUseCap,
        orgDailyUsedBefore: runtime?.dailyUsed || 0,
      });
      await adminPlatformStore.consumeDailyMissionSlot(
        req.organizationId,
        freeSummary.userDailyFairUseCap,
      );
    }

    const isStructuredJson = Boolean(
      req.jsonMode || req.responseSchema || req.responseMimeType === 'application/json',
    );

    if (!hasBinaryAttachment) {
      try {
        const freeOut = await callFreePoolWithAutoFailover({
          prompt: req.prompt,
          systemInstruction: effectiveSystem || undefined,
          agentRole: req.agentRole,
          maxTokens: gateResult.softDegraded ? Math.min(1150, req.maxTokens || 1150) : req.maxTokens,
          jsonMode: isStructuredJson,
          preferLightweight: gateResult.preferLightweight,
        });
        const outputText =
          !isStructuredJson && req.organizationId
            ? await embedFreeTierWatermark(freeOut.text, req.organizationId)
            : freeOut.text;
        cacheSuccessResponse(
          outputText,
          freeOut.modelId,
          freeOut.tokensInput,
          freeOut.tokensOutput,
          0,
        );
        return {
          text: outputText,
          provider: freeOut.provider,
          modelId: freeOut.modelId,
          modelUsed: freeOut.modelId,
          modelDisplayName: freeOut.modelDisplayName,
          tokensInput: freeOut.tokensInput,
          tokensOutput: freeOut.tokensOutput,
          creditsCharged: 0,
          grossClientAmountEur: 0,
          supplierReserveEur: 0,
        };
      } catch (freeErr: any) {
        errors.push(`FreePool: ${freeErr?.message || 'no capacity'}`);
      }
    }

    // Optional lightweight fallback ONLY when NOT strict ecoOnly and admin enabled fallbackToPlatformKeyWhenUnconfigured
    const platformGeminiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!req.ecoOnly && freeSummary.fallbackToPlatformKeyWhenUnconfigured && platformGeminiKey) {
      const liteModel = 'gemini-3.5-flash-lite';
      const out = await runGoogleNativeWithParts({
        apiKey: platformGeminiKey,
        modelName: liteModel,
        prompt: req.prompt,
        contentsParts: req.contentsParts,
        systemInstruction: effectiveSystem || undefined,
        jsonMode: isStructuredJson,
        responseSchema: req.responseSchema,
      });
      const outputText =
        !isStructuredJson && req.organizationId
          ? await embedFreeTierWatermark(out.text, req.organizationId)
          : out.text;
      cacheSuccessResponse(outputText, liteModel, out.tokensInput, out.tokensOutput, 0);
      return {
        text: outputText,
        provider: 'google_free',
        modelId: liteModel,
        modelUsed: liteModel,
        modelDisplayName: `${liteModel} · Mode Découverte`,
        tokensInput: out.tokensInput,
        tokensOutput: out.tokensOutput,
        creditsCharged: 0,
        grossClientAmountEur: 0,
        supplierReserveEur: 0,
      };
    }

    throw new Error(
      req.ecoOnly
        ? 'Mode Économie (0 €) : capacité gratuite temporairement saturée et aucun repli payant autorisé. Réessayez dans un instant, ajoutez votre clé BYOM ou basculez vers le mode Standard (Crédits).'
        : 'Capacité serveur Découverte actuellement saturée. Revenez après la réinitialisation du quota, activez un Pass Journée 24h ou achetez des crédits pour un modèle précis.',
    );
  }

  // 1b) Enforce pre-flight credit balance & dynamic daily mission cap (unless user BYOM or targeted model credits apply)
  if (
    typeof req.availableCredits === 'number' &&
    req.availableCredits <= 0 &&
    req.preference?.mode !== 'user_byom' &&
    !hasTargetedModelAllowance
  ) {
    throw new Error(
      `Crédits insuffisants (${req.availableCredits} cr. disponibles). Rechargez votre portefeuille ou activez un connecteur BYOM.`,
    );
  }

  let allowedTiers: Array<'best_value_power' | 'affordable_elite' | 'premium_frontier'> = [
    'best_value_power',
    'affordable_elite',
    'premium_frontier',
  ];
  if (req.organizationId && !hasTargetedModelAllowance) {
    try {
      await adminPlatformStore.consumeDailyMissionSlot(req.organizationId);
      if (
        runtime &&
        Array.isArray(runtime.entitlements.allowedAiModelTiers) &&
        runtime.entitlements.allowedAiModelTiers.length > 0
      ) {
        allowedTiers = runtime.entitlements.allowedAiModelTiers;
      }
    } catch (capErr: any) {
      if (capErr?.message?.includes('Plafond journalier') || capErr?.message?.includes('Limite journalière')) {
        throw capErr;
      }
    }
  }

  // 2) Admin Catalog configured models (sorted by requested -> default -> priorityRank)
  try {
    const fullCatalog = await listPublicActiveAiModels();
    const tierFilteredCatalog = hasTargetedModelAllowance
      ? fullCatalog
      : fullCatalog.filter((m) => allowedTiers.includes(m.priorityTier));
    const catalog = tierFilteredCatalog.length > 0 ? tierFilteredCatalog : fullCatalog;
    const effectiveDomain: AiRoleDomain =
      req.roleDomain || resolveAiRoleDomain(req.agentRole, req.agentDepartment);
    const hasExplicitCatalogChoice =
      req.preference?.mode === 'admin_catalog' && Boolean(req.preference.catalogModelId);
    const sorted = [...catalog].sort((a, b) => {
      if (hasExplicitCatalogChoice) {
        const aReq = req.preference?.catalogModelId === a.id ? -10000 : 0;
        const bReq = req.preference?.catalogModelId === b.id ? -10000 : 0;
        if (aReq !== bReq) return aReq - bReq;
      }
      const aScore = a.reliabilityByDomain?.[effectiveDomain] ?? a.reliabilityByDomain?.general ?? 85;
      const bScore = b.reliabilityByDomain?.[effectiveDomain] ?? b.reliabilityByDomain?.general ?? 85;
      // Prefer the clearly stronger model for this role domain (margin > 1 pt)
      if (Math.abs(aScore - bScore) > 1) {
        return bScore - aScore;
      }
      // Tie-breaker: platform default, then highest value (lowest priorityRank)
      const aDefault = a.isDefaultPlatform ? -100 : 0;
      const bDefault = b.isDefaultPlatform ? -100 : 0;
      return aDefault + (a.priorityRank || 99) - (bDefault + (b.priorityRank || 99));
    });

    for (const modelSpec of sorted) {
      // Binary/multimodal requests require Google native model
      if (hasBinaryAttachment && modelSpec.provider !== 'google') continue;
      const secret = await readAdminProviderSecret(modelSpec.provider);
      if (!secret.apiKey) continue;

      try {
        const completion =
          modelSpec.provider === 'google'
            ? await runGoogleNativeWithParts({
                apiKey: secret.apiKey,
                modelName: hasBinaryAttachment ? 'gemini-4-hydrogen' : modelSpec.modelId,
                prompt: req.prompt,
                contentsParts: req.contentsParts,
                systemInstruction: effectiveSystem || undefined,
                jsonMode: req.jsonMode,
                responseSchema: req.responseSchema,
              })
            : await callDirectProviderCompletionWithUsage({
                provider: modelSpec.provider,
                modelName: modelSpec.modelId,
                apiKey: secret.apiKey,
                prompt: req.prompt,
                systemInstruction: effectiveSystem || undefined,
                maxTokens: req.maxTokens || 2600,
                jsonMode: Boolean(req.jsonMode || req.responseSchema),
              });

        const economics = computeModelMissionEconomics(modelSpec, 40);
        const actualWholesaleEur =
          (completion.tokensInput / 1_000_000) * modelSpec.wholesaleInputPer1MTokensEur +
          (completion.tokensOutput / 1_000_000) * modelSpec.wholesaleOutputPer1MTokensEur;
        const supplierReserveEur = Number(Math.max(0.0001, actualWholesaleEur).toFixed(5));
        const grossClientAmountEur = Number(
          Math.max(supplierReserveEur, supplierReserveEur * (1 + modelSpec.markupPercent / 100)).toFixed(5),
        );

        let usedTargetedCredit = false;
        if (
          req.organizationId &&
          isFreeDiscoveryMode &&
          req.preference?.mode === 'admin_catalog' &&
          req.preference.catalogModelId === modelSpec.id
        ) {
          const consumed = await adminPlatformStore.consumeModelTargetedCredits(
            req.organizationId,
            modelSpec.id,
            economics.creditsPerMission,
          );
          usedTargetedCredit = consumed.consumed;
        }

        if (req.recordLedger !== false && req.organizationId) {
          await recordFinanceSplitEntry({
            organizationId: req.organizationId,
            missionId: req.missionId || null,
            agentName: req.agentName || null,
            provider: modelSpec.provider,
            modelId: modelSpec.modelId,
            modelDisplayName: modelSpec.displayName,
            tokensInput: completion.tokensInput,
            tokensOutput: completion.tokensOutput,
            creditsCharged: economics.creditsPerMission,
            grossClientAmountEur,
            supplierReserveEur,
          });
        }

        cacheSuccessResponse(
          completion.text,
          modelSpec.modelId,
          completion.tokensInput,
          completion.tokensOutput,
          economics.creditsPerMission,
        );

        return {
          text: completion.text,
          provider: modelSpec.provider,
          modelId: modelSpec.modelId,
          modelUsed: modelSpec.modelId,
          modelDisplayName: usedTargetedCredit
            ? `${modelSpec.displayName} (${modelSpec.modelId}) · Crédit Modèle`
            : `${modelSpec.displayName} (${modelSpec.modelId})`,
          tokensInput: completion.tokensInput,
          tokensOutput: completion.tokensOutput,
          creditsCharged: usedTargetedCredit ? 0 : economics.creditsPerMission,
          grossClientAmountEur,
          supplierReserveEur,
        };
      } catch (err: any) {
        errors.push(`${modelSpec.provider}/${modelSpec.modelId}: ${err?.message || 'error'}`);
      }
    }
  } catch (err: any) {
    errors.push(`Catalog: ${err?.message || 'error'}`);
  }

  // 3) Server built-in Gemini fallback
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) {
    throw new Error(
      errors[0] ||
        'Aucun fournisseur IA n’est actuellement disponible. Configurez une clé API dans le catalogue ou votre profil.',
    );
  }

  const fallbackModel = req.fallbackGeminiModel || 'gemini-4-hydrogen';
  const out = await runGoogleNativeWithParts({
    apiKey: geminiKey,
    modelName: fallbackModel,
    prompt: req.prompt,
    contentsParts: req.contentsParts,
    systemInstruction: effectiveSystem || undefined,
    jsonMode: Boolean(req.jsonMode || req.responseSchema || req.responseMimeType === 'application/json'),
    responseSchema: req.responseSchema,
  });

  const supplierReserveEur = Number(
    ((out.tokensInput / 1_000_000) * 0.45 + (out.tokensOutput / 1_000_000) * 1.65).toFixed(5),
  );
  const grossClientAmountEur = Number((supplierReserveEur * 2.5).toFixed(5));

  if (req.recordLedger !== false && req.organizationId) {
    await recordFinanceSplitEntry({
      organizationId: req.organizationId,
      missionId: req.missionId || null,
      agentName: req.agentName || null,
      provider: 'google',
      modelId: fallbackModel,
      modelDisplayName: `Gemini (${fallbackModel})`,
      tokensInput: out.tokensInput,
      tokensOutput: out.tokensOutput,
      creditsCharged: 1,
      grossClientAmountEur,
      supplierReserveEur,
    });
  }

  cacheSuccessResponse(out.text, fallbackModel, out.tokensInput, out.tokensOutput, 1);

  return {
    text: out.text,
    provider: 'google',
    modelId: fallbackModel,
    modelUsed: fallbackModel,
    modelDisplayName: fallbackModel,
    tokensInput: out.tokensInput,
    tokensOutput: out.tokensOutput,
    creditsCharged: 1,
    grossClientAmountEur,
    supplierReserveEur,
  };
}
