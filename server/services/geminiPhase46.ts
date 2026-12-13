import { GoogleGenAI, Type } from '@google/genai';
import type {
  CreativeModality,
  IntegrationLayer,
  RiskClass,
  SupportedLanguage,
} from '../../src/shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur créatif et opérationnel est momentanément indisponible.');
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

export async function generateCreativeArtifactWithUAIE(input: {
  modality: CreativeModality;
  title: string;
  brief: string;
  brandTone?: string;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();

  const modalityInstructions: Record<CreativeModality, { format: 'svg' | 'html' | 'md'; rule: string }> = {
    image_svg: {
      format: 'svg',
      rule: 'Génère un SVG vectoriel autonome complet (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450">...</svg>) propre, contrasté et exploitable sans balise <script>.',
    },
    graphic_design: {
      format: 'svg',
      rule: 'Génère une composition graphique vectorielle SVG complète (800x450) avec typographie, grille et hiérarchie visuelle propre, sans <script>, et décris les calques sources dans sourceSpec.',
    },
    video_storyboard: {
      format: 'md',
      rule: 'Produis un découpage technique vidéo (scènes, plans, timings, voix-off, sous-titres SRT, paramètres d’export 16:9 et 9:16 pour Premiere Pro / DaVinci Resolve / CapCut).',
    },
    audio_script: {
      format: 'md',
      rule: 'Produis un script audio/podcast complet avec indications de diction, pauses, effets sonores, chapitrage et specs de mastering LUFS.',
    },
    presentation: {
      format: 'html',
      rule: 'Produis un support de présentation HTML sémantique propre (sections par diapositive, titres, points clés, notes orateur) sans <script>.',
    },
    document: {
      format: 'md',
      rule: 'Produis un document professionnel structuré complet prêt à exporter en Word/PDF avec sommaire et annexes.',
    },
    advertising: {
      format: 'html',
      rule: 'Produis un kit publicitaire multi-formats HTML propre (accroches, variantes A/B, CTA, formats social media) sans <script>.',
    },
    seo_audit: {
      format: 'md',
      rule: 'Produis un plan SEO sémantique vérifiable : balises Title/Meta, structure H1-H3, maillage interne et JSON-LD Schema.org. Ne fabrique JAMAIS de faux volumes de recherche ou classements chiffrés.',
    },
    dev_code: {
      format: 'md',
      rule: 'Produis une architecture technique propre avec extraits de code vérifiables, schémas de validation et cas de test unitaires.',
    },
  };

  const spec = modalityInstructions[input.modality] || modalityInstructions.document;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Modalité : ${input.modality}\nTitre : ${input.title}\nTon / Marque : ${input.brandTone || 'Professionnel'}\nLangue : ${input.language}\nBrief :\n${input.brief}`,
    config: {
      systemInstruction: `Tu es le Universal Creative, SEO & Dev Engine du moteur UAIE. ${spec.rule} Renseigne sourceSpec (recette source, calques, dépendances ou plan d'assemblage) et exportContent (le livrable final complet).`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sourceSpec: { type: Type.STRING },
          exportContent: { type: Type.STRING },
          verificationPassed: { type: Type.BOOLEAN },
        },
        required: ['sourceSpec', 'exportContent', 'verificationPassed'],
      },
    },
  });

  const parsed = safeParseJson(response.text, {
    sourceSpec: 'Spécification générée',
    exportContent: '',
    verificationPassed: false,
  });

  // Strip any accidental <script> tags if SVG/HTML
  const sanitizedContent = (parsed.exportContent || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/on\w+\s*=/gi, 'data-blocked-handler=');

  const hasContent = sanitizedContent.trim().length > 20;
  const isValidSvg =
    spec.format !== 'svg' || (sanitizedContent.includes('<svg') && sanitizedContent.includes('</svg>'));

  return {
    sourceSpec: parsed.sourceSpec || '',
    exportFormat: spec.format,
    exportContent: sanitizedContent,
    verificationStatus: (hasContent && isValidSvg && parsed.verificationPassed ? 'verified' : 'needs_review') as
      | 'verified'
      | 'needs_review',
    modelUsed: MODEL,
  };
}

export async function planSoftwareControlWithUAIE(input: {
  softwareName: string;
  platform: string;
  objective: string;
  language: SupportedLanguage;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Logiciel : ${input.softwareName}\nSystème : ${input.platform}\nLangue : ${input.language}\nObjectif : ${input.objective}`,
    config: {
      systemInstruction:
        "Tu es l'orchestrateur Universal Software Control. Choisis en priorité une intégration native ou extension documentée ('native_api' ou 'extension'), et n'utilise 'gui_automation' ou 'controlled_script' que si nécessaire. Classe le risque entre A et E (C/D/E exigent validation humaine). Décris actionSummary, proposedCommand (court et non destructif) et verificationNotes.",
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          integrationLayer: { type: Type.STRING },
          actionSummary: { type: Type.STRING },
          proposedCommand: { type: Type.STRING },
          riskClass: { type: Type.STRING },
          verificationNotes: { type: Type.STRING },
        },
        required: ['integrationLayer', 'actionSummary', 'proposedCommand', 'riskClass', 'verificationNotes'],
      },
    },
  });

  const parsed = safeParseJson(response.text, {
    integrationLayer: 'native_api',
    actionSummary: input.objective,
    proposedCommand: '',
    riskClass: 'B',
    verificationNotes: 'Vérification manuelle recommandée.',
  });

  const validLayer: IntegrationLayer = ['native_api', 'extension', 'gui_automation', 'controlled_script'].includes(
    parsed.integrationLayer,
  )
    ? (parsed.integrationLayer as IntegrationLayer)
    : 'native_api';

  const validRisk: RiskClass = ['A', 'B', 'C', 'D', 'E'].includes(parsed.riskClass)
    ? (parsed.riskClass as RiskClass)
    : 'B';

  return {
    integrationLayer: validLayer,
    actionSummary: parsed.actionSummary || input.objective,
    proposedCommand: parsed.proposedCommand || '',
    riskClass: validRisk,
    verificationNotes: parsed.verificationNotes || '',
    modelUsed: MODEL,
  };
}
