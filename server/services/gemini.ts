import { GoogleGenAI, Type } from '@google/genai';
import type {
  AccessLevel,
  AutonomyLevel,
  ModelTier,
  PermissionScopeType,
  RiskClass,
  SupportedLanguage,
} from '../../src/shared/types.ts';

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

export async function planAndRunMissionWithUAIE(input: {
  title: string;
  objective: string;
  agentName: string;
  agentRole: string;
  agentAutonomy: AutonomyLevel;
  agentRiskCeiling: RiskClass;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const model = selectGeminiModel('balanced');

  const response = await ai.models.generateContent({
    model,
    contents: `Agent : ${input.agentName} (${input.agentRole}, autonomie ${input.agentAutonomy}/5, plafond risque ${input.agentRiskCeiling})\nLangue : ${input.language}\nTitre mission : ${input.title}\nObjectif : ${input.objective}`,
    config: {
      systemInstruction:
        "Tu es le Mission Autopilot Engine du moteur UAIE. Décompose la mission en 3 à 5 étapes vérifiables, attribue une classe de risque (A..E) à chaque étape, marque requiresApproval=true si action externe/publication/suppression/financier ou risque > plafond, et rédige un livrable initial concret et exploitable (resultSummary) pour les étapes internes sûres.",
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

  const validRisk = (['A', 'B', 'C', 'D', 'E'].includes(parsed.overallRiskClass)
    ? parsed.overallRiskClass
    : 'B') as RiskClass;

  return {
    overallRiskClass: validRisk,
    resultSummary: parsed.resultSummary,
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
    modelUsed: model,
  };
}
