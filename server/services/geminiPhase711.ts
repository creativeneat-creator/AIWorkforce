import { GoogleGenAI, Type } from '@google/genai';
import type { AgentPerformanceSummary, SupportedLanguage } from '../../src/shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur d’analyse stratégique est momentanément indisponible.');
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

const MODEL = 'gemini-4-hydrogen';

function safeParseJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText || '').trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export async function reviewPerformanceWithUAIE(input: {
  summaries: AgentPerformanceSummary[];
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const table = input.summaries
    .map(
      (s) =>
        `- ${s.agentName} (${s.roleTitle}, statut=${s.status}): total=${s.totalMissions}, terminées=${s.completedMissions}, attente=${s.awaitingApprovalMissions}, échecs=${s.failedOrCancelledMissions}, bloquées_logiciel=${s.softwareActionsBlocked}, crédits=${s.creditsSpent.toFixed(2)}`,
    )
    .join('\n');

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Langue : ${input.language}\nMétriques réelles observées :\n${table || 'Aucun agent actif.'}`,
    config: {
      systemInstruction:
        "Tu es l'analyste Agent Performance Management. Règle absolue : NE FABRIQUE AUCUNE MÉTRIQUE ni pourcentage absent des données fournies. Si un agent a 0 mission, signale 'Données insuffisantes'. Propose uniquement des recommandations de réaffectation, formation ou allégement de charge basées sur les chiffres exacts ci-dessus.",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: { type: Type.STRING },
          recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['executiveSummary', 'recommendations'],
      },
    },
  });

  return safeParseJson(response.text, {
    executiveSummary: 'Analyse indisponible.',
    recommendations: [] as string[],
  });
}

export async function simulateDigitalTwinWithUAIE(input: {
  scenarioName: string;
  activeAgentsCount: number;
  weeklyCapacityHours: number;
  currentPendingMissions: number;
  walletCredits: number;
  targetMissionVolume: number;
  simulatedHeadcountDelta: number;
  projectedMonthlyCredits: number;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Scénario : ${input.scenarioName}
Langue : ${input.language}
État réel actuel :
- Agents actifs : ${input.activeAgentsCount}
- Capacité hebdomadaire actuelle (horaires configurés) : ${input.weeklyCapacityHours.toFixed(1)} h/semaine
- Missions en attente d'approbation : ${input.currentPendingMissions}
- Crédits disponibles : ${input.walletCredits.toFixed(2)}

Simulation souhaitée :
- Volume cible mensuel de missions : ${input.targetMissionVolume}
- Variation d'effectif testée : ${input.simulatedHeadcountDelta >= 0 ? '+' : ''}${input.simulatedHeadcountDelta} agents
- Coût estimé en crédits (1.25/mission) : ${input.projectedMonthlyCredits.toFixed(2)} crédits`,
    config: {
      systemInstruction:
        "Tu es le moteur Jumeau Numérique d'Entreprise (Digital Twin). Analyse la capacité opérationnelle et financière en utilisant uniquement les chiffres réels ci-dessus. Identifie les goulots d'étranglement concrets (validations humaines, solde crédits, charge) et donne un avis de pilotage clair.",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          advisorSummary: { type: Type.STRING },
          bottlenecks: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['advisorSummary', 'bottlenecks'],
      },
    },
  });

  return safeParseJson(response.text, {
    advisorSummary: 'Simulation enregistrée.',
    bottlenecks: [] as string[],
  });
}
