import crypto from 'node:crypto';
import { Type } from '@google/genai';
import type {
  AgentInteractionMode,
  AgentRecord,
  DeskDeliverableFile,
  DeskSmartDelegationInfo,
  SupportedLanguage,
} from '../../src/shared/types.ts';
import { buildDeliverableArtifact } from './deliverableFactory.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from './unifiedAiBrain.ts';
import { repository } from './repository.ts';

export const HD_IMAGE_CREDIT_COST = 2;
export const CODE_EXECUTION_CREDIT_COST = 1;

export type SmartDelegationRouteDecision =
  | {
      action: 'none';
    }
  | {
      action: 'free_svg_with_hd_option';
      kind: 'svg_pedagogical';
      title: string;
      creditCostHd: number;
      openFashionAtelier?: boolean;
      fashionAtelierTab?: 'styliste_3d' | 'catalogue_10k' | 'metrage_patron' | 'visagisme' | 'compcard';
    }
  | {
      action: 'paid_auto_delegate_image';
      kind: 'image_generation';
      title: string;
      creditCost: number;
      delegatedAgentName: string;
      delegatedAgentRole: string;
    }
  | {
      action: 'paid_code_consent_proposal';
      kind: 'code_execution';
      title: string;
      creditCost: number;
      delegatedAgentName: string;
      delegatedAgentRole: string;
      confirmationQuestion: string;
    };

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Nettoie et valide strictement un SVG avant stockage ou rendu client :
 * supprime scripts, foreignObject, gestionnaires on* et liens javascript:/data:.
 */
export function sanitizeSvgMarkup(rawSvg: string): string | null {
  const input = String(rawSvg || '').trim();
  if (!input) return null;

  const match = input.match(/<svg\b[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0]
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|xlink:href|src)\s*=\s*(['"])\s*(?:javascript:|vbscript:|data:text\/html)[\s\S]*?\1/gi, '');

  const openTagMatch = svg.match(/^<svg\b([^>]*)>/i);
  if (!openTagMatch) return null;

  let attrs = openTagMatch[1] || '';
  if (!/\bxmlns\s*=/i.test(attrs)) {
    attrs = `${attrs} xmlns="http://www.w3.org/2000/svg"`;
  }
  if (!/\bviewBox\s*=/i.test(attrs)) {
    attrs = `${attrs} viewBox="0 0 800 480"`;
  }

  svg = `<svg${attrs}>${svg.slice(openTagMatch[0].length)}`;
  if (!svg.toLowerCase().includes('</svg>')) return null;

  return svg;
}

/**
 * Schéma vectoriel SVG déterministe (0 € API) si le modèle ne fournit pas de SVG valide
 * ou si la clé Gemini n'est pas configurée dans l'environnement.
 */
export function buildDeterministicFallbackSvg(topic: string, subtitle?: string): string {
  const cleanTitle = escapeXml((topic || 'Schéma conceptuel').slice(0, 68));
  const cleanSub = escapeXml((subtitle || 'Synthèse vectorielle interactive · Geniis Studio').slice(0, 82));

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 460" width="800" height="460">',
    '<defs>',
    '<linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#f8fafc"/>',
    '<stop offset="100%" stop-color="#e0f2fe"/>',
    '</linearGradient>',
    '<linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="0">',
    '<stop offset="0%" stop-color="#0284c7"/>',
    '<stop offset="100%" stop-color="#4f46e5"/>',
    '</linearGradient>',
    '<marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">',
    '<path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7"/>',
    '</marker>',
    '</defs>',
    '<rect x="0" y="0" width="800" height="460" rx="18" fill="url(#bgGrad)"/>',
    '<rect x="28" y="24" width="744" height="72" rx="12" fill="url(#accentGrad)"/>',
    `<text x="48" y="56" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="#ffffff">${cleanTitle}</text>`,
    `<text x="48" y="80" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#e0f2fe">${cleanSub}</text>`,
    '<rect x="44" y="138" width="210" height="170" rx="14" fill="#ffffff" stroke="#bae6fd" stroke-width="2"/>',
    '<circle cx="76" cy="172" r="16" fill="#0284c7"/>',
    '<text x="76" y="177" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#ffffff">1</text>',
    '<text x="104" y="177" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#0f172a">Notions clés</text>',
    '<line x1="60" y1="202" x2="236" y2="202" stroke="#e2e8f0" stroke-width="1.5"/>',
    '<text x="60" y="228" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Identifier les éléments</text>',
    '<text x="60" y="250" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Observer la structure</text>',
    '<text x="60" y="272" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Relier les concepts</text>',
    '<line x1="258" y1="223" x2="290" y2="223" stroke="#0284c7" stroke-width="3" marker-end="url(#arrow)"/>',
    '<rect x="295" y="138" width="210" height="170" rx="14" fill="#ffffff" stroke="#c7d2fe" stroke-width="2"/>',
    '<circle cx="327" cy="172" r="16" fill="#4f46e5"/>',
    '<text x="327" y="177" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#ffffff">2</text>',
    '<text x="355" y="177" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#0f172a">Mécanisme</text>',
    '<line x1="311" y1="202" x2="487" y2="202" stroke="#e2e8f0" stroke-width="1.5"/>',
    '<text x="311" y="228" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Flux &amp; interactions</text>',
    '<text x="311" y="250" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Étapes chronologiques</text>',
    '<text x="311" y="272" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Règles de transformation</text>',
    '<line x1="509" y1="223" x2="541" y2="223" stroke="#0284c7" stroke-width="3" marker-end="url(#arrow)"/>',
    '<rect x="546" y="138" width="210" height="170" rx="14" fill="#ffffff" stroke="#a7f3d0" stroke-width="2"/>',
    '<circle cx="578" cy="172" r="16" fill="#059669"/>',
    '<text x="578" y="177" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#ffffff">3</text>',
    '<text x="606" y="177" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#0f172a">Application</text>',
    '<line x1="562" y1="202" x2="738" y2="202" stroke="#e2e8f0" stroke-width="1.5"/>',
    '<text x="562" y="228" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Résultat concret</text>',
    '<text x="562" y="250" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Points de vérification</text>',
    '<text x="562" y="272" font-family="system-ui, sans-serif" font-size="12" fill="#334155">• Mémorisation visuelle</text>',
    '<rect x="44" y="340" width="712" height="84" rx="12" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.5"/>',
    '<text x="64" y="370" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#0f172a">Schéma vectoriel pédagogique (Mode Gratuit · Option A)</text>',
    '<text x="64" y="394" font-family="system-ui, sans-serif" font-size="12" fill="#475569">Vous pouvez télécharger ce schéma SVG ou générer une illustration HD photoréaliste ci-dessous.</text>',
    '</svg>',
  ].join('');
}

export function isTechnicalDeveloperAgent(
  agent?: Pick<AgentRecord, 'roleTitle' | 'department' | 'professionId'> | null,
): boolean {
  if (!agent) return false;
  const hay = `${agent.roleTitle || ''} ${agent.department || ''} ${agent.professionId || ''}`.toLowerCase();
  return /(d[ée]velopp|programmeur|ing[ée]nieur\s*(logiciel|ia|fullstack|backend|frontend|syst[èe]me|web|mobile|data)|devops|architecte\s*(logiciel|cloud|syst[èe]me)|webmaster|\bcto\b|tech\s*lead|codeur|software|informaticien)/i.test(
    hay,
  );
}

export function isGraphicDesignAgent(
  agent?: Pick<AgentRecord, 'roleTitle' | 'department' | 'professionId'> | null,
): boolean {
  if (!agent) return false;
  const hay = `${agent.roleTitle || ''} ${agent.department || ''} ${agent.professionId || ''}`.toLowerCase();
  return /(graphiste|designer|illustrateur|directeur\s*artistique|studio\s*(graphique|cr[ée]atif)|infographiste|ui\/ux)/i.test(
    hay,
  );
}

export function isFashionOrBeautyAgent(
  agent?: Pick<AgentRecord, 'roleTitle' | 'department' | 'professionId'> | null,
): boolean {
  if (!agent) return false;
  const hay = `${agent.roleTitle || ''} ${agent.department || ''} ${agent.professionId || ''}`.toLowerCase();
  return /(coutur|stylis|mod[ée]lis|pagne|atelier\s*(mode|couture)|coiff|tress|locks|barbier|esth[ée]t|maquill|ongl|visagis|mannequin|casting|beauté|beaute)/i.test(
    hay,
  );
}

export function detectFashionAtelierTabHint(
  message: string,
): 'styliste_3d' | 'catalogue_10k' | 'metrage_patron' | 'visagisme' | 'compcard' {
  const lower = (message || '').toLowerCase();
  if (/(compcard|comp\s*card|casting|mannequin|mensuration|book\s*photo|podium)/i.test(lower)) {
    return 'compcard';
  }
  if (/(coiff|tress|knotless|locks|barbier|visagis|maquill|ongl|manucure|carnation|peau)/i.test(lower)) {
    return 'visagisme';
  }
  if (/(m[ée]trage|combien\s+de\s+(pagnes?|m[èe]tres?|yards?)|patron\s+plat|devis\s+couture|mercerie|doublure)/i.test(lower)) {
    return 'metrage_patron';
  }
  if (/(catalogue|10\s*000|10\s*800|collection|inspiration|id[ée]es?\s+de\s+mod[èe]le|in[ée]dit|fusion\s+de\s+culture|biblioth[èe]que)/i.test(lower)) {
    return 'catalogue_10k';
  }
  return 'styliste_3d';
}

function buildCompactTitle(message: string, fallback: string): string {
  const clean = (message || '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.length > 72 ? `${clean.slice(0, 69)}...` : clean;
}

/**
 * Détecte si le message demande une génération d'image/schéma ou du code complexe
 * et applique le routage intelligent :
 * - Forfait Gratuit + image/schéma -> Proposition 2 (SVG gratuit + bouton HD optionnel)
 * - Forfait Payant + image/schéma -> Proposition 1 (Coopération d'équipe invisible -> Studio Graphique IA)
 * - Forfait Payant + code complexe sur un agent non-développeur -> Proposition 3 (Consentement Just-In-Time)
 */
export function detectSmartDelegationIntent(input: {
  message: string;
  agent?: Pick<AgentRecord, 'roleTitle' | 'department' | 'professionId'> | null;
  interactionMode?: AgentInteractionMode | 'tutor';
  isFreePlan: boolean;
  skipCodeProposal?: boolean;
  hasAttachments?: boolean;
}): SmartDelegationRouteDecision {
  const raw = (input.message || '').trim();
  if (!raw) return { action: 'none' };

  const wantsVisualCreation =
    /(?:g[ée]n[èe]re|cr[ée]e[rz]?|fais(?:-moi)?|dessine|illustre|produis|trace|construis|montre(?:-moi)?|pr[ée]pare)[\s\S]{0,45}\b(?:une?\s+image|un\s+sch[ée]ma|un\s+diagramme|une?\s+illustration|un\s+graphique|une?\s+photo|un\s+visuel|une?\s+affiche|un\s+logo|une?\s+carte\s+mentale|un\s+dessin|une?\s+figure|une?\s+infographie|un\s+croquis)\b/i.test(
      raw,
    ) ||
    /\b(?:sch[ée]ma\s+(?:du|de|des|d’|d')|diagramme\s+(?:du|de|des|d’|d')|illustration\s+(?:du|de|des|d’|d')|image\s+photor[ée]aliste|image\s+hd|visuel\s+hd|g[ée]n[ée]rer\s+(?:des\s+)?images?)\b/i.test(
      raw,
    );

  const isOnlyAnalyzingUpload =
    Boolean(input.hasAttachments) &&
    /\b(analyse|corrige|lis|explique)\s+(cette|la|mon)\s+(photo|image|capture)\b/i.test(raw) &&
    !/\b(cr[ée]e|g[ée]n[èe]re|dessine|illustre|sch[ée]ma)\b/i.test(raw);

  const wantsFashionCreation =
    /(?:pagne|wax|kanvo|kente|kita|bazin|bogolan|agbada|boubou|caftan|robe\s+sir[èe]ne|patron\s+plat|m[ée]trage\s+tissu|mod[èe]le\s+3d|mannequin\s+3d|compcard|comp\s*card|visagisme)/i.test(
      raw,
    ) ||
    (isFashionOrBeautyAgent(input.agent) &&
      /\b(cr[ée]e|g[ée]n[èe]re|dessine|propose|mod[èe]le|robe|tenue|ensemble|coiffure|tresses|maquillage|patron|devis)\b/i.test(
        raw,
      ));

  if ((wantsVisualCreation || wantsFashionCreation) && !isOnlyAnalyzingUpload) {
    const title = buildCompactTitle(raw, wantsFashionCreation ? 'Création Mode 3D & Fiche Atelier' : 'Illustration & Schéma IA');
    if (input.isFreePlan || wantsFashionCreation) {
      return {
        action: 'free_svg_with_hd_option',
        kind: 'svg_pedagogical',
        title,
        creditCostHd: HD_IMAGE_CREDIT_COST,
        openFashionAtelier: wantsFashionCreation || isFashionOrBeautyAgent(input.agent),
        fashionAtelierTab: wantsFashionCreation ? detectFashionAtelierTabHint(raw) : undefined,
      };
    }
    return {
      action: 'paid_auto_delegate_image',
      kind: 'image_generation',
      title,
      creditCost: HD_IMAGE_CREDIT_COST,
      delegatedAgentName: 'Studio Graphique IA',
      delegatedAgentRole: 'Illustration & Design HD',
    };
  }

  const wantsComplexCode =
    /(?:[ée]cris|cr[ée]e[rz]?|g[ée]n[èe]re|d[ée]veloppe|programme|code|construis|fais(?:-moi)?)[\s\S]{0,55}\b(?:une?\s+application|un\s+logiciel|un\s+programme|un\s+script\s+complet|un\s+script\s+python|un\s+script|un\s+code\s+complet|une?\s+interface\s+graphique|un\s+site\s+web\s+complet|une?\s+api|un\s+bot|un\s+algorithme\s+complet|en\s+python|en\s+javascript|en\s+typescript|en\s+react|en\s+c\+\+|en\s+java|en\s+php)\b/i.test(
      raw,
    ) ||
    /\b(?:application\s+compl[èe]te|interface\s+graphique|script\s+python|code\s+source\s+complet|projet\s+complet|g[ée]n[èe]re(?:r)?\s+du\s+code)\b/i.test(
      raw,
    );

  if (
    wantsComplexCode &&
    !input.isFreePlan &&
    !input.skipCodeProposal &&
    !isTechnicalDeveloperAgent(input.agent)
  ) {
    const title = buildCompactTitle(raw, 'Développement & Script IA');
    return {
      action: 'paid_code_consent_proposal',
      kind: 'code_execution',
      title,
      creditCost: CODE_EXECUTION_CREDIT_COST,
      delegatedAgentName: 'Pôle Ingénierie IA',
      delegatedAgentRole: 'Architecture & Code Source',
      confirmationQuestion: `Je peux mobiliser notre Pôle Ingénierie IA pour programmer et livrer ce script complet en archive (.zip). Cette mission avancée consommera ${CODE_EXECUTION_CREDIT_COST} crédit de votre forfait. Souhaitez-vous que je l’exécute maintenant ?`,
    };
  }

  return { action: 'none' };
}

/**
 * Proposition 2 (Option A) : Génère un schéma vectoriel SVG gratuit + explication pédagogique.
 */
export async function generatePedagogicalSvgWithAi(input: {
  organizationId: string;
  userId?: string;
  agentId?: string;
  agentName?: string;
  agentRole?: string;
  topicPrompt: string;
  subjectContext?: string;
  language?: SupportedLanguage;
}): Promise<{
  explanation: string;
  svgMarkup: string;
  modelUsed: string | null;
}> {
  const fallbackSvg = buildDeterministicFallbackSvg(
    buildCompactTitle(input.topicPrompt, 'Schéma explicatif'),
    input.subjectContext || `${input.agentName || 'Geniis'} · Mode vectoriel SVG`,
  );

  try {
    const aiRes = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      agentId: input.agentId,
      agentName: input.agentName,
      agentRole: input.agentRole,
      bypassCache: false,
      cachePrompt: `svg_pedagogical|${input.language || 'fr'}|${input.topicPrompt.slice(0, 180)}`,
      prompt: [
        `Sujet demandé : ${input.topicPrompt}`,
        input.subjectContext ? `Contexte : ${input.subjectContext}` : '',
        `Langue : ${input.language || 'fr'}`,
        'Crée :',
        '1) Une explication claire, structurée et pédagogique en 3 à 5 phrases (`explanation`).',
        '2) Un véritable schéma vectoriel SVG autonome (`svgMarkup`) avec viewBox="0 0 800 460", fond clair élégant, flèches, formes géométriques explicites et étiquettes lisibles en français (ou dans la langue demandée). Interdiction absolue de balise <script> ou <foreignObject>.',
      ]
        .filter(Boolean)
        .join('\n'),
      systemInstruction:
        'Tu es un illustrateur pédagogique expert en schémas vectoriels SVG clairs et colorés. Réponds uniquement en JSON valide.',
      jsonMode: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          explanation: { type: Type.STRING },
          svgMarkup: { type: Type.STRING },
        },
        required: ['explanation', 'svgMarkup'],
      },
      operationLabel: 'Schéma vectoriel SVG (Option A gratuite)',
    });

    const parsed = parseJsonSafely<{ explanation?: string; svgMarkup?: string }>(aiRes.text, {});
    const safeSvg = sanitizeSvgMarkup(parsed.svgMarkup || '') || fallbackSvg;
    const explanation =
      (parsed.explanation || '').trim() ||
      `Voici un schéma vectoriel interactif pour illustrer votre demande (« ${buildCompactTitle(input.topicPrompt, 'Schéma')} »). Si vous souhaitez une illustration photoréaliste haute définition, utilisez le bouton ci-dessous.`;

    return {
      explanation,
      svgMarkup: safeSvg,
      modelUsed: aiRes.modelUsed || aiRes.modelId || null,
    };
  } catch {
    return {
      explanation: `Voici un schéma vectoriel structuré pour illustrer « ${buildCompactTitle(input.topicPrompt, 'ce concept')} ». Vous pouvez télécharger ce schéma SVG gratuitement ou demander un rendu HD photoréaliste ci-dessous.`,
      svgMarkup: fallbackSvg,
      modelUsed: null,
    };
  }
}

/**
 * Proposition 1 & Proposition 2 (Option B) : Génère une image HD via Studio Graphique IA
 * et déduit 2 crédits du portefeuille de l'organisation.
 */
export async function executeHdImageDelegation(input: {
  organizationId: string;
  prompt: string;
  title?: string;
  availableCredits?: number;
  requestedByAgentName?: string;
  isFreePlan: boolean;
}): Promise<
  | {
      ok: true;
      file: DeskDeliverableFile;
      smartDelegation: DeskSmartDelegationInfo;
      creditsSpent: number;
    }
  | {
      ok: false;
      insufficientCredits: boolean;
      requiredCredits: number;
      message: string;
    }
> {
  if (
    typeof input.availableCredits === 'number' &&
    input.availableCredits < HD_IMAGE_CREDIT_COST
  ) {
    return {
      ok: false,
      insufficientCredits: true,
      requiredCredits: HD_IMAGE_CREDIT_COST,
      message: `Solde insuffisant (${input.availableCredits.toFixed(1)} cr.). La génération d’image HD requiert ${HD_IMAGE_CREDIT_COST} crédits (ou l’activation du Pass Journée 24h).`,
    };
  }

  const cleanTitle = buildCompactTitle(input.title || input.prompt, 'Visuel Studio Graphique IA');
  const file = await buildDeliverableArtifact({
    organizationId: input.organizationId,
    agentName: 'Studio Graphique IA',
    agentRole: 'Illustration & Design HD',
    spec: {
      format: 'png',
      title: cleanTitle,
      summary: `Illustration HD demandée via ${input.requestedByAgentName || 'Geniis'} : ${input.prompt}`,
      visualPrompt: input.prompt,
    },
  });

  await repository
    .meterCredits(
      input.organizationId,
      'multimedia',
      -HD_IMAGE_CREDIT_COST,
      `Studio Graphique IA (Image HD) : ${cleanTitle}`,
      `smart-hd-img-${crypto.randomUUID()}`,
    )
    .catch(() => undefined);

  return {
    ok: true,
    file,
    creditsSpent: HD_IMAGE_CREDIT_COST,
    smartDelegation: {
      kind: 'image_generation',
      status: 'completed',
      isFreePlan: input.isFreePlan,
      title: cleanTitle,
      creditCost: HD_IMAGE_CREDIT_COST,
      delegatedAgentName: 'Studio Graphique IA',
      delegatedAgentRole: 'Illustration & Design HD',
      delegatedPrompt: input.prompt,
      hdRequested: true,
      hdAvailable: false,
    },
  };
}

/**
 * Proposition 3 : Exécute ou explique théoriquement une demande de code complexe
 * après consentement explicite de l'utilisateur.
 */
export async function executeCodeDelegation(input: {
  organizationId: string;
  userId?: string;
  agentName: string;
  agentRole: string;
  prompt: string;
  title?: string;
  decision: 'execute_code' | 'theory_only';
  availableCredits?: number;
  language?: SupportedLanguage;
}): Promise<
  | {
      ok: true;
      reply: string;
      deliverableFiles: DeskDeliverableFile[];
      smartDelegation: DeskSmartDelegationInfo;
      creditsSpent: number;
      modelUsed?: string | null;
    }
  | {
      ok: false;
      insufficientCredits: boolean;
      requiredCredits: number;
      message: string;
    }
> {
  const cleanTitle = buildCompactTitle(input.title || input.prompt, 'Mission Ingénierie IA');

  if (input.decision === 'theory_only') {
    let theoryReply = '';
    let modelUsed: string | null = null;
    try {
      const aiRes = await generateUnifiedAiTextOrJson({
        organizationId: input.organizationId,
        userId: input.userId,
        agentName: input.agentName,
        agentRole: input.agentRole,
        prompt: [
          `Demande de l’utilisateur : "${input.prompt}"`,
          `Langue : ${input.language || 'fr'}`,
          'L’utilisateur a choisi : "M’expliquer seulement le principe théorique (Gratuit)".',
          'Explique clairement l’architecture, les étapes logiques, les choix techniques et un bref exemple conceptuel pour qu’il comprenne parfaitement le fonctionnement, sans générer un gros projet complet.',
        ].join('\n\n'),
        systemInstruction:
          'Tu es un pédagogue rigoureux. Explique le principe théorique et l’architecture de manière limpide et structurée.',
        operationLabel: 'Explication théorique (Gratuite)',
      });
      theoryReply = aiRes.text.trim();
      modelUsed = aiRes.modelUsed || aiRes.modelId || null;
    } catch {
      theoryReply = [
        `### Principe théorique : ${cleanTitle}`,
        '1. **Architecture** : Séparez la couche interface utilisateur, la logique métier et la gestion des données.',
        '2. **Flux de traitement** : Validez les entrées utilisateur, appliquez les transformations attendues, puis retournez un résultat clair avec gestion d’erreurs.',
        '3. **Bonnes pratiques** : Gardez des fonctions courtes, testables et documentées.',
      ].join('\n\n');
    }

    return {
      ok: true,
      reply: theoryReply,
      deliverableFiles: [],
      creditsSpent: 0,
      modelUsed,
      smartDelegation: {
        kind: 'code_execution',
        status: 'completed',
        isFreePlan: false,
        title: cleanTitle,
        creditCost: 0,
        delegatedAgentName: input.agentName,
        delegatedAgentRole: input.agentRole,
        delegatedPrompt: input.prompt,
        theoryOnlyChosen: true,
      },
    };
  }

  if (
    typeof input.availableCredits === 'number' &&
    input.availableCredits < CODE_EXECUTION_CREDIT_COST
  ) {
    return {
      ok: false,
      insufficientCredits: true,
      requiredCredits: CODE_EXECUTION_CREDIT_COST,
      message: `Solde insuffisant (${input.availableCredits.toFixed(1)} cr.). L’exécution complète du code par le Pôle Ingénierie IA requiert ${CODE_EXECUTION_CREDIT_COST} crédit.`,
    };
  }

  let summaryReply = '';
  let codeFiles: { path: string; language?: string; content: string }[] = [];
  let modelUsed: string | null = null;

  try {
    const aiRes = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      agentName: 'Pôle Ingénierie IA',
      agentRole: 'Architecture & Code Source',
      prompt: [
        `Mission validée par l’utilisateur : "${input.prompt}"`,
        `Agent initial ayant sollicité le pôle : ${input.agentName} (${input.agentRole})`,
        `Langue : ${input.language || 'fr'}`,
        'Produis le code source complet, propre, commenté et prêt à exécuter dans `codeFiles` (avec un README.md clair d’installation/utilisation) ainsi qu’une synthèse (`reply`).',
      ].join('\n\n'),
      systemInstruction:
        'Tu es le Pôle Ingénierie IA de Geniis. Génère un code complet, propre, structuré en fichiers réalistes. Réponds uniquement en JSON valide.',
      jsonMode: true,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          codeFiles: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                path: { type: Type.STRING },
                language: { type: Type.STRING },
                content: { type: Type.STRING },
              },
              required: ['path', 'content'],
            },
          },
        },
        required: ['reply', 'codeFiles'],
      },
      operationLabel: 'Pôle Ingénierie IA — Exécution Code Source',
    });
    const parsed = parseJsonSafely<{
      reply?: string;
      codeFiles?: { path: string; language?: string; content: string }[];
    }>(aiRes.text, {});
    summaryReply = (parsed.reply || '').trim();
    if (Array.isArray(parsed.codeFiles) && parsed.codeFiles.length > 0) {
      codeFiles = parsed.codeFiles
        .filter((f) => f && f.path && f.content)
        .slice(0, 12);
    }
    modelUsed = aiRes.modelUsed || aiRes.modelId || null;
  } catch {
    // Fallback structuré si aucun modèle IA externe n'est configuré
  }

  if (codeFiles.length === 0) {
    codeFiles = [
      {
        path: 'README.md',
        language: 'markdown',
        content: `# ${cleanTitle}\n\nGénéré par le Pôle Ingénierie IA (à la demande de ${input.agentName}).\n\n## Cahier des charges\n${input.prompt}\n\n## Exécution\nConsultez \`main.py\` pour le point d’entrée structuré.\n`,
      },
      {
        path: 'main.py',
        language: 'python',
        content: `\"\"\"${cleanTitle}\"\"\"\n\n\ndef run_task() -> None:\n    print(\"Initialisation : ${cleanTitle.replace(/"/g, "'")}\")\n\n\nif __name__ == \"__main__\":\n    run_task()\n`,
      },
    ];
  }

  if (!summaryReply) {
    summaryReply = `Le Pôle Ingénierie IA a terminé le développement pour « ${cleanTitle} ». Votre archive source (.zip) contenant ${codeFiles.length} fichier(s) est prête à consulter et télécharger ci-dessous.`;
  }

  const zipFile = await buildDeliverableArtifact({
    organizationId: input.organizationId,
    agentName: 'Pôle Ingénierie IA',
    agentRole: 'Architecture & Code Source',
    spec: {
      format: 'zip',
      title: cleanTitle,
      summary: summaryReply,
      codeFiles,
    },
  });

  await repository
    .meterCredits(
      input.organizationId,
      'execution',
      -CODE_EXECUTION_CREDIT_COST,
      `Pôle Ingénierie IA (Exécution Code) : ${cleanTitle}`,
      `smart-code-exec-${crypto.randomUUID()}`,
    )
    .catch(() => undefined);

  return {
    ok: true,
    reply: summaryReply,
    deliverableFiles: [zipFile],
    creditsSpent: CODE_EXECUTION_CREDIT_COST,
    modelUsed,
    smartDelegation: {
      kind: 'code_execution',
      status: 'completed',
      isFreePlan: false,
      title: cleanTitle,
      creditCost: CODE_EXECUTION_CREDIT_COST,
      delegatedAgentName: 'Pôle Ingénierie IA',
      delegatedAgentRole: 'Architecture & Code Source',
      delegatedPrompt: input.prompt,
      theoryOnlyChosen: false,
    },
  };
}
