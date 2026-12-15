import { Type } from '@google/genai';
import type { AgentPerformanceSummary, SupportedLanguage } from '../../src/shared/types.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from './unifiedAiBrain.ts';

export async function reviewPerformanceWithUAIE(input: {
  organizationId?: string;
  summaries: AgentPerformanceSummary[];
  language: SupportedLanguage;
}) {
  const table = input.summaries
    .map(
      (s) =>
        `- ${s.agentName} (${s.roleTitle}, statut=${s.status}): total=${s.totalMissions}, terminées=${s.completedMissions}, attente=${s.awaitingApprovalMissions}, échecs=${s.failedOrCancelledMissions}, bloquées_logiciel=${s.softwareActionsBlocked}, crédits=${s.creditsSpent.toFixed(2)}`,
    )
    .join('\n');

  const res = await generateUnifiedAiTextOrJson({
    organizationId: input.organizationId,
    includeOrgMemory: true,
    prompt: `Langue : ${input.language}\nMétriques réelles observées :\n${table || 'Aucun agent actif.'}`,
    systemInstruction:
      "Tu es l'analyste Agent Performance Management. Règle absolue : NE FABRIQUE AUCUNE MÉTRIQUE ni pourcentage absent des données fournies. Si un agent a 0 mission, signale 'Données insuffisantes'. Propose uniquement des recommandations de réaffectation, formation ou allégement de charge basées sur les chiffres exacts ci-dessus. Réponds uniquement en JSON valide.",
    jsonMode: true,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        executiveSummary: { type: Type.STRING },
        recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['executiveSummary', 'recommendations'],
    },
  });

  return parseJsonSafely(res.text, {
    executiveSummary: 'Analyse indisponible.',
    recommendations: [] as string[],
  });
}

export async function simulateDigitalTwinWithUAIE(input: {
  organizationId?: string;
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
  const res = await generateUnifiedAiTextOrJson({
    organizationId: input.organizationId,
    includeOrgMemory: true,
    prompt: `Scénario : ${input.scenarioName}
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
    systemInstruction:
      "Tu es le moteur Jumeau Numérique d'Entreprise (Digital Twin). Analyse la capacité opérationnelle et financière en utilisant uniquement les chiffres réels ci-dessus. Génère aussi un débat simulé entre 3 Directeurs IA : Directeur Financier (rentabilité & crédits), Directeur Marketing & Croissance (volume & cadence commerciale) et Directeur Technique & Opérations (charge horaire & goulots). Réponds uniquement en JSON valide.",
    jsonMode: true,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        advisorSummary: { type: Type.STRING },
        bottlenecks: { type: Type.ARRAY, items: { type: Type.STRING } },
        directorDebate: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              role: { type: Type.STRING },
              directorName: { type: Type.STRING },
              stance: { type: Type.STRING },
              keyMetric: { type: Type.STRING },
            },
            required: ['role', 'directorName', 'stance', 'keyMetric'],
          },
        },
      },
      required: ['advisorSummary', 'bottlenecks', 'directorDebate'],
    },
  });

  const creditDelta = input.walletCredits - input.projectedMonthlyCredits;
  const fallbackDebate = [
    {
      role: 'Directeur Financier (CFO IA)',
      directorName: 'Claire Moreau · Finance',
      stance:
        creditDelta >= 0
          ? `Le budget crédits couvre l’objectif de ${input.targetMissionVolume} missions avec une réserve de ${creditDelta.toFixed(1)} crédits.`
          : `Alerte trésorerie crédits : déficit estimé de ${Math.abs(creditDelta).toFixed(1)} crédits sur le mois. Recommandation : activer une clé BYOM ou recharger avant déploiement.`,
      keyMetric: `${input.projectedMonthlyCredits.toFixed(1)} cr. estimés / ${input.walletCredits.toFixed(1)} cr. dispo`,
    },
    {
      role: 'Directeur Marketing & Croissance (CMO IA)',
      directorName: 'Mehdi Benali · Croissance',
      stance:
        input.targetMissionVolume >= 50
          ? `Cadence ambitieuse (${input.targetMissionVolume} missions/mois) favorable à l’acquisition continue si les validations humaines suivent.`
          : `Volume maîtrisé (${input.targetMissionVolume} missions/mois) : idéal pour concentrer les campagnes sur les canaux à meilleur ROI.`,
      keyMetric: `${input.targetMissionVolume} missions/mois`,
    },
    {
      role: 'Directeur Technique & Opérations (CTO IA)',
      directorName: 'Nadia Okafor · Opérations',
      stance:
        input.weeklyCapacityHours > 0
          ? `Capacité projetée de ${input.weeklyCapacityHours.toFixed(0)} h/semaine avec ${input.activeAgentsCount} collaborateurs IA (${input.currentPendingMissions} validation(s) en attente).`
          : `Capacité horaire nulle : recrutez ou activez au moins un collaborateur IA avant d’exécuter ce scénario.`,
      keyMetric: `${input.weeklyCapacityHours.toFixed(0)} h/sem · ${input.activeAgentsCount} agents`,
    },
  ];

  const parsed = parseJsonSafely<{
    advisorSummary: string;
    bottlenecks: string[];
    directorDebate?: { role: string; directorName: string; stance: string; keyMetric: string }[];
  }>(res.text, {
    advisorSummary: 'Simulation enregistrée.',
    bottlenecks: [],
    directorDebate: fallbackDebate,
  });

  return {
    advisorSummary: parsed.advisorSummary || 'Simulation enregistrée.',
    bottlenecks: Array.isArray(parsed.bottlenecks) ? parsed.bottlenecks : [],
    directorDebate:
      Array.isArray(parsed.directorDebate) && parsed.directorDebate.length >= 2
        ? parsed.directorDebate
        : fallbackDebate,
  };
}
