export type MediaAiDomain =
  | 'image'
  | 'video'
  | 'avatar_lipsync'
  | 'model_3d'
  | 'music'
  | 'voice_edit';

export type MediaAiProviderId = 'fal_ai' | 'replicate' | 'google_image' | 'local_script';

export type MediaBillingUnit = 'image' | 'second' | 'track' | 'object_3d' | 'minute' | 'script';

export type MediaQualityTier = 'eco' | 'pro' | 'premium';

export interface MediaAiModelSpec {
  id: string;
  domain: MediaAiDomain;
  provider: MediaAiProviderId;
  endpointId: string;
  displayName: string;
  shortLabel: string;
  tier: MediaQualityTier;
  isEnabled: boolean;
  isDefaultForDomain?: boolean;
  unit: MediaBillingUnit;
  defaultUnits: number;
  minUnits: number;
  maxUnits: number;
  /** Supplier wholesale cost in EUR per unit (editable by Admin) */
  wholesaleCostEurPerUnit: number;
  /** Platform markup percentage over wholesale cost (same method as AdminAiCatalogStore) */
  markupPercent: number;
  /** EUR per credit conversion rate (aligned with AdminAiCatalogStore: 0.04€ default) */
  eurPerCredit: number;
  /** Whether a source image/audio/video URL is required */
  requiresSourceImage?: boolean;
  requiresSourceAudio?: boolean;
  requiresSourceVideo?: boolean;
  /** Mandatory image/voice consent checkbox for human-likeness animation */
  requiresConsent?: boolean;
  /** Typical output file format */
  outputFormat: 'png' | 'mp4' | 'glb' | 'mp3' | 'wav' | 'srt' | 'xml' | 'py';
  outputMimeType: string;
  strengths: string[];
  recommendedRoles: string[];
  bestForSummary: string;
  latencyHint: string;
}

export interface MediaAiPricingOverride {
  modelId: string;
  isEnabled?: boolean;
  wholesaleCostEurPerUnit?: number;
  markupPercent?: number;
  eurPerCredit?: number;
}

export interface MediaJobQuote {
  modelId: string;
  units: number;
  unit: MediaBillingUnit;
  wholesaleCostEur: number;
  markupPercent: number;
  clientPriceEur: number;
  supplierReserveEur: number;
  netProfitEur: number;
  creditsRequired: number;
  eurPerCredit: number;
}

export interface MediaStorageInfo {
  provider: 'backblaze_b2' | 'cloudflare_r2' | 'none';
  primaryDefault: 'backblaze_b2';
  secondaryFallback: 'cloudflare_r2';
  bucketHint?: string;
  objectKey?: string;
  mimeType: string;
  sizeBytes: number;
  retentionDays: number;
  expiresAt?: string | null;
}

export interface MediaGenerationJobRecord {
  id: string;
  organizationId: string;
  agentId?: string | null;
  agentName?: string | null;
  domain: MediaAiDomain;
  modelId: string;
  modelDisplayName: string;
  provider: MediaAiProviderId;
  prompt: string;
  aspectRatio?: string | null;
  units: number;
  unit: MediaBillingUnit;
  status: 'completed' | 'failed';
  creditsCharged: number;
  creditsRefunded: number;
  grossClientEur: number;
  supplierReserveEur: number;
  netProfitEur: number;
  outputFormat: string;
  outputMimeType: string;
  filename: string;
  storage: MediaStorageInfo;
  signedUrl?: string | null;
  errorMessage?: string | null;
  consentConfirmed?: boolean;
  createdAt: string;
}

export const MEDIA_DOMAIN_META: Record<
  MediaAiDomain,
  {
    label: string;
    shortLabel: string;
    description: string;
    unitLabel: string;
    defaultAspectRatio?: string;
  }
> = {
  image: {
    label: 'Images HD & Graphisme',
    shortLabel: 'Images HD',
    description: 'Affiches, logos, visuels produit, illustrations propres sans texte déformé.',
    unitLabel: 'image',
    defaultAspectRatio: '16:9',
  },
  video: {
    label: 'Vidéos IA (MP4)',
    shortLabel: 'Vidéos IA',
    description: 'Plans cinéma, spots publicitaires, Reels/TikTok fluides prêts au montage.',
    unitLabel: 'sec.',
    defaultAspectRatio: '16:9',
  },
  avatar_lipsync: {
    label: 'Avatar parlant & Synchro labiale',
    shortLabel: 'Avatar IA',
    description: 'Anime un personnage photo ou remplace un présentateur sur un fond vidéo tourné.',
    unitLabel: 'sec.',
  },
  model_3d: {
    label: '3D, Objets GLB & Blender',
    shortLabel: '3D & GLB',
    description: 'Transforme une idée ou photo en objet 3D (.glb) ou script Blender pour votre PC.',
    unitLabel: 'objet',
  },
  music: {
    label: 'Musique & Chansons IA',
    shortLabel: 'Musique',
    description: 'Chansons complètes avec paroles, jingles publicitaires et musiques libres de droits.',
    unitLabel: 'piste',
  },
  voice_edit: {
    label: 'Voix-off, Sous-titres SRT & Montage XML',
    shortLabel: 'Voix & Montage',
    description: 'Voix-off naturelle, sous-titres synchronisés et export projet Premiere Pro / DaVinci.',
    unitLabel: 'script',
  },
};

export const MEDIA_TIER_LABELS: Record<MediaQualityTier, string> = {
  eco: 'Éco',
  pro: 'Pro',
  premium: 'Premium',
};

export const DEFAULT_MEDIA_AI_MODELS: MediaAiModelSpec[] = [
  // --- IMAGES HD & GRAPHISME ---
  {
    id: 'media-fal-flux-schnell',
    domain: 'image',
    provider: 'fal_ai',
    endpointId: 'fal-ai/flux/schnell',
    displayName: 'Flux Schnell HD (Ultra-Éco)',
    shortLabel: 'Flux Schnell',
    tier: 'eco',
    isEnabled: true,
    isDefaultForDomain: true,
    unit: 'image',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 4,
    wholesaleCostEurPerUnit: 0.008,
    markupPercent: 250,
    eurPerCredit: 0.04,
    outputFormat: 'png',
    outputMimeType: 'image/png',
    strengths: ['Ultra rapide (~2 s)', 'Coût minimal', 'Rendu photoréaliste propre'],
    recommendedRoles: ['Graphiste', 'Community Manager', 'Marketeur'],
    bestForSummary: 'Brouillons visuels HD, carrousels social media et illustrations rapides.',
    latencyHint: '2–5 s',
  },
  {
    id: 'media-fal-flux-pro',
    domain: 'image',
    provider: 'fal_ai',
    endpointId: 'fal-ai/flux-pro/v1.1',
    displayName: 'Flux Pro 1.1 (Studio Photo)',
    shortLabel: 'Flux Pro 1.1',
    tier: 'pro',
    isEnabled: true,
    unit: 'image',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 4,
    wholesaleCostEurPerUnit: 0.04,
    markupPercent: 180,
    eurPerCredit: 0.04,
    outputFormat: 'png',
    outputMimeType: 'image/png',
    strengths: ['Mains & visages naturels', 'Éclairage studio', 'Détails packaging'],
    recommendedRoles: ['Graphiste', 'Directeur Artistique', 'Photographe Produit'],
    bestForSummary: 'Photos produit, portraits pub et visuels de campagne sans déformations.',
    latencyHint: '5–10 s',
  },
  {
    id: 'media-fal-ideogram-v3',
    domain: 'image',
    provider: 'fal_ai',
    endpointId: 'fal-ai/ideogram/v3',
    displayName: 'Ideogram V3 (Texte & Affiches)',
    shortLabel: 'Ideogram V3',
    tier: 'pro',
    isEnabled: true,
    unit: 'image',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 4,
    wholesaleCostEurPerUnit: 0.06,
    markupPercent: 160,
    eurPerCredit: 0.04,
    outputFormat: 'png',
    outputMimeType: 'image/png',
    strengths: ['Typographie sans faute', 'Affiches & flyers', 'Logos nets'],
    recommendedRoles: ['Graphiste', 'Brand Designer', 'Publicitaire'],
    bestForSummary: 'Affiches événementielles, couvertures, logos et bannières avec texte exact.',
    latencyHint: '6–12 s',
  },
  {
    id: 'media-gemini-image-hd',
    domain: 'image',
    provider: 'google_image',
    endpointId: 'gemini-3.1-flash-image-preview',
    displayName: 'Gemini Studio Image HD',
    shortLabel: 'Gemini HD',
    tier: 'pro',
    isEnabled: true,
    unit: 'image',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 1,
    wholesaleCostEurPerUnit: 0.035,
    markupPercent: 160,
    eurPerCredit: 0.04,
    outputFormat: 'png',
    outputMimeType: 'image/png',
    strengths: ['Déjà connecté via Gemini', 'Bonne compréhension FR/EN', 'Style éditorial net'],
    recommendedRoles: ['Graphiste', 'Rédacteur Web', 'Pédagogue'],
    bestForSummary: 'Illustrations d’articles, visuels mode/déco et scènes multi-objets.',
    latencyHint: '6–12 s',
  },

  // --- VIDÉOS IA ---
  {
    id: 'media-fal-wan-21',
    domain: 'video',
    provider: 'fal_ai',
    endpointId: 'fal-ai/wan-t2v',
    displayName: 'Wan 2.1 Video (Éco)',
    shortLabel: 'Wan 2.1',
    tier: 'eco',
    isEnabled: true,
    isDefaultForDomain: true,
    unit: 'second',
    defaultUnits: 5,
    minUnits: 3,
    maxUnits: 10,
    wholesaleCostEurPerUnit: 0.04,
    markupPercent: 180,
    eurPerCredit: 0.04,
    outputFormat: 'mp4',
    outputMimeType: 'video/mp4',
    strengths: ['Meilleur coût/seconde', 'Plans d’illustration B-Roll', 'Export MP4 propre'],
    recommendedRoles: ['Monteur Vidéo', 'Community Manager', 'Réalisateur'],
    bestForSummary: 'Plans d’illustration B-Roll, TikTok/Reels courts et prototypes vidéo.',
    latencyHint: '30–90 s',
  },
  {
    id: 'media-fal-kling-pro',
    domain: 'video',
    provider: 'fal_ai',
    endpointId: 'fal-ai/kling-video/v1.6/pro/text-to-video',
    displayName: 'Kling 1.6 Pro (Cinéma & Réalisme)',
    shortLabel: 'Kling Pro',
    tier: 'pro',
    isEnabled: true,
    unit: 'second',
    defaultUnits: 5,
    minUnits: 5,
    maxUnits: 10,
    wholesaleCostEurPerUnit: 0.095,
    markupPercent: 150,
    eurPerCredit: 0.04,
    outputFormat: 'mp4',
    outputMimeType: 'video/mp4',
    strengths: ['Mouvement fluide réaliste', 'Physique cohérente', 'Rendu pub pro'],
    recommendedRoles: ['Monteur Vidéo', 'Réalisateur', 'Équipe de tournage'],
    bestForSummary: 'Spots publicitaires, scènes d’action et présentations produits cinématiques.',
    latencyHint: '60–150 s',
  },
  {
    id: 'media-fal-veo-fast',
    domain: 'video',
    provider: 'fal_ai',
    endpointId: 'fal-ai/veo3/fast',
    displayName: 'Veo 3 Fast (Premium Cinéma)',
    shortLabel: 'Veo 3 Fast',
    tier: 'premium',
    isEnabled: true,
    unit: 'second',
    defaultUnits: 5,
    minUnits: 4,
    maxUnits: 8,
    wholesaleCostEurPerUnit: 0.16,
    markupPercent: 140,
    eurPerCredit: 0.04,
    outputFormat: 'mp4',
    outputMimeType: 'video/mp4',
    strengths: ['Qualité cinéma', 'Stabilité temporelle haute', 'Audio natif optionnel'],
    recommendedRoles: ['Réalisateur', 'Directeur Création', 'Agence Pub'],
    bestForSummary: 'Films de marque, lancements produit majeurs et séquences hero.',
    latencyHint: '60–180 s',
  },

  // --- AVATAR PARLANT & SYNCHRO LABIALE ---
  {
    id: 'media-fal-live-portrait',
    domain: 'avatar_lipsync',
    provider: 'fal_ai',
    endpointId: 'fal-ai/live-portrait',
    displayName: 'LivePortrait (Animation Photo Éco)',
    shortLabel: 'LivePortrait',
    tier: 'eco',
    isEnabled: true,
    isDefaultForDomain: true,
    unit: 'second',
    defaultUnits: 5,
    minUnits: 3,
    maxUnits: 30,
    wholesaleCostEurPerUnit: 0.015,
    markupPercent: 200,
    eurPerCredit: 0.04,
    requiresSourceImage: true,
    requiresConsent: true,
    outputFormat: 'mp4',
    outputMimeType: 'video/mp4',
    strengths: ['Expressions naturelles', 'Très économique', 'Préserve le visage source'],
    recommendedRoles: ['Présentateur IA', 'Formateur', 'Monteur Vidéo'],
    bestForSummary: 'Donner vie à une photo de personnage ou porte-parole autorisé.',
    latencyHint: '15–40 s',
  },
  {
    id: 'media-fal-kling-lipsync',
    domain: 'avatar_lipsync',
    provider: 'fal_ai',
    endpointId: 'fal-ai/kling-video/lipsync/audio-to-video',
    displayName: 'Kling LipSync Pro (Doublage & Fond tourné)',
    shortLabel: 'Kling LipSync',
    tier: 'pro',
    isEnabled: true,
    unit: 'second',
    defaultUnits: 10,
    minUnits: 3,
    maxUnits: 60,
    wholesaleCostEurPerUnit: 0.055,
    markupPercent: 160,
    eurPerCredit: 0.04,
    requiresSourceVideo: true,
    requiresSourceAudio: true,
    requiresConsent: true,
    outputFormat: 'mp4',
    outputMimeType: 'video/mp4',
    strengths: ['Synchro labiale précise', 'Garde le décor vidéo réel', 'Doublage multilingue'],
    recommendedRoles: ['Présentateur IA', 'Monteur Vidéo', 'Formateur'],
    bestForSummary: 'Faire parler un présentateur sur un fond vidéo déjà tourné avec votre piste audio.',
    latencyHint: '45–120 s',
  },

  // --- 3D & BLENDER ---
  {
    id: 'media-fal-trellis-3d',
    domain: 'model_3d',
    provider: 'fal_ai',
    endpointId: 'fal-ai/trellis',
    displayName: 'Trellis 3D (Image → GLB Éco)',
    shortLabel: 'Trellis GLB',
    tier: 'eco',
    isEnabled: true,
    isDefaultForDomain: true,
    unit: 'object_3d',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 3,
    wholesaleCostEurPerUnit: 0.04,
    markupPercent: 200,
    eurPerCredit: 0.04,
    requiresSourceImage: true,
    outputFormat: 'glb',
    outputMimeType: 'model/gltf-binary',
    strengths: ['Export .GLB universel', 'Compatible Blender/Web', 'Rapide et économique'],
    recommendedRoles: ['Artiste 3D', 'Designer Produit', 'Architecte'],
    bestForSummary: 'Convertir une photo produit/personnage en maquette 3D exploitable.',
    latencyHint: '20–50 s',
  },
  {
    id: 'media-fal-tripo-3d',
    domain: 'model_3d',
    provider: 'fal_ai',
    endpointId: 'tripo3d/tripo/v2.5/text-to-3d',
    displayName: 'Tripo3D v2.5 (Textures PBR Pro)',
    shortLabel: 'Tripo3D Pro',
    tier: 'pro',
    isEnabled: true,
    unit: 'object_3d',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 2,
    wholesaleCostEurPerUnit: 0.22,
    markupPercent: 140,
    eurPerCredit: 0.04,
    outputFormat: 'glb',
    outputMimeType: 'model/gltf-binary',
    strengths: ['Topologie propre', 'Textures PBR réalistes', 'Texte → 3D direct'],
    recommendedRoles: ['Artiste 3D', 'Architecte', 'Studio Jeu'],
    bestForSummary: 'Créer des objets 3D détaillés texturés prêts pour Blender, Unity ou Unreal.',
    latencyHint: '35–90 s',
  },
  {
    id: 'media-local-blender-py',
    domain: 'model_3d',
    provider: 'local_script',
    endpointId: 'local/blender-python',
    displayName: 'Script Blender Python (.py — PC local)',
    shortLabel: 'Script Blender',
    tier: 'eco',
    isEnabled: true,
    unit: 'script',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 1,
    wholesaleCostEurPerUnit: 0,
    markupPercent: 0,
    eurPerCredit: 0.04,
    outputFormat: 'py',
    outputMimeType: 'text/x-python',
    strengths: ['0 crédit consommé', 'Rendu GPU gratuit sur votre PC', 'Compatible Blender 3.x/4.x'],
    recommendedRoles: ['Artiste 3D', 'Architecte', 'Designer Produit'],
    bestForSummary: 'Génère une scène, éclairage studio, caméra orbitale et export MP4/GLB dans Blender.',
    latencyHint: 'Instantané',
  },

  // --- MUSIQUE & CHANSONS ---
  {
    id: 'media-fal-ace-step',
    domain: 'music',
    provider: 'fal_ai',
    endpointId: 'fal-ai/ace-step',
    displayName: 'ACE-Step (Chanson & Paroles Éco)',
    shortLabel: 'ACE-Step',
    tier: 'eco',
    isEnabled: true,
    isDefaultForDomain: true,
    unit: 'track',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 3,
    wholesaleCostEurPerUnit: 0.03,
    markupPercent: 220,
    eurPerCredit: 0.04,
    outputFormat: 'mp3',
    outputMimeType: 'audio/mpeg',
    strengths: ['Chanson complète avec voix', 'Paroles personnalisées', 'Coût très bas'],
    recommendedRoles: ['Compositeur', 'Producteur Audio', 'Publicitaire'],
    bestForSummary: 'Jingles pub, chansons promotionnelles, génériques et maquettes musicales.',
    latencyHint: '20–50 s',
  },
  {
    id: 'media-fal-minimax-music',
    domain: 'music',
    provider: 'fal_ai',
    endpointId: 'fal-ai/minimax-music',
    displayName: 'MiniMax Music (Production Vocale Pro)',
    shortLabel: 'MiniMax Pro',
    tier: 'pro',
    isEnabled: true,
    unit: 'track',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 2,
    wholesaleCostEurPerUnit: 0.14,
    markupPercent: 150,
    eurPerCredit: 0.04,
    outputFormat: 'mp3',
    outputMimeType: 'audio/mpeg',
    strengths: ['Voix chantée réaliste', 'Mixage stéréo propre', 'Styles variés (Afro, Pop, Rap...)'],
    recommendedRoles: ['Compositeur', 'Producteur Audio', 'Artiste'],
    bestForSummary: 'Chansons finales studio, spots radio chantés et musiques de marque.',
    latencyHint: '35–90 s',
  },

  // --- VOIX-OFF, SOUS-TITRES & MONTAGE XML ---
  {
    id: 'media-fal-whisper-srt',
    domain: 'voice_edit',
    provider: 'fal_ai',
    endpointId: 'fal-ai/whisper',
    displayName: 'Whisper (Transcription & Sous-titres SRT)',
    shortLabel: 'Whisper SRT',
    tier: 'eco',
    isEnabled: true,
    unit: 'minute',
    defaultUnits: 2,
    minUnits: 1,
    maxUnits: 60,
    wholesaleCostEurPerUnit: 0.008,
    markupPercent: 250,
    eurPerCredit: 0.04,
    requiresSourceAudio: true,
    outputFormat: 'srt',
    outputMimeType: 'application/x-subrip',
    strengths: ['Sous-titres horodatés SRT', 'Multilingue FR/EN', 'Ultra-économique'],
    recommendedRoles: ['Monteur Vidéo', 'Journaliste', 'Formateur'],
    bestForSummary: 'Transcrire rushs et générer des sous-titres synchronisés pour CapCut/Premiere.',
    latencyHint: '5–20 s',
  },
  {
    id: 'media-local-premiere-xml',
    domain: 'voice_edit',
    provider: 'local_script',
    endpointId: 'local/premiere-fcpxml',
    displayName: 'Projet Montage Premiere Pro / DaVinci (.xml)',
    shortLabel: 'Timeline XML',
    tier: 'eco',
    isEnabled: true,
    isDefaultForDomain: true,
    unit: 'script',
    defaultUnits: 1,
    minUnits: 1,
    maxUnits: 1,
    wholesaleCostEurPerUnit: 0,
    markupPercent: 0,
    eurPerCredit: 0.04,
    outputFormat: 'xml',
    outputMimeType: 'application/xml',
    strengths: ['0 crédit consommé', 'Ouvrable dans Premiere / DaVinci', 'Timeline + marqueurs + rushs'],
    recommendedRoles: ['Monteur Vidéo', 'Réalisateur', 'Équipe de tournage'],
    bestForSummary: 'Génère une séquence de montage structurée éditable depuis vos rushs PC/B2.',
    latencyHint: 'Instantané',
  },
];

export const ROLE_TO_MEDIA_DOMAINS: Array<{
  rolePattern: string;
  label: string;
  domains: MediaAiDomain[];
  defaultModelIds: string[];
}> = [
  {
    rolePattern: 'monteur|vid[ée]o|r[ée]alisateur|tournage|cin[ée]|motion',
    label: 'Monteur Vidéo & Réalisateur',
    domains: ['video', 'voice_edit', 'avatar_lipsync'],
    defaultModelIds: ['media-fal-wan-21', 'media-fal-kling-pro', 'media-local-premiere-xml', 'media-fal-whisper-srt'],
  },
  {
    rolePattern: 'graphis|design|brand|illustrat|affiche|artistique|community',
    label: 'Graphiste & Direction Artistique',
    domains: ['image'],
    defaultModelIds: ['media-fal-flux-schnell', 'media-fal-ideogram-v3', 'media-fal-flux-pro', 'media-gemini-image-hd'],
  },
  {
    rolePattern: '3d|blender|archi|maquette|jeu|game|sculpt',
    label: 'Artiste 3D & Architecte',
    domains: ['model_3d', 'image'],
    defaultModelIds: ['media-fal-trellis-3d', 'media-fal-tripo-3d', 'media-local-blender-py'],
  },
  {
    rolePattern: 'musiq|chanson|compositeur|audio|podcast|son|voix',
    label: 'Compositeur & Producteur Audio',
    domains: ['music', 'voice_edit'],
    defaultModelIds: ['media-fal-ace-step', 'media-fal-minimax-music', 'media-fal-whisper-srt'],
  },
  {
    rolePattern: 'pr[ée]sentateur|formateur|tuteur|r[ée]p[ée]titeur|influenceur|commercial',
    label: 'Présentateur & Formateur IA',
    domains: ['avatar_lipsync', 'video', 'voice_edit'],
    defaultModelIds: ['media-fal-live-portrait', 'media-fal-kling-lipsync', 'media-fal-wan-21'],
  },
];

export function resolveEffectiveMediaModel(
  base: MediaAiModelSpec,
  override?: MediaAiPricingOverride | null,
): MediaAiModelSpec {
  if (!override) return base;
  return {
    ...base,
    isEnabled: typeof override.isEnabled === 'boolean' ? override.isEnabled : base.isEnabled,
    wholesaleCostEurPerUnit:
      typeof override.wholesaleCostEurPerUnit === 'number' && override.wholesaleCostEurPerUnit >= 0
        ? override.wholesaleCostEurPerUnit
        : base.wholesaleCostEurPerUnit,
    markupPercent:
      typeof override.markupPercent === 'number' && override.markupPercent >= 0
        ? override.markupPercent
        : base.markupPercent,
    eurPerCredit:
      typeof override.eurPerCredit === 'number' && override.eurPerCredit >= 0.005
        ? override.eurPerCredit
        : base.eurPerCredit,
  };
}

export function estimateMediaJobCost(
  model: MediaAiModelSpec,
  rawUnits?: number,
): MediaJobQuote {
  const safeUnits = Math.max(
    model.minUnits,
    Math.min(model.maxUnits, Math.round(Number(rawUnits ?? model.defaultUnits) || model.defaultUnits)),
  );
  if (model.provider === 'local_script' || model.wholesaleCostEurPerUnit <= 0) {
    return {
      modelId: model.id,
      units: safeUnits,
      unit: model.unit,
      wholesaleCostEur: 0,
      markupPercent: 0,
      clientPriceEur: 0,
      supplierReserveEur: 0,
      netProfitEur: 0,
      creditsRequired: 0,
      eurPerCredit: model.eurPerCredit,
    };
  }
  const wholesale = Number((model.wholesaleCostEurPerUnit * safeUnits).toFixed(5));
  const multiplier = 1 + Math.max(0, model.markupPercent) / 100;
  const rawClientEur = wholesale * multiplier;
  const eurPerCredit = Math.max(0.005, model.eurPerCredit || 0.04);
  const creditsRequired = Math.max(1, Math.ceil(rawClientEur / eurPerCredit));
  const clientPriceEur = Number((creditsRequired * eurPerCredit).toFixed(4));
  const supplierReserveEur = wholesale;
  const netProfitEur = Math.max(0, Number((clientPriceEur - supplierReserveEur).toFixed(4)));

  return {
    modelId: model.id,
    units: safeUnits,
    unit: model.unit,
    wholesaleCostEur: wholesale,
    markupPercent: model.markupPercent,
    clientPriceEur,
    supplierReserveEur,
    netProfitEur,
    creditsRequired,
    eurPerCredit,
  };
}
