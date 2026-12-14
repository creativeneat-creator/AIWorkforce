import { GoogleGenAI, Type } from '@google/genai';
import type {
  AccessLevel,
  AgentAiModelPreference,
  AgentPlatformAccessGrant,
  AutonomyLevel,
  CustomNeedField,
  DirectAiProvider,
  ModelTier,
  PermissionScopeType,
  RiskClass,
  SupportedLanguage,
} from '../../src/shared/types.ts';
import {
  buildExpertSystemPrompt,
  findCountrySpec,
} from '../../src/shared/roleIntelligence.ts';
import { computeModelMissionEconomics } from '../../src/shared/aiModelsCatalog.ts';
import {
  listPublicActiveAiModels,
  readAdminProviderSecret,
} from './adminAiCatalogStore.ts';
import {
  callDirectProviderCompletionWithUsage,
  listByomConfigs,
} from './byomRouter.ts';
import { readVaultSecret } from './vault.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur d’intelligence opérationnelle est momentanément indisponible.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Route exclusively to active Gemini 4 series model supported cleanly in standard tier
export function selectGeminiModel(tier: ModelTier = 'balanced'): string {
  switch (tier) {
    case 'fast':
      return 'gemini-3.5-flash-lite';
    case 'balanced':
    case 'reasoning':
    case 'multimodal':
    default:
      return 'gemini-4-hydrogen';
  }
}

export async function generateProfessionWithUAIE(input: {
  instruction: string;
  domain?: string;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const model = selectGeminiModel('balanced');

  const response = await ai.models.generateContent({
    model,
    contents: `Transforme cette demande utilisateur en définition de métier complète et exploitable dans la plateforme Universal AI Workforce.\n\nDomaine indiqué : ${input.domain || 'Auto-détecté'}\nLangue de sortie : ${input.language}\nInstruction : ${input.instruction}`,
    config: {
      systemInstruction:
        'Tu es le Universal Profession Creator du moteur UAIE. Génère des fiches métiers rigoureuses, sans jargon inutile, sans promesses impossibles. Si le métier appartient à un domaine réglementé (santé, juridique, défense/police, finance réglementée), marque isRegulated=true et rédige une guardrailPolicy stricte interdisant diagnostic médical, prescription, avis juridique contraignant ou action violente/tactique.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          domain: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          isRegulated: { type: Type.BOOLEAN },
          guardrailPolicy: { type: Type.STRING },
          responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          tasks: { type: Type.ARRAY, items: { type: Type.STRING } },
          skillsRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
          toolsRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
          softwareRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
          defaultPermissions: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedDeliverables: { type: Type.ARRAY, items: { type: Type.STRING } },
          workMethods: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'title',
          'domain',
          'category',
          'description',
          'isRegulated',
          'responsibilities',
          'tasks',
          'skillsRequired',
          'toolsRequired',
          'softwareRequired',
          'defaultPermissions',
          'expectedDeliverables',
          'workMethods',
        ],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return { parsed: JSON.parse(text), modelUsed: model };
}

export async function designAgentWithUAIE(input: {
  prompt: string;
  professionTitle?: string;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const model = selectGeminiModel('balanced');

  const response = await ai.models.generateContent({
    model,
    contents: `Crée un agent IA structuré pour cette mission.\nMétier associé : ${input.professionTitle || 'Polyvalent'}\nLangue : ${input.language}\nBesoin utilisateur : ${input.prompt}`,
    config: {
      systemInstruction:
        'Tu es le UAIE Agent Builder. Génère un agent avec nom professionnel réaliste, intitulé de poste, département, résumé de mission clair, niveau d’autonomie recommandé (1=Assisté, 2=Supervisé, 3=Autonome interne, 4=Autonome contrôlé, 5=Autopilot encadré), plafond de risque (A à E), mémoire initiale et procédures.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          roleTitle: { type: Type.STRING },
          department: { type: Type.STRING },
          missionSummary: { type: Type.STRING },
          autonomyLevel: { type: Type.INTEGER },
          riskCeiling: { type: Type.STRING },
          initialFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
          initialProcedures: { type: Type.ARRAY, items: { type: Type.STRING } },
          suggestedScheduleMode: { type: Type.STRING },
        },
        required: [
          'name',
          'roleTitle',
          'department',
          'missionSummary',
          'autonomyLevel',
          'riskCeiling',
          'initialFacts',
          'initialProcedures',
          'suggestedScheduleMode',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    name: string;
    roleTitle: string;
    department: string;
    missionSummary: string;
    autonomyLevel: number;
    riskCeiling: string;
    initialFacts: string[];
    initialProcedures: string[];
    suggestedScheduleMode: string;
  };

  const clampAutonomy = Math.min(5, Math.max(1, Number(parsed.autonomyLevel) || 2)) as AutonomyLevel;
  const validRisk = (['A', 'B', 'C', 'D', 'E'].includes(parsed.riskCeiling)
    ? parsed.riskCeiling
    : 'B') as RiskClass;

  return {
    ...parsed,
    autonomyLevel: clampAutonomy,
    riskCeiling: validRisk,
    modelUsed: model,
  };
}

export async function compileNaturalLanguagePermission(input: {
  naturalLanguageRule: string;
  agentRole: string;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const model = selectGeminiModel('balanced');

  const response = await ai.models.generateContent({
    model,
    contents: `Rôle de l'agent : ${input.agentRole}\nLangue : ${input.language}\nRègle demandée en langage naturel : "${input.naturalLanguageRule}"`,
    config: {
      systemInstruction:
        "Tu es le compilateur de permissions du Universal Permission Center. Traduis l'instruction naturelle en règle structurée et en résumé clair sans jargon technique. Classes de risque : A (lecture seule / brouillon interne), B (création/modification locale contrôlée), C (publication externe ou action tierce -> validation explicite recommandée), D (suppression / données sensibles / administration -> validation obligatoire), E (financier / critique -> blocage ou double validation humaine obligatoire).",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          compiledSummary: { type: Type.STRING },
          accessLevels: { type: Type.ARRAY, items: { type: Type.STRING } },
          scopeType: { type: Type.STRING },
          scopeTarget: { type: Type.STRING },
          riskClass: { type: Type.STRING },
          requiresExplicitApproval: { type: Type.BOOLEAN },
        },
        required: [
          'compiledSummary',
          'accessLevels',
          'scopeType',
          'scopeTarget',
          'riskClass',
          'requiresExplicitApproval',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    compiledSummary: string;
    accessLevels: string[];
    scopeType: string;
    scopeTarget: string;
    riskClass: string;
    requiresExplicitApproval: boolean;
  };

  const validLevels = (parsed.accessLevels || []).filter((l): l is AccessLevel =>
    ['read', 'create', 'update', 'delete', 'publish', 'execute', 'admin'].includes(l),
  );
  const validScope = (
    ['organization', 'team', 'project', 'application', 'software', 'folder', 'api', 'operation'].includes(
      parsed.scopeType,
    )
      ? parsed.scopeType
      : 'project'
  ) as PermissionScopeType;
  const validRisk = (['A', 'B', 'C', 'D', 'E'].includes(parsed.riskClass)
    ? parsed.riskClass
    : 'B') as RiskClass;

  return {
    compiledSummary: parsed.compiledSummary,
    accessLevels: validLevels.length > 0 ? validLevels : (['read'] as AccessLevel[]),
    scopeType: validScope,
    scopeTarget: parsed.scopeTarget || 'Espace de travail général',
    riskClass: validRisk,
    requiresExplicitApproval:
      Boolean(parsed.requiresExplicitApproval) || ['C', 'D', 'E'].includes(validRisk),
    modelUsed: model,
  };
}

async function fetchCountryDomainGroundingWithSearch(
  ai: GoogleGenAI,
  input: {
    objective: string;
    agentRole: string;
    interventionCountry?: string;
    language: SupportedLanguage;
  },
): Promise<{ brief: string; sources: { title: string; uri: string }[] }> {
  const country = findCountrySpec(input.interventionCountry);
  const countryLabel = country?.name || input.interventionCountry;
  if (!countryLabel) return { brief: '', sources: [] };

  try {
    const searchPromise = ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Recherche les règles officielles, lois en vigueur, normes fiscales/comptables/juridiques ou programmes officiels applicables pour le métier "${input.agentRole}" dans le pays "${countryLabel}" concernant cette mission : ${input.objective.slice(0, 500)}. Donne une synthèse factuelle concise avec chiffres/articles/références officiels récents (langue : ${input.language}).`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000));
    const result = await Promise.race([searchPromise, timeoutPromise]);
    if (!result) return { brief: '', sources: [] };

    const chunks = result.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = chunks
      .map((c: any) => ({
        title: String(c?.web?.title || '').trim(),
        uri: String(c?.web?.uri || '').trim(),
      }))
      .filter((s: { title: string; uri: string }) => s.uri.startsWith('https://'))
      .slice(0, 4);

    return {
      brief: (result.text || '').trim().slice(0, 2200),
      sources,
    };
  } catch {
    return { brief: '', sources: [] };
  }
}

export async function planAndRunMissionWithUAIE(input: {
  organizationId?: string;
  availableCredits?: number;
  title: string;
  objective: string;
  agentName: string;
  agentRole: string;
  agentDepartment?: string;
  agentAutonomy: AutonomyLevel;
  agentRiskCeiling: RiskClass;
  language: SupportedLanguage;
  interventionCountry?: string;
  expertSystemPrompt?: string;
  userInstructions?: string;
  specificContext?: Record<string, string>;
  customNeeds?: CustomNeedField[];
  platformAccessGrants?: AgentPlatformAccessGrant[];
  aiModelPreference?: AgentAiModelPreference;
  memoryFacts?: string[];
  memoryProcedures?: string[];
}) {
  const countrySpec = findCountrySpec(input.interventionCountry);
  const countryDisplay = countrySpec
    ? `${countrySpec.name} (${countrySpec.code}) — Devise : ${countrySpec.currency} — Repères : ${countrySpec.regulatoryHint}`
    : input.interventionCountry || 'Non précisé';

  const shouldGroundCountry = Boolean(
    input.interventionCountry &&
      (/loi|fiscal|imp[oô]t|tax|tva|syscohada|ohada|pcg|comptab|jurid|contrat|travail|salaire|paie|programme|classe|examen|bepc|bac|norme|dtu|urbanisme|sant[eé]|douane|tarif|prix/i.test(
        `${input.agentRole} ${input.agentDepartment || ''} ${input.title} ${input.objective}`,
      ) || Boolean(countrySpec)),
  );

  let grounding: { brief: string; sources: { title: string; uri: string }[] } = {
    brief: '',
    sources: [],
  };
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (shouldGroundCountry && geminiKey) {
    try {
      const searchAi = getAiClient();
      grounding = await fetchCountryDomainGroundingWithSearch(searchAi, {
        objective: input.objective,
        agentRole: input.agentRole,
        interventionCountry: input.interventionCountry,
        language: input.language,
      });
    } catch {
      grounding = { brief: '', sources: [] };
    }
  }

  const expertPrompt =
    (input.expertSystemPrompt || '').trim() ||
    buildExpertSystemPrompt({
      title: input.agentRole,
      department: input.agentDepartment,
      interventionCountry: input.interventionCountry,
      specificContext: input.specificContext,
      customNeeds: input.customNeeds,
    });

  const specificEntries = Object.entries(input.specificContext || {}).filter(
    ([, val]) => typeof val === 'string' && val.trim().length > 0,
  );
  const customNeedLines = (input.customNeeds || []).filter(
    (n) => n.label.trim() && n.value.trim(),
  );
  const enabledGrants = (input.platformAccessGrants || []).filter((g) => g.enabled);

  const promptSections = [
    `Agent : ${input.agentName} (Poste : ${input.agentRole}${input.agentDepartment ? ` · ${input.agentDepartment}` : ''}, autonomie ${input.agentAutonomy}/5, plafond risque ${input.agentRiskCeiling})`,
    `Langue de sortie : ${input.language}`,
    `Pays d’intervention prioritaire : ${countryDisplay}`,
    `Titre mission : ${input.title}`,
    `Objectif détaillé : ${input.objective}`,
    specificEntries.length > 0
      ? `Contexte & paramètres métier fournis par l’utilisateur :\n${specificEntries
          .map(([k, v]) => `- ${k} : ${v}`)
          .join('\n')}`
      : '',
    customNeedLines.length > 0
      ? `Besoins et informations complémentaires du poste :\n${customNeedLines
          .map((n) => `- ${n.label} : ${n.value}`)
          .join('\n')}`
      : '',
    input.userInstructions?.trim()
      ? `Instructions prioritaires de l’utilisateur :\n${input.userInstructions.trim()}`
      : '',
    enabledGrants.length > 0
      ? `Plateformes & accès autorisés pour ce poste :\n${enabledGrants
          .map(
            (g) =>
              `- ${g.label} [${g.scopes.join(', ')}] (${g.requireHumanApproval ? 'validation humaine requise avant action externe' : 'exécution directe autorisée'})`,
          )
          .join('\n')}`
      : '',
    input.memoryFacts && input.memoryFacts.length > 0
      ? `Faits mémorisés du poste : ${input.memoryFacts.slice(0, 8).join(' | ')}`
      : '',
    input.memoryProcedures && input.memoryProcedures.length > 0
      ? `Procédures du poste : ${input.memoryProcedures.slice(0, 6).join(' | ')}`
      : '',
    grounding.brief
      ? `Données réglementaires / locales vérifiées en temps réel pour ${countrySpec?.name || input.interventionCountry} :\n${grounding.brief}${
          grounding.sources.length > 0
            ? `\nSources web vérifiées :\n${grounding.sources.map((s) => `- ${s.title || s.uri} (${s.uri})`).join('\n')}`
            : ''
        }`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const baseSystemInstruction = [
    expertPrompt,
    "Tu agis aussi comme le Mission Autopilot Engine du moteur UAIE. Décompose la mission en 3 à 5 étapes vérifiables, attribue une classe de risque (A..E) à chaque étape, marque requiresApproval=true si action externe/publication/suppression/financier ou risque > plafond, et rédige un livrable initial concret, sourcé selon les lois/programmes/usages du pays d’intervention et immédiatement exploitable (resultSummary).",
  ].join('\n\n');

  const jsonSchemaInstruction = `${baseSystemInstruction}\n\nRéponds STRICTEMENT en JSON valide (sans texte hors JSON) au format exact :\n{"overallRiskClass":"A|B|C|D|E","resultSummary":"...","steps":[{"title":"...","actionType":"internal_analysis|document_draft|external_action|human_checkpoint","riskClass":"A|B|C|D|E","requiresApproval":false,"output":"..."}]}`;

  const parseMissionJson = (rawText: string) => {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const jsonSlice =
      firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
    return JSON.parse(jsonSlice) as {
      overallRiskClass: string;
      resultSummary: string;
      steps: {
        title: string;
        actionType: string;
        riskClass: string;
        requiresApproval: boolean;
        output: string;
      }[];
    };
  };

  const buildNormalizedReturn = (
    parsed: ReturnType<typeof parseMissionJson>,
    modelUsedLabel: string,
    creditsSpent: number,
    splitAccounting: {
      provider: DirectAiProvider | 'byom';
      modelId: string;
      modelDisplayName: string;
      tokensInput: number;
      tokensOutput: number;
      creditsCharged: number;
      grossClientAmountEur: number;
      supplierReserveEur: number;
    },
  ) => {
    const validRisk = (['A', 'B', 'C', 'D', 'E'].includes(parsed.overallRiskClass)
      ? parsed.overallRiskClass
      : 'B') as RiskClass;

    const sourcesFooter =
      grounding.sources.length > 0
        ? `\n\nRéférences locales consultées (${countrySpec?.name || input.interventionCountry}) :\n${grounding.sources
            .map((s) => `• ${s.title || s.uri} — ${s.uri}`)
            .join('\n')}`
        : '';

    return {
      overallRiskClass: validRisk,
      resultSummary: `${parsed.resultSummary || ''}${sourcesFooter}`.trim(),
      steps: (parsed.steps || []).map((s, idx) => {
        const stepRisk = (['A', 'B', 'C', 'D', 'E'].includes(s.riskClass)
          ? s.riskClass
          : 'A') as RiskClass;
        const needsApproval = Boolean(s.requiresApproval) || ['C', 'D', 'E'].includes(stepRisk);
        return {
          index: idx + 1,
          title: s.title,
          actionType: (
            ['internal_analysis', 'document_draft', 'external_action', 'human_checkpoint'].includes(
              s.actionType,
            )
              ? s.actionType
              : 'internal_analysis'
          ) as 'internal_analysis' | 'document_draft' | 'external_action' | 'human_checkpoint',
          riskClass: stepRisk,
          requiresApproval: needsApproval,
          status: needsApproval ? ('awaiting_approval' as const) : ('completed' as const),
          output: s.output,
        };
      }),
      modelUsed: modelUsedLabel,
      creditsSpent,
      splitAccounting,
    };
  };

  // Route 1: User's own BYOM key & model (0 platform API credit deduction)
  if (
    input.aiModelPreference?.mode === 'user_byom' &&
    input.aiModelPreference.byomConfigId &&
    input.organizationId
  ) {
    const configs = await listByomConfigs(input.organizationId);
    const byomCfg = configs.find((c) => c.id === input.aiModelPreference?.byomConfigId);
    if (byomCfg) {
      const userKey = await readVaultSecret({
        organizationId: input.organizationId,
        kind: 'byom_api_key',
        targetId: byomCfg.id,
      });
      if (userKey || byomCfg.provider === 'ollama_compatible') {
        const completion = await callDirectProviderCompletionWithUsage({
          provider: byomCfg.provider,
          modelName: byomCfg.modelName,
          apiKey: userKey || '',
          prompt: promptSections,
          systemInstruction: jsonSchemaInstruction,
          endpointUrl: byomCfg.endpointUrl,
          maxTokens: 2800,
          jsonMode: true,
        });
        const parsed = parseMissionJson(completion.text);
        return buildNormalizedReturn(parsed, `${byomCfg.label} (${byomCfg.modelName}) · BYOM`, 0, {
          provider: 'byom',
          modelId: byomCfg.modelName,
          modelDisplayName: byomCfg.label,
          tokensInput: completion.tokensInput,
          tokensOutput: completion.tokensOutput,
          creditsCharged: 0,
          grossClientAmountEur: 0,
          supplierReserveEur: 0,
        });
      }
    }
  }

  // Route 2: Admin-configured 1st-party catalog model (or platform default catalog model)
  const catalog = await listPublicActiveAiModels();
  const requestedAdminModel =
    input.aiModelPreference?.mode === 'admin_catalog' && input.aiModelPreference.catalogModelId
      ? catalog.find((m) => m.id === input.aiModelPreference?.catalogModelId)
      : undefined;
  const defaultCatalogModel = catalog.find((m) => m.isDefaultPlatform) || catalog[0];
  const candidateModel = requestedAdminModel || defaultCatalogModel;

  if (candidateModel) {
    const secret = await readAdminProviderSecret(candidateModel.provider);
    if (secret.apiKey) {
      const economics = computeModelMissionEconomics(candidateModel, 40);
      if (
        typeof input.availableCredits === 'number' &&
        input.availableCredits < economics.creditsPerMission
      ) {
        throw new Error(
          `Crédits insuffisants (${input.availableCredits} cr. disponibles, ${economics.creditsPerMission} cr. requis pour ${candidateModel.displayName}). Rechargez votre portefeuille ou utilisez votre propre clé IA.`,
        );
      }

      const completion = await callDirectProviderCompletionWithUsage({
        provider: candidateModel.provider,
        modelName: candidateModel.modelId,
        apiKey: secret.apiKey,
        prompt: promptSections,
        systemInstruction: jsonSchemaInstruction,
        maxTokens: 2800,
        jsonMode: true,
      });

      const parsed = parseMissionJson(completion.text);
      const actualWholesaleEur =
        (completion.tokensInput / 1_000_000) * candidateModel.wholesaleInputPer1MTokensEur +
        (completion.tokensOutput / 1_000_000) * candidateModel.wholesaleOutputPer1MTokensEur;
      const supplierReserveEur = Number(
        Math.max(0.0001, actualWholesaleEur || economics.wholesaleCostPerMissionEur).toFixed(5),
      );
      const grossClientAmountEur = Number(
        Math.max(supplierReserveEur, economics.clientPricePerMissionEur).toFixed(4),
      );

      return buildNormalizedReturn(
        parsed,
        `${candidateModel.displayName} (${candidateModel.modelId})`,
        economics.creditsPerMission,
        {
          provider: candidateModel.provider,
          modelId: candidateModel.modelId,
          modelDisplayName: candidateModel.displayName,
          tokensInput: completion.tokensInput,
          tokensOutput: completion.tokensOutput,
          creditsCharged: economics.creditsPerMission,
          grossClientAmountEur,
          supplierReserveEur,
        },
      );
    }
  }

  // Route 3: Built-in Gemini fallback (structured schema guaranteed)
  const ai = getAiClient();
  const model = selectGeminiModel('balanced');

  const response = await ai.models.generateContent({
    model,
    contents: promptSections,
    config: {
      systemInstruction: baseSystemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallRiskClass: { type: Type.STRING },
          resultSummary: { type: Type.STRING },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                actionType: { type: Type.STRING },
                riskClass: { type: Type.STRING },
                requiresApproval: { type: Type.BOOLEAN },
                output: { type: Type.STRING },
              },
              required: ['title', 'actionType', 'riskClass', 'requiresApproval', 'output'],
            },
          },
        },
        required: ['overallRiskClass', 'resultSummary', 'steps'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    overallRiskClass: string;
    resultSummary: string;
    steps: {
      title: string;
      actionType: string;
      riskClass: string;
      requiresApproval: boolean;
      output: string;
    }[];
  };

  const usage = (response as any)?.usageMetadata;
  const tokensInput = Number(usage?.promptTokenCount) || Math.ceil(promptSections.length / 4);
  const tokensOutput =
    Number(usage?.candidatesTokenCount) || Math.ceil((response.text || '').length / 4);
  const supplierReserveEur = Number(
    ((tokensInput / 1_000_000) * 0.45 + (tokensOutput / 1_000_000) * 1.65).toFixed(5),
  );
  const fallbackCredits = 1.25;
  const grossClientAmountEur = Number((fallbackCredits * 0.04).toFixed(4));

  return buildNormalizedReturn(parsed, model, fallbackCredits, {
    provider: 'google',
    modelId: model,
    modelDisplayName: `Gemini (${model})`,
    tokensInput,
    tokensOutput,
    creditsCharged: fallbackCredits,
    grossClientAmountEur,
    supplierReserveEur,
  });
}
