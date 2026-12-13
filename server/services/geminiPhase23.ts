import { GoogleGenAI, Type } from '@google/genai';
import type {
  AutonomyLevel,
  CompanyBlueprintProposal,
  RiskClass,
  SupportedLanguage,
} from '../../src/shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur de structuration et d’enseignement est momentanément indisponible.');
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

export async function generateCompanyBlueprintWithUAIE(input: {
  description: string;
  country: string;
  language: SupportedLanguage;
}): Promise<{ blueprint: CompanyBlueprintProposal; modelUsed: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Pays : ${input.country}\nLangue : ${input.language}\nDescription de l'entreprise à bâtir : "${input.description}"`,
    config: {
      systemInstruction:
        "Tu es le AI Company Builder du moteur UAIE. Propose un organigramme complet et réaliste : départements, postes hiérarchiques (hierarchyTier 1 = Direction, 2 = Responsable, 3 = Opérationnel), rattachements (reportsToTitle), logiciels utiles, responsabilités, niveau d'autonomie (1..5), plafond de risque (A..E), et marque requiresHumanEscalation=true pour tout poste de direction ou décision financière/externe sensible (un directeur IA ne valide jamais seul les décisions financières/administratives).",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          companyName: { type: Type.STRING },
          summary: { type: Type.STRING },
          departments: { type: Type.ARRAY, items: { type: Type.STRING } },
          positions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                department: { type: Type.STRING },
                headcount: { type: Type.INTEGER },
                hierarchyTier: { type: Type.INTEGER },
                reportsToTitle: { type: Type.STRING },
                requiresHumanEscalation: { type: Type.BOOLEAN },
                requiredSoftware: { type: Type.ARRAY, items: { type: Type.STRING } },
                responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendedAutonomy: { type: Type.INTEGER },
                recommendedRiskCeiling: { type: Type.STRING },
              },
              required: [
                'title',
                'department',
                'headcount',
                'hierarchyTier',
                'requiresHumanEscalation',
                'requiredSoftware',
                'responsibilities',
                'recommendedAutonomy',
                'recommendedRiskCeiling',
              ],
            },
          },
          collaborationRules: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['companyName', 'summary', 'departments', 'positions', 'collaborationRules'],
      },
    },
  });

  const raw = safeParseJson<CompanyBlueprintProposal>(response.text, {
    companyName: 'Nouvelle Entreprise',
    summary: 'Proposition générée par votre espace intelligent',
    departments: [],
    positions: [],
    collaborationRules: [],
  });
  raw.positions = (raw.positions || []).map((p) => ({
    ...p,
    headcount: Math.min(5, Math.max(1, Number(p.headcount) || 1)),
    hierarchyTier: Math.min(5, Math.max(1, Number(p.hierarchyTier) || 2)),
    recommendedAutonomy: Math.min(5, Math.max(1, Number(p.recommendedAutonomy) || 2)) as AutonomyLevel,
    recommendedRiskCeiling: (['A', 'B', 'C', 'D', 'E'].includes(p.recommendedRiskCeiling)
      ? p.recommendedRiskCeiling
      : 'B') as RiskClass,
  }));

  return { blueprint: raw, modelUsed: MODEL };
}

export async function orchestrateDirectorReportWithUAIE(input: {
  directorName: string;
  campaignObjective: string;
  teamSummaries: { agentName: string; roleTitle: string; deliverableTitle: string; output: string }[];
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const teamText = input.teamSummaries
    .map((t) => `- ${t.agentName} (${t.roleTitle}) -> ${t.deliverableTitle}: ${t.output}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Directeur : ${input.directorName}\nLangue : ${input.language}\nObjectif global : ${input.campaignObjective}\n\nTravaux remis par l'équipe :\n${teamText}`,
    config: {
      systemInstruction:
        "Tu es le Directeur IA chargé de vérifier la cohérence des livrables de ton équipe et de présenter un rapport structuré au propriétaire humain. Signale les points validés, les éventuels ajustements et rappelle que la publication externe finale reste soumise à l'approbation du propriétaire.",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveReport: { type: Type.STRING },
          verifiedPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          pendingOwnerApprovals: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['executiveReport', 'verifiedPoints', 'pendingOwnerApprovals'],
      },
    },
  });

  return safeParseJson(response.text, {
    executiveReport: 'Rapport indisponible pour cette exécution.',
    verifiedPoints: [] as string[],
    pendingOwnerApprovals: [] as string[],
  });
}

export async function runSocraticTutorTurnWithUAIE(input: {
  studentName: string;
  country: string;
  curriculum: string;
  gradeLevel: string;
  isMinor: boolean;
  subject: string;
  topic: string;
  mode: 'socratic' | 'quiz' | 'research_outline';
  history: { role: string; content: string }[];
  studentPrompt: string;
  filePart?: { mimeType: string; base64Data: string };
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const historyText = input.history
    .slice(-8)
    .map((m) => `${m.role === 'student' ? 'Élève' : 'Répétiteur'}: ${m.content}`)
    .join('\n');

  const modeRules =
    input.mode === 'socratic'
      ? 'Méthode SOCRATIQUE stricte : ne donne JAMAIS la réponse finale brute directement. Pose une question guidée, donne un indice progressif, explique le principe et demande à l’élève d’essayer l’étape suivante.'
      : input.mode === 'research_outline'
        ? "Prépare un plan d'exposé structuré et sourcé. Ne fabrique AUCUNE référence bibliographique ou URL inventée : indique clairement les notions vérifiées et les pistes de sources officielles à consulter."
        : 'Génère une explication claire suivie d’une courte question de vérification.';

  const parts: any[] = [];
  if (input.filePart) {
    parts.push({
      inlineData: {
        mimeType: input.filePart.mimeType,
        data: input.filePart.base64Data,
      },
    });
  }
  parts.push({
    text: `Élève : ${input.studentName} (${input.country}, ${input.curriculum}, niveau ${input.gradeLevel})\nMatière : ${input.subject} · Thème : ${input.topic}\nLangue : ${input.language}\nHistorique récent :\n${historyText || '(début de séance)'}\n\nMessage élève : "${input.studentPrompt}"`,
  });

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: { parts },
    config: {
      systemInstruction: `Tu es le Répétiteur Scolaire Adaptatif. ${modeRules} ${
        input.isMinor
          ? 'Protection des mineurs stricte : ton bienveillant, adapté à l’âge, aucun contenu inapproprié, aucun diagnostic médical ou psychologique.'
          : ''
      }`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          masteryObservation: { type: Type.STRING },
          suggestedNextReviewDays: { type: Type.INTEGER },
        },
        required: ['reply', 'masteryObservation', 'suggestedNextReviewDays'],
      },
    },
  });

  return safeParseJson(response.text, {
    reply: 'Pouvez-vous reformuler votre démarche ou l’étape où vous bloquez ?',
    masteryObservation: 'Réponse en attente de clarification.',
    suggestedNextReviewDays: 2,
  });
}

export async function generateAdaptiveQuizWithUAIE(input: {
  country: string;
  gradeLevel: string;
  subject: string;
  topic: string;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Pays : ${input.country} · Niveau : ${input.gradeLevel} · Matière : ${input.subject} · Chapitre : ${input.topic} · Langue : ${input.language}`,
    config: {
      systemInstruction:
        'Crée un quiz pédagogique adaptatif de 4 questions à choix multiples exactement adaptées au niveau scolaire indiqué, avec une explication claire pour chaque bonne réponse.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            choices: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['question', 'choices', 'correctIndex', 'explanation'],
        },
      },
    },
  });

  return safeParseJson(
    response.text,
    [] as {
      question: string;
      choices: string[];
      correctIndex: number;
      explanation: string;
    }[],
  );
}

export async function generateLessonAndExamWithUAIE(input: {
  country: string;
  gradeLevel: string;
  subject: string;
  topic: string;
  maxScore: number;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Pays : ${input.country} · Niveau : ${input.gradeLevel} · Matière : ${input.subject} · Thème : ${input.topic} · Barème total : /${input.maxScore} · Langue : ${input.language}`,
    config: {
      systemInstruction:
        'Tu es l’Assistant Enseignant. Génère une fiche de séance structurée (objectifs, déroulé minuté, exercices) et un barème d’évaluation exact dont la somme des points correspond au barème total demandé.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          lessonPlan: { type: Type.STRING },
          rubric: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                criterion: { type: Type.STRING },
                maxPoints: { type: Type.NUMBER },
              },
              required: ['criterion', 'maxPoints'],
            },
          },
        },
        required: ['lessonPlan', 'rubric'],
      },
    },
  });

  return safeParseJson(response.text, {
    lessonPlan: '',
    rubric: [] as { criterion: string; maxPoints: number }[],
  });
}

export async function evaluateStudentCopyWithUAIE(input: {
  studentName: string;
  subject: string;
  maxScore: number;
  rubric: { criterion: string; maxPoints: number }[];
  copyText?: string;
  filePart?: { mimeType: string; base64Data: string };
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const rubricText =
    input.rubric.length > 0
      ? input.rubric.map((r) => `- ${r.criterion} (${r.maxPoints} pts)`).join('\n')
      : `Évaluation globale sur ${input.maxScore} points`;

  const promptText = `Élève : ${input.studentName}\nMatière : ${input.subject}\nBarème maximal : ${input.maxScore}\nCritères :\n${rubricText}\nLangue : ${input.language}\n${
    input.copyText ? `\nTexte de la copie :\n${input.copyText}` : '\nAnalyse la copie ci-jointe (image/PDF).'
  }`;

  const parts: any[] = [];
  if (input.filePart) {
    parts.push({
      inlineData: {
        mimeType: input.filePart.mimeType,
        data: input.filePart.base64Data,
      },
    });
  }
  parts.push({ text: promptText });

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: { parts },
    config: {
      systemInstruction:
        "Tu es l’Assistant de correction de l’enseignant. Extrais le texte lu si image/PDF, propose une note provisoire (aiSuggestedScore <= maxScore), signale EXPLICITEMENT toute zone illisible, ambiguë ou incertaine dans uncertaintyFlags (jamais d'invention), rédige un retour factuel et un plan de remédiation purement pédagogique (AUCUN diagnostic médical ou psychologique). L'enseignant reste décisionnaire final.",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          extractedText: { type: Type.STRING },
          aiSuggestedScore: { type: Type.NUMBER },
          uncertaintyFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
          factualFeedback: { type: Type.STRING },
          remediationPlan: { type: Type.STRING },
        },
        required: [
          'extractedText',
          'aiSuggestedScore',
          'uncertaintyFlags',
          'factualFeedback',
          'remediationPlan',
        ],
      },
    },
  });

  const raw = safeParseJson(response.text, {
    extractedText: '',
    aiSuggestedScore: 0,
    uncertaintyFlags: ['Extraction JSON partielle : vérification humaine requise.'],
    factualFeedback: '',
    remediationPlan: '',
  });

  return {
    ...raw,
    aiSuggestedScore: Math.min(input.maxScore, Math.max(0, Number(raw.aiSuggestedScore) || 0)),
  };
}
