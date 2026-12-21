// ============================================================================
// Geniis — Socle Partagé Multi-Métiers & Matrice Tarifaire Unifiée Admin
// Source unique de vérité (Front + Back) · 0 Donnée Démo · Économie 3 Paliers
// ============================================================================

import {
  DEFAULT_BTP_FEATURE_PRICING,
  type BtpAssetCatalogItem,
  type BtpFeatureKey,
  type BtpFeaturePricingMap,
} from './btp3dCatalog';

export type StudioDomainId =
  | 'fashion'
  | 'btp_painting'
  | 'repair_universal'
  | 'medical_health'
  | 'carpentry_metal'
  | 'jewelry_crafts'
  | 'packaging_print'
  | 'landscape_staging'
  | 'cinema_events_pastry';

export interface StudioTierPricing {
  domain: StudioDomainId;
  label: string;
  shortLabel: string;
  enabled: boolean;
  tier0Label: string;
  tier1Label: string;
  tier1CostCredits: number;
  tier2Label: string;
  tier2CostCredits: number;
  promoDiscountPercent: number; // 0..80
  promoLabel: string;
  description: string;
}

export interface StudioMicroPack {
  id: string;
  label: string;
  priceXof: number;
  priceEur: number;
  priceUsd: number;
  credits: number;
  highlight: string;
  isActive: boolean;
  domains: StudioDomainId[];
}

export type AssignableWorkshopId =
  | StudioDomainId
  | 'creative_studio'
  | 'seo_studio'
  | 'dev_studio'
  | 'tutor_pedagogical'
  | 'teacher_assistant'
  | 'local_storefront';

export type AssignableWorkshopCategory =
  | '3d_vertical'
  | 'platform_studio'
  | 'commerce_vitrine'
  | 'education';

export interface AssignableWorkshopMeta {
  id: AssignableWorkshopId;
  label: string;
  shortLabel: string;
  category: AssignableWorkshopCategory;
  is3dStudio: boolean;
  description: string;
}

export type WorkshopAssignmentMode = 'auto' | 'custom' | 'none';

export type WorkshopPlanTier =
  | 'free'
  | 'starter'
  | 'pro'
  | 'business'
  | 'business_plus'
  | 'enterprise';

export interface WorkshopVisibilityScope {
  showInChatToolbar: boolean;
  showInSidebar: boolean;
  allowAgentSuggestion: boolean;
  minPlanTier: WorkshopPlanTier;
}

export interface WorkshopRoleRule {
  roleKey: string;
  roleLabel?: string;
  department?: string;
  mode: WorkshopAssignmentMode;
  workshops: AssignableWorkshopId[];
  visibility: WorkshopVisibilityScope;
  updatedAt?: string;
}

export interface WorkshopDepartmentRule {
  departmentKey: string;
  departmentLabel?: string;
  mode: WorkshopAssignmentMode;
  workshops: AssignableWorkshopId[];
  visibility: WorkshopVisibilityScope;
  updatedAt?: string;
}

export interface WorkshopOrgException {
  organizationId: string;
  organizationName?: string;
  mode: WorkshopAssignmentMode;
  workshops: AssignableWorkshopId[];
  visibility: WorkshopVisibilityScope;
  note?: string;
  updatedAt?: string;
}

export interface WorkshopAgentException {
  agentId: string;
  agentName?: string;
  organizationId?: string;
  mode: WorkshopAssignmentMode;
  workshops: AssignableWorkshopId[];
  visibility: WorkshopVisibilityScope;
  note?: string;
  updatedAt?: string;
}

export interface WorkshopAttributionMatrix {
  strictNoFreeTextGuessing: boolean;
  roleRules: Record<string, WorkshopRoleRule>;
  departmentRules: Record<string, WorkshopDepartmentRule>;
  orgExceptions: Record<string, WorkshopOrgException>;
  agentExceptions: Record<string, WorkshopAgentException>;
  updatedAt: string;
}

export interface StudioPricingMatrix {
  xofPerCreditRef: number; // Ex: 100 FCFA/crédit (affiché à titre estimatif)
  eurRateXof: number; // 655.957
  usdRateXof: number; // ~605
  studios: Record<StudioDomainId, StudioTierPricing>;
  btpFeatures: BtpFeaturePricingMap;
  btpAssetOverrides?: Record<string, 'free' | 'interior_pack' | 'premium_exterior'>;
  microPacks: StudioMicroPack[];
  workshopAttribution?: WorkshopAttributionMatrix;
  updatedAt: string;
}

export const ALL_STUDIO_DOMAINS: StudioDomainId[] = [
  'fashion',
  'btp_painting',
  'repair_universal',
  'medical_health',
  'carpentry_metal',
  'jewelry_crafts',
  'packaging_print',
  'landscape_staging',
  'cinema_events_pastry',
];

export const ALL_ASSIGNABLE_WORKSHOPS: AssignableWorkshopMeta[] = [
  {
    id: 'fashion',
    label: 'Atelier Mode 3D, Pagne & Beauté',
    shortLabel: 'Mode 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Pagne 3D, patron SVG, coiffure, esthétique & mannequinat.',
  },
  {
    id: 'btp_painting',
    label: 'Studio BTP 2D↔3D & Peinture',
    shortLabel: 'BTP 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Plans 2D↔3D, carrelage 3D, quantitatif ciment/fers & peinture.',
  },
  {
    id: 'repair_universal',
    label: 'Atelier Diagnostic & Réparation 3D',
    shortLabel: 'Dépannage 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Jumeau 3D éclaté, OBD, froid/clim, solaire, plomberie & électronique.',
  },
  {
    id: 'medical_health',
    label: 'Cabinet Santé, Dentaire & Optique 3D',
    shortLabel: 'Santé 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Anatomie/Dentaire/Optique 3D, IMC, planning ordonnance & pharmacie.',
  },
  {
    id: 'carpentry_metal',
    label: 'Studio Menuiserie & Ferronnerie 3D',
    shortLabel: 'Menuiserie 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Meuble, cuisine, portail 3D, éclaté & feuille de débit.',
  },
  {
    id: 'jewelry_crafts',
    label: 'Établi Joaillerie & Maroquinerie 3D',
    shortLabel: 'Joaillerie 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Bijou/Sac PBR 360°, calcul grammes alliages & patron cuir.',
  },
  {
    id: 'packaging_print',
    label: 'Studio Mockup Packaging 3D & Print',
    shortLabel: 'Packaging 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Boîte, flacon, enseigne 3D, plaquage logo & dieline SVG.',
  },
  {
    id: 'landscape_staging',
    label: 'Studio Paysage, Piscine & Staging 3D',
    shortLabel: 'Paysage 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Jardin, piscine, serre, home staging 3D & quantitatif.',
  },
  {
    id: 'cinema_events_pastry',
    label: 'Studio Scéno, Ciné & Pâtisserie 3D',
    shortLabel: 'Scéno & Cake 3D',
    category: '3d_vertical',
    is3dStudio: true,
    description: 'Plateau tournage 3D, scénographie événementielle & cake design 3D.',
  },
  {
    id: 'creative_studio',
    label: 'Studio Créatif, Audio & Vidéo',
    shortLabel: 'Studio Créatif',
    category: 'platform_studio',
    is3dStudio: false,
    description: 'Affiches, visuels, tournage vidéo, voix & direction artistique.',
  },
  {
    id: 'local_storefront',
    label: 'Vitrine Locale & Commandes WhatsAds',
    shortLabel: 'Vitrine Locale',
    category: 'commerce_vitrine',
    is3dStudio: false,
    description: 'Vitrine commerciale locale, catalogue WhatsApp, commandes [WA-XXXX] & boost.',
  },
  {
    id: 'seo_studio',
    label: 'Studio Audit Visibilité Web & SEO',
    shortLabel: 'Audit SEO',
    category: 'platform_studio',
    is3dStudio: false,
    description: 'Audit SEO technique, balisage Schema.org & mots-clés locaux.',
  },
  {
    id: 'dev_studio',
    label: 'Atelier Technique & Code',
    shortLabel: 'Atelier Code',
    category: 'platform_studio',
    is3dStudio: false,
    description: 'Correctifs techniques, architecture logicielle & déploiement.',
  },
  {
    id: 'tutor_pedagogical',
    label: 'Outils Répétiteur & Soutien Scolaire',
    shortLabel: 'Répétiteur',
    category: 'education',
    is3dStudio: false,
    description: 'Fiches de révision, explication socratique & suivi pédagogique.',
  },
  {
    id: 'teacher_assistant',
    label: 'Outils Enseignant & Gestion de Classe',
    shortLabel: 'Enseignant',
    category: 'education',
    is3dStudio: false,
    description: 'Préparation de cours, grilles d’évaluation & exercices.',
  },
];

export const ALL_ASSIGNABLE_WORKSHOP_IDS: AssignableWorkshopId[] =
  ALL_ASSIGNABLE_WORKSHOPS.map((w) => w.id);

export const DEFAULT_WORKSHOP_VISIBILITY: WorkshopVisibilityScope = {
  showInChatToolbar: true,
  showInSidebar: true,
  allowAgentSuggestion: true,
  minPlanTier: 'free',
};

export const DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX: WorkshopAttributionMatrix = {
  strictNoFreeTextGuessing: true,
  roleRules: {},
  departmentRules: {},
  orgExceptions: {},
  agentExceptions: {},
  updatedAt: new Date(0).toISOString(),
};

export const DEFAULT_STUDIO_PRICING_MATRIX: StudioPricingMatrix = {
  xofPerCreditRef: 100,
  eurRateXof: 655.957,
  usdRateXof: 605,
  studios: {
    fashion: {
      domain: 'fashion',
      label: 'Atelier Mode 3D, Pagne & Beauté',
      shortLabel: 'Mode 3D',
      enabled: true,
      tier0Label: 'Studio 3D + Patron SVG + Catalogue 10 800+ + Visagisme',
      tier1Label: 'Aperçu IA Éco (faible data)',
      tier1CostCredits: 0.5,
      tier2Label: 'Rendu Studio HD (sans filigrane)',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Haute couture, pagne 3D, coiffure, esthétique & mannequinat.',
    },
    btp_painting: {
      domain: 'btp_painting',
      label: 'Studio Architecte BTP 2D↔3D & Peintre 3D',
      shortLabel: 'BTP 3D & Peinture',
      enabled: true,
      tier0Label: 'Plan 2D↔3D multi-niveaux + Assets de base + Quantitatif ciment/fers',
      tier1Label: 'Extraction Plan / Prix Pays IA',
      tier1CostCredits: 0.5,
      tier2Label: 'Mode 3D Ultra-Réaliste / Simulation Peinture IA HD',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Architecture 2D→3D infinie, textures, lumières, BOM ciment/fers & arsenal peintre.',
    },
    repair_universal: {
      domain: 'repair_universal',
      label: 'Atelier Diagnostic & Réparation Universel',
      shortLabel: 'Dépannage & Diag',
      enabled: true,
      tier0Label: 'Codes OBD/Erreur + Calcul BTU/Solaire/Plomberie SVG',
      tier1Label: 'Diagnostic IA Éco',
      tier1CostCredits: 0.5,
      tier2Label: 'Rapport Expert & Schéma IA',
      tier2CostCredits: 1.5,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Auto/Moto toutes générations, frigo, clim, électronique, solaire & plomberie.',
    },
    medical_health: {
      domain: 'medical_health',
      label: 'Cabinet Santé, Dentaire & Optique 3D',
      shortLabel: 'Santé & 3D',
      enabled: true,
      tier0Label: 'Anatomie/Dentaire/Optique 3D + IMC + Planning ordonnance SVG + Pharmacie',
      tier1Label: 'Synthèse / Vulgarisation Éco IA',
      tier1CostCredits: 0.5,
      tier2Label: 'Compte-rendu structuré approfondi',
      tier2CostCredits: 1.5,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Visualiseur 3D pédagogique & organisation clinique (ne remplace pas un médecin).',
    },
    carpentry_metal: {
      domain: 'carpentry_metal',
      label: 'Studio Menuiserie, Cuisiniste & Ferronnerie 3D',
      shortLabel: 'Menuiserie 3D',
      enabled: true,
      tier0Label: 'Meuble/Cuisine/Portail 3D paramétrique + Éclaté + Feuille de débit',
      tier1Label: 'Optimisation Chutes & Devis IA Éco',
      tier1CostCredits: 0.5,
      tier2Label: 'Rendu Showroom Photoréaliste HD',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Menuisier, ébéniste, cuisiniste, charpentier, ferronnier & serrurier alu/PVC.',
    },
    jewelry_crafts: {
      domain: 'jewelry_crafts',
      label: 'Établi Joaillerie, Bijouterie & Maroquinerie 3D',
      shortLabel: 'Joaillerie 3D',
      enabled: true,
      tier0Label: 'Bijou/Sac PBR 3D 360° + Poids grammes alliages + Patron cuir',
      tier1Label: 'Variantes Gravure / Pierre IA Éco',
      tier1CostCredits: 0.5,
      tier2Label: 'Rendu Studio Luxe Photoréaliste HD',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Bijoutier, joaillier, orfèvre, sertisseur, maroquinier & cordonnier.',
    },
    packaging_print: {
      domain: 'packaging_print',
      label: 'Studio Mockup Packaging 3D, Print & Enseignes',
      shortLabel: 'Packaging 3D',
      enabled: true,
      tier0Label: 'Boîte/Flacon/Sachet/Enseigne 3D + Plaquage Logo + Gabarit SVG',
      tier1Label: 'Variantes Graphiques Éco IA',
      tier1CostCredits: 0.5,
      tier2Label: 'Rendu Campagne Studio HD',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Designer packaging, imprimeur, sérigraphe & enseigniste.',
    },
    landscape_staging: {
      domain: 'landscape_staging',
      label: 'Studio Paysage, Jardin, Piscine & Home Staging 3D',
      shortLabel: 'Paysage & Staging 3D',
      enabled: true,
      tier0Label: 'Scène Jardin/Piscine/Serre/Staging 3D + Ensoleillement + Quantitatif',
      tier1Label: 'Conseil Botanique / Immobilier IA Éco',
      tier1CostCredits: 0.5,
      tier2Label: 'Transformation Photo Avant/Après HD',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Paysagiste, jardinier, agronome, agent immobilier & home stager.',
    },
    cinema_events_pastry: {
      domain: 'cinema_events_pastry',
      label: 'Studio Scénographie, Plateau Ciné & Pâtisserie 3D',
      shortLabel: 'Scéno & Cake 3D',
      enabled: true,
      tier0Label: 'Previs Plateau/Salle 3D + Cake Builder Multi-Étages 3D + Quantitatif',
      tier1Label: 'Synopsis Visuel / Recette Éco IA',
      tier1CostCredits: 0.5,
      tier2Label: 'Moodboard Photoréaliste HD',
      tier2CostCredits: 2,
      promoDiscountPercent: 0,
      promoLabel: '',
      description: 'Réalisateur, chef opérateur, scénographe, événementiel & cake designer.',
    },
  },
  btpFeatures: { ...DEFAULT_BTP_FEATURE_PRICING },
  btpAssetOverrides: {},
  microPacks: [
    {
      id: 'micro-essai-500',
      label: 'Pack Essai Atelier',
      priceXof: 500,
      priceEur: 0.8,
      priceUsd: 0.85,
      credits: 5,
      highlight: '10 analyses/aperçus Éco ou 2 rendus HD + outils gratuits illimités',
      isActive: true,
      domains: [...ALL_STUDIO_DOMAINS],
    },
    {
      id: 'micro-semaine-1000',
      label: 'Pack Semaine Pro',
      priceXof: 1000,
      priceEur: 1.5,
      priceUsd: 1.65,
      credits: 12,
      highlight: '24 aperçus/diagnostics Éco ou 6 rendus HD + devis illimités',
      isActive: true,
      domains: [...ALL_STUDIO_DOMAINS],
    },
    {
      id: 'micro-chantier-2500',
      label: 'Pack Chantier / Cérémonie',
      priceXof: 2500,
      priceEur: 3.8,
      priceUsd: 4.15,
      credits: 35,
      highlight: '70 aperçus/diagnostics Éco ou 17 rendus HD pour gros projets',
      isActive: true,
      domains: [...ALL_STUDIO_DOMAINS],
    },
  ],
  workshopAttribution: {
    ...DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
    roleRules: {},
    departmentRules: {},
    orgExceptions: {},
    agentExceptions: {},
  },
  updatedAt: new Date(0).toISOString(),
};

export function computeEffectiveTierCost(
  studio: StudioTierPricing,
  tier: 'tier1' | 'tier2',
): number {
  const base = tier === 'tier1' ? studio.tier1CostCredits : studio.tier2CostCredits;
  const disc = Math.max(0, Math.min(80, Number(studio.promoDiscountPercent || 0)));
  const finalCost = base * (1 - disc / 100);
  return Math.max(0, Math.round(finalCost * 100) / 100);
}

export function computeEffectiveBtpFeatureCost(
  matrix: StudioPricingMatrix,
  feature: BtpFeatureKey,
): number {
  const base = Number(matrix.btpFeatures?.[feature] ?? DEFAULT_BTP_FEATURE_PRICING[feature] ?? 0);
  const disc = Math.max(0, Math.min(80, Number(matrix.studios?.btp_painting?.promoDiscountPercent || 0)));
  const finalCost = base * (1 - disc / 100);
  return Math.max(0, Math.round(finalCost * 100) / 100);
}

export function resolveEffectiveAssetTier(
  item: Pick<BtpAssetCatalogItem, 'id' | 'tierCategory'>,
  matrix: StudioPricingMatrix,
): 'free' | 'interior_pack' | 'premium_exterior' {
  const override = matrix.btpAssetOverrides?.[item.id];
  if (override === 'free' || override === 'interior_pack' || override === 'premium_exterior') {
    return override;
  }
  return item.tierCategory;
}

export function estimateTierXof(
  matrix: StudioPricingMatrix,
  domain: StudioDomainId,
  tier: 'tier1' | 'tier2',
): number {
  const studio = matrix.studios[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
  const cost = computeEffectiveTierCost(studio, tier);
  return Math.round(cost * Math.max(1, Number(matrix.xofPerCreditRef || 100)));
}

export function convertXofWithMatrix(
  priceXof: number,
  currency: 'XOF' | 'EUR' | 'USD',
  matrix: StudioPricingMatrix = DEFAULT_STUDIO_PRICING_MATRIX,
): number {
  if (currency === 'EUR') return Math.max(0.5, Math.round((priceXof / (matrix.eurRateXof || 655.957)) * 100) / 100);
  if (currency === 'USD') return Math.max(0.5, Math.round((priceXof / (matrix.usdRateXof || 605)) * 100) / 100);
  return Math.round(priceXof);
}

export function formatStudioCurrency(
  priceXof: number,
  currency: 'XOF' | 'EUR' | 'USD',
  matrix: StudioPricingMatrix = DEFAULT_STUDIO_PRICING_MATRIX,
  pack?: Partial<StudioMicroPack>,
): string {
  if (currency === 'EUR') {
    const val = pack?.priceEur && pack.priceEur > 0 ? pack.priceEur : convertXofWithMatrix(priceXof, 'EUR', matrix);
    return `${val.toFixed(2).replace('.', ',')} €`;
  }
  if (currency === 'USD') {
    const val = pack?.priceUsd && pack.priceUsd > 0 ? pack.priceUsd : convertXofWithMatrix(priceXof, 'USD', matrix);
    return `$${val.toFixed(2)}`;
  }
  return `${Math.round(priceXof).toLocaleString('fr-FR')} FCFA`;
}

export function normalizeAttributionKey(raw: string | null | undefined): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const PLAN_TIER_ORDER: Record<WorkshopPlanTier, number> = {
  free: 0,
  starter: 1,
  pro: 2,
  business: 3,
  business_plus: 4,
  enterprise: 5,
};

export function planMeetsMinTier(
  currentTier: string | null | undefined,
  minTier: WorkshopPlanTier | undefined,
): boolean {
  if (!minTier || minTier === 'free') return true;
  const cur = PLAN_TIER_ORDER[(currentTier || 'free') as WorkshopPlanTier] ?? 0;
  const req = PLAN_TIER_ORDER[minTier] ?? 0;
  return cur >= req;
}

// Roles whose nature is academic, administrative, legal, HR, or financial:
// never auto-guess a 3D vertical studio unless explicitly assigned by Admin.
const NON_3D_EXCLUDED_ROLE_RE =
  /\b(repetiteur|tutrice|tuteur|\btutor\b|professeur|enseignant|\bteacher\b|formateur|pedagog|soutien.?scolaire|comptable|expert.?comptable|auditeur|tresorier|fiscaliste|juriste|avocat|notaire|ressources.?humaines|\brh\b|recruteur|assistant.?administratif|secretaire|adjoint.?administratif)\b/i;

function matchAllStudioDomainsOnText(hay: string): StudioDomainId[] {
  const matched: StudioDomainId[] = [];
  if (/(bijout|joaill|orfevr|sertiss|maroquin|cordonn|alliance|diamant)/.test(hay)) {
    matched.push('jewelry_crafts');
  }
  if (/(menuis|ebenis|cuisinist|ferronn|serrurier|metallier|charpent)/.test(hay)) {
    matched.push('carpentry_metal');
  }
  if (/(packag|imprim|serigraph|enseigniste|dieline|mockup.?3d|infograph)/.test(hay)) {
    matched.push('packaging_print');
  }
  if (/(paysag|jardin|piscine|home.?stag|immobil|agronom|serre|arrosage)/.test(hay)) {
    matched.push('landscape_staging');
  }
  if (/(cake.?design|patiss|piece.?mont|scenograph|realisat|tournage|chef.?operat|evenement|wedding.?styl)/.test(hay)) {
    matched.push('cinema_events_pastry');
  }
  if (
    /(coutur|stylis|pagne|mode.?3d|haute.?couture|pret.?a.?porter|fashion|esthet|coiff|beaute|visag|mannequin|compcard|modelist|broder|tailleur|barbier|ongl|makeup|maquill)/.test(
      hay,
    )
  ) {
    matched.push('fashion');
  }
  if (
    /(peint|\bbtp\b|batiment|macon|carrel|architect|chantier|soudur|enduit|faux.?plafond|\bbim\b|projeteur|genie.?civil|geometre|conducteur.?de.?travaux|ravalement|etanche|ferraill|couvreur|marbrier)/.test(
      hay,
    )
  ) {
    matched.push('btp_painting');
  }
  if (
    /(medic|medec|\bsante\b|clinique|hopital|pharmac|infirm|sage.?femm|maternit|denta|\bkine\b|kinesith|\boptic|optique|lunet|laborat|\blabo\b|pediat|nutrition|docteur|prothesiste)/.test(
      hay,
    )
  ) {
    matched.push('medical_health');
  }
  if (
    /(depann|repar|mecani|\bauto\b|automobile|voiture|\bmoto\b|\bmotos\b|frigo|congel|climat|\bfroid\b|electromenag|electron|\bsmartphone|\bordinateur|onduleur|solaire|plomb|sanitair|electricien|garag|carross)/.test(
      hay,
    )
  ) {
    matched.push('repair_universal');
  }
  return matched;
}

export function detectAllAutoStudioDomainsForAgent(
  agent: { professionId?: string | null; roleTitle?: string; department?: string; missionSummary?: string } | null | undefined,
): StudioDomainId[] {
  if (!agent) return [];
  const normalize = (val: string) =>
    val.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // Strictly match on job identity (professionId + roleTitle + department) — never free-text missionSummary
  const primary = normalize(`${agent.professionId || ''} ${agent.roleTitle || ''} ${agent.department || ''}`);
  if (!primary) return [];

  if (NON_3D_EXCLUDED_ROLE_RE.test(primary)) {
    return [];
  }

  return matchAllStudioDomainsOnText(primary);
}

export function detectStudioDomainFromAgent(
  agent: { professionId?: string | null; roleTitle?: string; department?: string; missionSummary?: string } | null | undefined,
): StudioDomainId | null {
  return detectAllAutoStudioDomainsForAgent(agent)[0] || null;
}

export function detectAllAutoWorkshopsForAgent(
  agent: { professionId?: string | null; roleTitle?: string; department?: string; missionSummary?: string } | null | undefined,
): AssignableWorkshopId[] {
  if (!agent) return [];
  const normalize = (val: string) =>
    val.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hay = normalize(`${agent.professionId || ''} ${agent.roleTitle || ''} ${agent.department || ''}`);
  if (!hay) return [];

  const set = new Set<AssignableWorkshopId>(detectAllAutoStudioDomainsForAgent(agent));

  if (/(repetiteur|tutrice|\btutor\b|soutien.?scolaire|aide.?aux.?devoirs)/.test(hay)) {
    set.add('tutor_pedagogical');
  }
  if (/(enseignant|professeur|\bteacher\b|gestion.?de.?classe|formateur)/.test(hay)) {
    set.add('teacher_assistant');
  }
  if (
    /(tournage|realisat|monteur|videaste|graphiste|designer|studio.?creatif|audiovisuel|cinema|community.?manager|social.?media|photographe|ingenieur.?son|sound.?designer|directeur.?artistique|coutur|stylis|bijou|maroquin|packag|imprim)/.test(
      hay,
    )
  ) {
    set.add('creative_studio');
  }
  if (/(\bseo\b|referencement|visibilite.?web|acquisition.?web)/.test(hay)) {
    set.add('seo_studio');
  }
  if (
    /(developpeur|\bdeveloper\b|ingenieur.?logiciel|\bsoftware\b|webmaster|\bdevops\b|fullstack|full.?stack|frontend|backend|architecte.?cloud)/.test(
      hay,
    )
  ) {
    set.add('dev_studio');
  }
  if (
    !NON_3D_EXCLUDED_ROLE_RE.test(hay) &&
    /(chasseur|revenue.?hunter|commercial|vente|\bsales\b|marketing|growth|community|publicit|\bads\b|whatsads|communication|e.?commerce|boutique|magasin|artisan|patiss|coutur|coiff|esth|beaute|bijout|menuis|restaurant|traiteur|business.?develop)/.test(
      hay,
    )
  ) {
    set.add('local_storefront');
  }

  return Array.from(set);
}

export interface ResolvedAgentWorkshopsResult {
  workshops: AssignableWorkshopId[];
  studioDomains: StudioDomainId[];
  visibility: WorkshopVisibilityScope;
  source: 'agent_exception' | 'org_exception' | 'role_rule' | 'department_rule' | 'auto';
  mode: WorkshopAssignmentMode;
  lockedByPlan: boolean;
}

export function normalizeWorkshopAttributionMatrix(
  raw: any,
  fallback: WorkshopAttributionMatrix = DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
): WorkshopAttributionMatrix {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
      ...fallback,
      roleRules: { ...(fallback.roleRules || {}) },
      departmentRules: { ...(fallback.departmentRules || {}) },
      orgExceptions: { ...(fallback.orgExceptions || {}) },
      agentExceptions: { ...(fallback.agentExceptions || {}) },
    };
  }
  const sanitizeVisibility = (v: any): WorkshopVisibilityScope => ({
    showInChatToolbar: v?.showInChatToolbar !== false,
    showInSidebar: v?.showInSidebar !== false,
    allowAgentSuggestion: v?.allowAgentSuggestion !== false,
    minPlanTier:
      v?.minPlanTier && v.minPlanTier in PLAN_TIER_ORDER
        ? (v.minPlanTier as WorkshopPlanTier)
        : 'free',
  });
  const sanitizeWorkshops = (arr: any): AssignableWorkshopId[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr.filter((id: any): id is AssignableWorkshopId =>
              ALL_ASSIGNABLE_WORKSHOP_IDS.includes(id),
            ),
          ),
        )
      : [];
  const sanitizeMode = (m: any): WorkshopAssignmentMode =>
    m === 'custom' || m === 'none' ? m : 'auto';

  const roleRules: Record<string, WorkshopRoleRule> = {};
  if (raw.roleRules && typeof raw.roleRules === 'object') {
    for (const [k, val] of Object.entries(raw.roleRules)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as any;
      const key = normalizeAttributionKey(v.roleKey || k);
      if (!key) continue;
      roleRules[key] = {
        roleKey: key,
        roleLabel: typeof v.roleLabel === 'string' ? v.roleLabel.slice(0, 120) : undefined,
        department: typeof v.department === 'string' ? v.department.slice(0, 120) : undefined,
        mode: sanitizeMode(v.mode),
        workshops: sanitizeWorkshops(v.workshops),
        visibility: sanitizeVisibility(v.visibility),
        updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : undefined,
      };
    }
  }

  const departmentRules: Record<string, WorkshopDepartmentRule> = {};
  if (raw.departmentRules && typeof raw.departmentRules === 'object') {
    for (const [k, val] of Object.entries(raw.departmentRules)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as any;
      const key = normalizeAttributionKey(v.departmentKey || k);
      if (!key) continue;
      departmentRules[key] = {
        departmentKey: key,
        departmentLabel:
          typeof v.departmentLabel === 'string' ? v.departmentLabel.slice(0, 120) : undefined,
        mode: sanitizeMode(v.mode),
        workshops: sanitizeWorkshops(v.workshops),
        visibility: sanitizeVisibility(v.visibility),
        updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : undefined,
      };
    }
  }

  const orgExceptions: Record<string, WorkshopOrgException> = {};
  if (raw.orgExceptions && typeof raw.orgExceptions === 'object') {
    for (const [k, val] of Object.entries(raw.orgExceptions)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as any;
      const orgId = String(v.organizationId || k || '').trim().slice(0, 80);
      if (!orgId) continue;
      orgExceptions[orgId] = {
        organizationId: orgId,
        organizationName:
          typeof v.organizationName === 'string' ? v.organizationName.slice(0, 120) : undefined,
        mode: sanitizeMode(v.mode),
        workshops: sanitizeWorkshops(v.workshops),
        visibility: sanitizeVisibility(v.visibility),
        note: typeof v.note === 'string' ? v.note.slice(0, 200) : undefined,
        updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : undefined,
      };
    }
  }

  const agentExceptions: Record<string, WorkshopAgentException> = {};
  if (raw.agentExceptions && typeof raw.agentExceptions === 'object') {
    for (const [k, val] of Object.entries(raw.agentExceptions)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as any;
      const agentId = String(v.agentId || k || '').trim().slice(0, 80);
      if (!agentId) continue;
      agentExceptions[agentId] = {
        agentId,
        agentName: typeof v.agentName === 'string' ? v.agentName.slice(0, 120) : undefined,
        organizationId:
          typeof v.organizationId === 'string' ? v.organizationId.slice(0, 80) : undefined,
        mode: sanitizeMode(v.mode),
        workshops: sanitizeWorkshops(v.workshops),
        visibility: sanitizeVisibility(v.visibility),
        note: typeof v.note === 'string' ? v.note.slice(0, 200) : undefined,
        updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : undefined,
      };
    }
  }

  return {
    strictNoFreeTextGuessing: raw.strictNoFreeTextGuessing !== false,
    roleRules,
    departmentRules,
    orgExceptions,
    agentExceptions,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function resolveAgentWorkshops(
  agent:
    | {
        id?: string;
        professionId?: string | null;
        roleTitle?: string;
        department?: string;
        missionSummary?: string;
      }
    | null
    | undefined,
  matrixOrPricing?: StudioPricingMatrix | WorkshopAttributionMatrix | null,
  options?: { organizationId?: string | null; planTier?: string | null },
): ResolvedAgentWorkshopsResult {
  const emptyResult: ResolvedAgentWorkshopsResult = {
    workshops: [],
    studioDomains: [],
    visibility: { ...DEFAULT_WORKSHOP_VISIBILITY },
    source: 'auto',
    mode: 'auto',
    lockedByPlan: false,
  };
  if (!agent) return emptyResult;

  const attribution: WorkshopAttributionMatrix = matrixOrPricing
    ? 'workshopAttribution' in matrixOrPricing
      ? matrixOrPricing.workshopAttribution || DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX
      : 'roleRules' in matrixOrPricing
        ? (matrixOrPricing as WorkshopAttributionMatrix)
        : DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX
    : DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX;

  const studioEnabledMap =
    matrixOrPricing && 'studios' in matrixOrPricing ? matrixOrPricing.studios : null;

  const applyRule = (
    rule: { mode: WorkshopAssignmentMode; workshops: AssignableWorkshopId[]; visibility: WorkshopVisibilityScope },
    source: ResolvedAgentWorkshopsResult['source'],
  ): ResolvedAgentWorkshopsResult => {
    const vis = { ...DEFAULT_WORKSHOP_VISIBILITY, ...(rule.visibility || {}) };
    const lockedByPlan = !planMeetsMinTier(options?.planTier, vis.minPlanTier);
    if (rule.mode === 'none' || lockedByPlan) {
      return {
        workshops: [],
        studioDomains: [],
        visibility: vis,
        source,
        mode: rule.mode,
        lockedByPlan,
      };
    }
    const rawList =
      rule.mode === 'custom'
        ? rule.workshops
        : detectAllAutoWorkshopsForAgent(agent);
    const filtered = rawList.filter((id) => {
      if (studioEnabledMap && (ALL_STUDIO_DOMAINS as string[]).includes(id)) {
        const st = studioEnabledMap[id as StudioDomainId];
        if (st && st.enabled === false) return false;
      }
      return true;
    });
    return {
      workshops: Array.from(new Set(filtered)),
      studioDomains: filtered.filter((id): id is StudioDomainId =>
        (ALL_STUDIO_DOMAINS as string[]).includes(id),
      ),
      visibility: vis,
      source,
      mode: rule.mode,
      lockedByPlan: false,
    };
  };

  // 1. Agent-specific exception
  if (agent.id && attribution.agentExceptions?.[agent.id]) {
    const ex = attribution.agentExceptions[agent.id];
    if (ex.mode !== 'auto') {
      return applyRule(ex, 'agent_exception');
    }
  }

  // 2. Organization-specific exception
  if (options?.organizationId && attribution.orgExceptions?.[options.organizationId]) {
    const orgEx = attribution.orgExceptions[options.organizationId];
    if (orgEx.mode !== 'auto') {
      return applyRule(orgEx, 'org_exception');
    }
  }

  // 3. Explicit role rule (by professionId or roleTitle)
  const roleKeys = [
    normalizeAttributionKey(agent.professionId),
    normalizeAttributionKey(agent.roleTitle),
  ].filter(Boolean);
  for (const rk of roleKeys) {
    if (attribution.roleRules?.[rk]) {
      const rr = attribution.roleRules[rk];
      if (rr.mode !== 'auto') {
        return applyRule(rr, 'role_rule');
      }
      // If mode === 'auto' but visibility was customized
      const autoRes = applyRule(
        { mode: 'auto', workshops: [], visibility: rr.visibility },
        'role_rule',
      );
      return autoRes;
    }
  }

  // 4. Department rule
  const deptKey = normalizeAttributionKey(agent.department);
  if (deptKey && attribution.departmentRules?.[deptKey]) {
    const dr = attribution.departmentRules[deptKey];
    if (dr.mode !== 'auto') {
      return applyRule(dr, 'department_rule');
    }
    return applyRule({ mode: 'auto', workshops: [], visibility: dr.visibility }, 'department_rule');
  }

  // 5. Smart automatic mapping
  return applyRule(
    { mode: 'auto', workshops: [], visibility: DEFAULT_WORKSHOP_VISIBILITY },
    'auto',
  );
}

export function getStudioDomainsForParticipants(
  participants: Array<
    {
      id?: string;
      professionId?: string | null;
      roleTitle?: string;
      department?: string;
      missionSummary?: string;
    } | null | undefined
  >,
  matrixOrPricing?: StudioPricingMatrix | WorkshopAttributionMatrix | null,
  options?: { organizationId?: string | null; planTier?: string | null; surface?: 'chat' | 'sidebar' },
): StudioDomainId[] {
  const seen = new Set<StudioDomainId>();
  for (const agent of participants) {
    if (!agent) continue;
    const res = resolveAgentWorkshops(agent, matrixOrPricing, options);
    if (options?.surface === 'chat' && !res.visibility.showInChatToolbar) continue;
    if (options?.surface === 'sidebar' && !res.visibility.showInSidebar) continue;
    for (const d of res.studioDomains) seen.add(d);
  }
  return Array.from(seen);
}

export function getAssignableWorkshopsForParticipants(
  participants: Array<
    {
      id?: string;
      professionId?: string | null;
      roleTitle?: string;
      department?: string;
      missionSummary?: string;
    } | null | undefined
  >,
  matrixOrPricing?: StudioPricingMatrix | WorkshopAttributionMatrix | null,
  options?: {
    organizationId?: string | null;
    planTier?: string | null;
    surface?: 'chat' | 'sidebar' | 'suggestion';
  },
): AssignableWorkshopId[] {
  const seen = new Set<AssignableWorkshopId>();
  for (const agent of participants) {
    if (!agent) continue;
    const res = resolveAgentWorkshops(agent, matrixOrPricing, options);
    if (options?.surface === 'chat' && !res.visibility.showInChatToolbar) continue;
    if (options?.surface === 'sidebar' && !res.visibility.showInSidebar) continue;
    if (options?.surface === 'suggestion' && !res.visibility.allowAgentSuggestion) continue;
    for (const w of res.workshops) seen.add(w);
  }
  return Array.from(seen);
}

// ============================================================================
// ARSENAL 1 — BÂTIMENT, PEINTURE, CARRELAGE & BTP
// ============================================================================

export interface BtpPaintSwatch {
  id: string;
  label: string;
  family: 'neutre' | 'terre_afrique' | 'mineral' | 'accent';
  hex: string;
  finish: 'mat' | 'satin' | 'velours' | 'enduit';
  coverageM2PerL: number;
}

export const BTP_PAINT_SWATCHES: BtpPaintSwatch[] = [
  { id: 'ivoire-chaud', label: 'Ivoire Cotonou', family: 'neutre', hex: '#F3EFE6', finish: 'velours', coverageM2PerL: 10 },
  { id: 'lin-naturel', label: 'Lin Naturel', family: 'neutre', hex: '#DDD5C5', finish: 'mat', coverageM2PerL: 10 },
  { id: 'gris-beton', label: 'Gris Béton Doux', family: 'mineral', hex: '#9BA1A6', finish: 'enduit', coverageM2PerL: 7 },
  { id: 'terre-abomey', label: 'Terre d’Abomey', family: 'terre_afrique', hex: '#B45D3A', finish: 'mat', coverageM2PerL: 9 },
  { id: 'ocre-dore', label: 'Ocre Doré', family: 'terre_afrique', hex: '#D49A45', finish: 'satin', coverageM2PerL: 10 },
  { id: 'sable-ouidah', label: 'Sable d’Ouidah', family: 'terre_afrique', hex: '#CBB18D', finish: 'velours', coverageM2PerL: 10 },
  { id: 'vert-sauge', label: 'Vert Sauge Tropical', family: 'accent', hex: '#6E8875', finish: 'velours', coverageM2PerL: 10 },
  { id: 'bleu-lagune', label: 'Bleu Lagune', family: 'accent', hex: '#2F637F', finish: 'satin', coverageM2PerL: 10 },
  { id: 'indigo-nuit', label: 'Indigo Profond', family: 'accent', hex: '#23304A', finish: 'mat', coverageM2PerL: 9 },
  { id: 'anthracite-fac', label: 'Anthracite Façade', family: 'mineral', hex: '#3A3D42', finish: 'enduit', coverageM2PerL: 7 },
];

export type BtpWorkType = 'peinture' | 'carrelage' | 'enduit_facade' | 'faux_plafond';

export interface BtpTakeoffInput {
  workType: BtpWorkType;
  lengthM: number;
  widthOrHeightM: number;
  wallCount: number;
  openingsAreaM2: number; // portes + fenêtres
  coats: number; // 1, 2, 3
  wastePercent: number; // 5..20
  tileWidthCm: number;
  tileHeightCm: number;
  coverageM2PerL: number;
  unitMaterialPriceXof: number; // prix pot 15L ou carton carreaux ou sac enduit
  laborPricePerM2Xof: number;
}

export interface BtpTakeoffResult {
  grossAreaM2: number;
  netAreaM2: number;
  effectiveAreaM2: number;
  primaryQty: number;
  primaryUnitLabel: string;
  secondaryItems: Array<{ label: string; qty: number; unit: string }>;
  materialCostXof: number;
  laborCostXof: number;
  totalQuoteXof: number;
  recommendedDepositXof: number;
  tip: string;
}

export function calculateBtpTakeoff(input: BtpTakeoffInput): BtpTakeoffResult {
  const l = Math.max(0.5, Number(input.lengthM || 0));
  const wh = Math.max(0.5, Number(input.widthOrHeightM || 0));
  const count = Math.max(1, Math.round(Number(input.wallCount || 1)));
  const openings = Math.max(0, Number(input.openingsAreaM2 || 0));
  const waste = Math.max(0, Math.min(35, Number(input.wastePercent || 10)));
  const coats = Math.max(1, Math.min(4, Math.round(Number(input.coats || 2))));

  const grossAreaM2 = Math.round(l * wh * count * 100) / 100;
  const netAreaM2 = Math.max(0.5, Math.round((grossAreaM2 - openings) * 100) / 100);
  const effectiveAreaM2 = Math.round(netAreaM2 * (1 + waste / 100) * 100) / 100;

  let primaryQty = 0;
  let primaryUnitLabel = '';
  const secondaryItems: Array<{ label: string; qty: number; unit: string }> = [];
  let tip = '';

  if (input.workType === 'peinture') {
    const cov = Math.max(4, Number(input.coverageM2PerL || 10));
    const liters = Math.ceil((effectiveAreaM2 * coats) / cov);
    primaryQty = Math.max(1, Math.ceil(liters / 15));
    primaryUnitLabel = `pot(s) de 15L (${liters} L au total)`;
    secondaryItems.push(
      { label: 'Sous-couche / Impression', qty: Math.max(1, Math.ceil(effectiveAreaM2 / 12)), unit: 'L' },
      { label: 'Ruban de masquage + bâches', qty: Math.max(1, Math.ceil(netAreaM2 / 18)), unit: 'lot(s)' },
      { label: 'Rouleaux anti-goutte & pinceaux', qty: Math.max(1, Math.ceil(count / 2)), unit: 'kit(s)' },
    );
    tip = `Prévoir ${coats} couche(s) et laisser sécher 4h minimum (ventiler en saison humide).`;
  } else if (input.workType === 'carrelage') {
    const tileM2 = Math.max(0.01, (Math.max(10, input.tileWidthCm) * Math.max(10, input.tileHeightCm)) / 10000);
    const totalTiles = Math.ceil(effectiveAreaM2 / tileM2);
    const cartonM2 = 1.44;
    primaryQty = Math.max(1, Math.ceil(effectiveAreaM2 / cartonM2));
    primaryUnitLabel = `carton(s) (~${totalTiles} carreaux ${input.tileWidthCm}×${input.tileHeightCm} cm)`;
    secondaryItems.push(
      { label: 'Mortier-colle (sacs 25 kg)', qty: Math.max(1, Math.ceil(effectiveAreaM2 / 4.5)), unit: 'sac(s)' },
      { label: 'Joint poudre assorti', qty: Math.max(1, Math.ceil(effectiveAreaM2 / 10)), unit: 'kg' },
      { label: 'Croisillons autonivelants', qty: Math.max(1, Math.ceil(totalTiles / 40)), unit: 'sachet(s)' },
    );
    tip = `La marge de coupe de ${waste}% évite les différences de bain/teinte en cas de rachat.`;
  } else if (input.workType === 'enduit_facade') {
    primaryQty = Math.max(1, Math.ceil((effectiveAreaM2 * coats) / 8));
    primaryUnitLabel = 'sac(s) enduit 25 kg';
    secondaryItems.push(
      { label: 'Fixateur / Hydrofuge façade', qty: Math.max(1, Math.ceil(effectiveAreaM2 / 6)), unit: 'L' },
      { label: 'Treillis d’armature fissures', qty: Math.max(1, Math.ceil(netAreaM2 / 25)), unit: 'rouleau(x)' },
    );
    tip = 'Appliquer un hydrofuge résistant aux pluies tropicales et UV sur les murs exposés.';
  } else {
    primaryQty = Math.max(1, Math.ceil(effectiveAreaM2 / 2.88)); // plaque BA13 1.2x2.4
    primaryUnitLabel = 'plaque(s) plâtre/PVC';
    secondaryItems.push(
      { label: 'Rails & montants métalliques', qty: Math.max(2, Math.ceil(effectiveAreaM2 * 0.9)), unit: 'ml' },
      { label: 'Suspentes & vis', qty: Math.max(1, Math.ceil(effectiveAreaM2 / 10)), unit: 'boîte(s)' },
      { label: 'Bande à joint & enduit', qty: Math.max(1, Math.ceil(effectiveAreaM2 / 15)), unit: 'lot(s)' },
    );
    tip = 'Prévoir les réservations pour spots LED, climatisation et trappe de visite.';
  }

  const unitPrice = Math.max(0, Number(input.unitMaterialPriceXof || 0));
  const laborRate = Math.max(0, Number(input.laborPricePerM2Xof || 0));
  const materialCostXof = Math.round(primaryQty * unitPrice);
  const laborCostXof = Math.round(netAreaM2 * laborRate);
  const totalQuoteXof = materialCostXof + laborCostXof;
  const recommendedDepositXof = Math.round(totalQuoteXof * 0.4);

  return {
    grossAreaM2,
    netAreaM2,
    effectiveAreaM2,
    primaryQty,
    primaryUnitLabel,
    secondaryItems,
    materialCostXof,
    laborCostXof,
    totalQuoteXof,
    recommendedDepositXof,
    tip,
  };
}

export function buildBtpCalepinageSvg(params: {
  title: string;
  lengthM: number;
  widthOrHeightM: number;
  workType: BtpWorkType;
  tileWidthCm: number;
  tileHeightCm: number;
  accentHex: string;
  watermark?: string;
  takeoff: BtpTakeoffResult;
}): string {
  const esc = (s: string) =>
    String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const W = 720;
  const H = 440;
  const padL = 56;
  const padT = 82;
  const maxDrawW = 420;
  const maxDrawH = 260;
  const ratio = Math.max(0.25, Math.min(4, params.lengthM / Math.max(0.5, params.widthOrHeightM)));
  const drawW = ratio >= 1 ? maxDrawW : maxDrawH * ratio;
  const drawH = ratio >= 1 ? Math.min(maxDrawH, maxDrawW / ratio) : maxDrawH;

  let gridSvg = '';
  if (params.workType === 'carrelage' || params.workType === 'faux_plafond') {
    const cellM = params.workType === 'carrelage' ? Math.max(0.15, params.tileWidthCm / 100) : 0.6;
    const cellHM = params.workType === 'carrelage' ? Math.max(0.15, params.tileHeightCm / 100) : 0.6;
    const cols = Math.min(28, Math.ceil(params.lengthM / cellM));
    const rows = Math.min(20, Math.ceil(params.widthOrHeightM / cellHM));
    const cw = drawW / Math.max(1, cols);
    const ch = drawH / Math.max(1, rows);
    for (let c = 1; c < cols; c++) {
      gridSvg += `<line x1="${padL + c * cw}" y1="${padT}" x2="${padL + c * cw}" y2="${padT + drawH}" stroke="#64748b" stroke-width="0.6" opacity="0.55"/>`;
    }
    for (let r = 1; r < rows; r++) {
      gridSvg += `<line x1="${padL}" y1="${padT + r * ch}" x2="${padL + drawW}" y2="${padT + r * ch}" stroke="#64748b" stroke-width="0.6" opacity="0.55"/>`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#f8fafc"/>
  <rect x="16" y="16" width="${W - 32}" height="${H - 32}" rx="14" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="36" y="48" font-family="system-ui,sans-serif" font-size="16" font-weight="700" fill="#0f172a">${esc(params.title)}</text>
  <text x="36" y="66" font-family="system-ui,sans-serif" font-size="11" fill="#475569">Fiche technique chantier · ${params.takeoff.netAreaM2} m² nets (${params.takeoff.effectiveAreaM2} m² avec marge)</text>
  <rect x="${padL}" y="${padT}" width="${drawW}" height="${drawH}" fill="${esc(params.accentHex)}" fill-opacity="0.28" stroke="#0f172a" stroke-width="1.6"/>
  ${gridSvg}
  <text x="${padL + drawW / 2}" y="${padT + drawH + 22}" text-anchor="middle" font-family="monospace" font-size="11" fill="#0f172a">${params.lengthM.toFixed(2)} m</text>
  <text x="${padL - 18}" y="${padT + drawH / 2}" text-anchor="middle" font-family="monospace" font-size="11" fill="#0f172a" transform="rotate(-90 ${padL - 18} ${padT + drawH / 2})">${params.widthOrHeightM.toFixed(2)} m</text>
  <g transform="translate(500, 92)">
    <rect width="184" height="240" rx="10" fill="#f1f5f9" stroke="#e2e8f0"/>
    <text x="14" y="24" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#0f172a">Besoin estimé</text>
    <text x="14" y="46" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#0369a1">${params.takeoff.primaryQty} ${esc(params.takeoff.primaryUnitLabel.slice(0, 22))}</text>
    ${params.takeoff.secondaryItems
      .map(
        (it, i) =>
          `<text x="14" y="${74 + i * 24}" font-family="system-ui,sans-serif" font-size="10.5" fill="#334155">• ${esc(it.label.slice(0, 24))}: ${it.qty} ${esc(it.unit)}</text>`,
      )
      .join('')}
    <line x1="14" y1="158" x2="170" y2="158" stroke="#cbd5e1"/>
    <text x="14" y="180" font-family="system-ui,sans-serif" font-size="10.5" fill="#475569">Total estimé</text>
    <text x="14" y="200" font-family="monospace" font-size="14" font-weight="700" fill="#0f172a">${params.takeoff.totalQuoteXof.toLocaleString('fr-FR')} FCFA</text>
    <text x="14" y="220" font-family="system-ui,sans-serif" font-size="10" fill="#047857">Acompte 40% : ${params.takeoff.recommendedDepositXof.toLocaleString('fr-FR')} FCFA</text>
  </g>
  ${params.watermark ? `<text x="36" y="${H - 30}" font-family="monospace" font-size="10" fill="#94a3b8">© ${esc(params.watermark)} · Maquette protégée</text>` : ''}
</svg>`;
}

export interface BtpSiteRecord {
  id: string;
  title: string;
  clientName: string;
  clientPhone: string;
  workType: BtpWorkType;
  swatchId: string;
  netAreaM2: number;
  totalQuoteXof: number;
  depositXof: number;
  status: 'devis' | 'en_cours' | 'termine';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// ARSENAL 2 — DÉPANNAGE & RÉPARATION UNIVERSEL
// (Auto, Moto, Froid/Clim/Frigo, Électronique/Solaire, Plomberie)
// ============================================================================

export type RepairCategoryId = 'auto' | 'moto' | 'cold_hvac' | 'electronics' | 'plumbing';

export interface RepairErrorCodeEntry {
  code: string;
  category: RepairCategoryId;
  brand: string;
  title: string;
  severity: 'faible' | 'moyenne' | 'critique';
  likelyCauses: string[];
  firstChecks: string[];
}

export const REPAIR_ERROR_CODES_KB: RepairErrorCodeEntry[] = [
  {
    code: 'P0300',
    category: 'auto',
    brand: 'Universel OBD-II',
    title: 'Ratés d’allumage aléatoires / multiples cylindres',
    severity: 'critique',
    likelyCauses: ['Bougies usées ou bobines défectueuses', 'Injecteur encrassé / carburant impur', 'Prise d’air admission'],
    firstChecks: ['Contrôler l’état et l’écartement des bougies', 'Permuter la bobine suspecte pour isoler le cylindre', 'Tester la pression de pompe à carburant'],
  },
  {
    code: 'P0171',
    category: 'auto',
    brand: 'Universel OBD-II',
    title: 'Mélange air/carburant trop pauvre (Banc 1)',
    severity: 'moyenne',
    likelyCauses: ['Durite d’air fissurée', 'Débitmètre MAF sale', 'Filtre à essence bouché'],
    firstChecks: ['Inspecter le manchon après débitmètre', 'Nettoyer le capteur MAF avec nettoyant contact', 'Mesurer les trims carburant LTFT/STFT'],
  },
  {
    code: 'P0420',
    category: 'auto',
    brand: 'Universel OBD-II',
    title: 'Efficacité catalyseur insuffisante',
    severity: 'moyenne',
    likelyCauses: ['Catalyseur vieilli ou obstrué', 'Sonde lambda aval lente', 'Fuite échappement avant sonde'],
    firstChecks: ['Comparer le signal des sondes O2 amont/aval', 'Vérifier l’étanchéité de la ligne échappement'],
  },
  {
    code: 'P0562',
    category: 'auto',
    brand: 'Universel OBD-II / Hybride',
    title: 'Tension système batterie faible',
    severity: 'critique',
    likelyCauses: ['Batterie 12V déchargée ou sulfatée', 'Alternateur / régulateur hors service', 'Cosses oxydées'],
    firstChecks: ['Mesurer la tension à l’arrêt (≥12,4 V) et moteur tournant (13,8–14,5 V)', 'Nettoyer et resserrer cosses et masse châssis'],
  },
  {
    code: 'MOTO-FI-12',
    category: 'moto',
    brand: 'Moto Injection (125–1000cc)',
    title: 'Voyant FI / Défaut capteur papillon ou injecteur',
    severity: 'moyenne',
    likelyCauses: ['Connecteur oxydé (pluie/lavage)', 'Câble gaz grippé', 'Filtre crépine pompe sale'],
    firstChecks: ['Sécher et nettoyer les fiches sous le réservoir', 'Contrôler la tension batterie (>12,5 V)', 'Vérifier la propreté du filtre à air'],
  },
  {
    code: 'MOTO-CARB',
    category: 'moto',
    brand: 'Moto Carburateur',
    title: 'Cale au ralenti / fume noir',
    severity: 'faible',
    likelyCauses: ['Gicleur ralenti bouché', 'Flotteur/pointeau bloqué', 'Filtre à air saturé'],
    firstChecks: ['Démonter et souffler les gicleurs', 'Contrôler la bougie (noir velouté = trop riche)'],
  },
  {
    code: 'MOTO-EV-BMS',
    category: 'moto',
    brand: 'Moto Électrique / Lithium',
    title: 'Coupure moteur en côte / Erreur BMS',
    severity: 'critique',
    likelyCauses: ['Déséquilibre d’une cellule lithium', 'Surchauffe contrôleur', 'Connecteur haute intensité fondu'],
    firstChecks: ['Ne pas forcer la charge si la batterie chauffe', 'Vérifier la tension pack et les fiches XT/Anderson'],
  },
  {
    code: 'CH05 / E1',
    category: 'cold_hvac',
    brand: 'LG / Hisense / Midea',
    title: 'Erreur communication unité intérieure / extérieure',
    severity: 'critique',
    likelyCauses: ['Câble signal coupé ou inversé', 'Carte électronique extérieure endommagée par surtension', 'Bornier oxydé'],
    firstChecks: ['Couper le disjoncteur avant contrôle', 'Vérifier continuité L-N-S entre Split et groupe extérieur', 'Installer un stabilisateur / parafoudre'],
  },
  {
    code: 'E6 / F1',
    category: 'cold_hvac',
    brand: 'Clim / Split',
    title: 'Sonde de température évaporateur ou ventilateur bloqué',
    severity: 'moyenne',
    likelyCauses: ['Sonde CTN dérive ou débranchée', 'Filtres très encrassés', 'Condensateur moteur ventilo HS'],
    firstChecks: ['Nettoyer filtres et turbine', 'Mesurer la résistance de la sonde (~5–10 kΩ à 25°C)'],
  },
  {
    code: 'FRIGO-GIVRE',
    category: 'cold_hvac',
    brand: 'Samsung / LG / Beko / Classique',
    title: 'Congèle en haut mais ne refroidit plus en bas',
    severity: 'moyenne',
    likelyCauses: ['Résistance dégivrage HS', 'Conduit d’air bouché par le givre', 'Ventilateur No-Frost bloqué'],
    firstChecks: ['Dégivrer 24h portes ouvertes', 'Tester continuité résistance & fusible thermique', 'Vérifier joint de porte'],
  },
  {
    code: 'ELEC-NO-PWR',
    category: 'electronics',
    brand: 'PC / TV / Onduleur',
    title: 'Ne s’allume plus (aucun voyant)',
    severity: 'critique',
    likelyCauses: ['Fusible d’entrée ou varistance brûlé (surtension)', 'Condensateurs alimentation gonflés', 'Court-circuit rail principal'],
    firstChecks: ['Tester la prise / chargeur au multimètre', 'Inspecter visuellement le fusible et les condensateurs', 'Contrôler la batterie et la polarité'],
  },
  {
    code: 'SOLAR-LOW',
    category: 'electronics',
    brand: 'Kit Solaire / Régulateur MPPT',
    title: 'Batteries déchargées tôt la nuit',
    severity: 'moyenne',
    likelyCauses: ['Panneaux poussiéreux ou ombragés', 'Section de câble trop faible (chute de tension)', 'Surcharge nocturne (frigo/fer à repasser)'],
    firstChecks: ['Nettoyer les panneaux à l’eau claire tôt le matin', 'Mesurer Voc panneau et tension batterie en charge', 'Recalculer la puissance via l’outil Solaire'],
  },
  {
    code: 'PLOMB-PRESS',
    category: 'plumbing',
    brand: 'Sanitaire / Surpresseur',
    title: 'Chute de pression ou coups de bélier',
    severity: 'moyenne',
    likelyCauses: ['Vessie du ballon surpresseur dégonflée', 'Clapet anti-retour bloqué', 'Fuite cachée ou filtre colmaté'],
    firstChecks: ['Fermer tous les robinets et observer le compteur', 'Vérifier la pression d’air de la vessie (≈1,5 bar)', 'Nettoyer les mousseurs et le filtre d’entrée'],
  },
];

export function calculateAcBtu(params: {
  lengthM: number;
  widthM: number;
  heightM: number;
  occupants: number;
  sunExposure: 'ombre' | 'normal' | 'fort_soleil';
  appliancesCount: number;
}): {
  volumeM3: number;
  recommendedBtu: number;
  standardBtu: number;
  recommendedCv: string;
  estimatedWatts: number;
  advice: string;
} {
  const area = Math.max(4, params.lengthM * params.widthM);
  const volumeM3 = Math.round(area * Math.max(2.2, params.heightM) * 10) / 10;
  const sunMult = params.sunExposure === 'fort_soleil' ? 1.25 : params.sunExposure === 'ombre' ? 0.92 : 1.05;
  const rawBtu = Math.round(
    volumeM3 * 135 * sunMult + Math.max(0, params.occupants - 1) * 600 + Math.max(0, params.appliancesCount) * 450,
  );
  const steps = [9000, 12000, 18000, 24000, 30000, 36000, 48000];
  const standardBtu = steps.find((s) => s >= rawBtu) || 48000;
  const recommendedCv =
    standardBtu <= 9000 ? '1 CV' : standardBtu <= 12000 ? '1,5 CV' : standardBtu <= 18000 ? '2 CV' : standardBtu <= 24000 ? '2,5–3 CV' : '4 CV+';
  const estimatedWatts = Math.round(standardBtu / 10.5);
  return {
    volumeM3,
    recommendedBtu: rawBtu,
    standardBtu,
    recommendedCv,
    estimatedWatts,
    advice: 'Privilégier un modèle Inverter avec régulateur de tension adapté au réseau local et nettoyage des filtres chaque mois.',
  };
}

export function calculateSolarSizing(params: {
  dailyWhLoad: number;
  peakWatts: number;
  autonomyDays: number;
  sunHoursPerDay: number;
  systemVoltage: 12 | 24 | 48;
}): {
  adjustedWh: number;
  panelWattsNeeded: number;
  panels550wCount: number;
  batteryAhNeeded: number;
  inverterKva: number;
  cableSectionMm2: number;
} {
  const adjustedWh = Math.round(Math.max(100, params.dailyWhLoad) * 1.28); // pertes onduleur/câbles
  const sunH = Math.max(2.5, Math.min(7, params.sunHoursPerDay || 5));
  const panelWattsNeeded = Math.ceil(adjustedWh / sunH);
  const panels550wCount = Math.max(1, Math.ceil(panelWattsNeeded / 550));
  const dod = 0.7; // prudence batterie
  const batteryAhNeeded = Math.ceil(
    (adjustedWh * Math.max(1, Math.min(3, params.autonomyDays || 1))) / (params.systemVoltage * dod),
  );
  const inverterKva = Math.max(1, Math.ceil(((Math.max(200, params.peakWatts) * 1.35) / 800) * 2) / 2);
  const maxAmps = (inverterKva * 1000) / params.systemVoltage;
  const cableSectionMm2 = maxAmps > 120 ? 35 : maxAmps > 80 ? 25 : maxAmps > 50 ? 16 : maxAmps > 30 ? 10 : 6;
  return {
    adjustedWh,
    panelWattsNeeded,
    panels550wCount,
    batteryAhNeeded,
    inverterKva,
    cableSectionMm2,
  };
}

export function calculatePlumbingPlan(params: {
  fixturesCount: number;
  runLengthM: number;
  elevationM: number;
  pipeType: 'pvc_evacuation' | 'pex_alimentation' | 'multicouche';
}): {
  recommendedDiameterMm: number;
  slopePercent: number;
  dropCm: number;
  estimatedBars4m: number;
  fittingsList: Array<{ item: string; qty: number }>;
  note: string;
} {
  const len = Math.max(1, params.runLengthM);
  const fixtures = Math.max(1, Math.round(params.fixturesCount));
  let recommendedDiameterMm = 20;
  let slopePercent = 0;
  let note = '';

  if (params.pipeType === 'pvc_evacuation') {
    recommendedDiameterMm = fixtures >= 4 ? 100 : fixtures >= 2 ? 50 : 40;
    slopePercent = recommendedDiameterMm >= 100 ? 2 : 2.5;
    note = 'Prévoir un té de visite / bouchon de dégorgement tous les 6 m et un évent anti-désamorçage.';
  } else {
    recommendedDiameterMm = fixtures >= 6 ? 32 : fixtures >= 3 ? 25 : 20;
    slopePercent = 0;
    note = `Hauteur manométrique ~${Math.max(1, params.elevationM).toFixed(1)} m (${(Math.max(1, params.elevationM) * 0.1).toFixed(2)} bar min). Ajouter vanne d’arrêt et clapet anti-retour.`;
  }

  const dropCm = Math.round(len * slopePercent * 10) / 10;
  const estimatedBars4m = Math.max(1, Math.ceil((len * 1.12) / 4));
  const fittingsList = [
    { item: `Tubes Ø${recommendedDiameterMm} mm (barres 4m)`, qty: estimatedBars4m },
    { item: 'Coudes 90° / 45°', qty: Math.max(2, Math.ceil(len / 3)) },
    { item: 'Tés de dérivation', qty: Math.max(1, fixtures - 1) },
    { item: 'Colliers de fixation', qty: Math.max(3, Math.ceil(len / 1.2)) },
    { item: params.pipeType === 'pvc_evacuation' ? 'Colle PVC + papier verre' : 'Vannes d’arrêt & ruban Téflon', qty: Math.max(1, Math.ceil(fixtures / 2)) },
  ];

  return { recommendedDiameterMm, slopePercent, dropCm, estimatedBars4m, fittingsList, note };
}

export function buildPlumbingHydraulicSvg(params: {
  title: string;
  fixturesCount: number;
  runLengthM: number;
  pipeType: 'pvc_evacuation' | 'pex_alimentation' | 'multicouche';
  plan: ReturnType<typeof calculatePlumbingPlan>;
}): string {
  const esc = (s: string) =>
    String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const W = 700;
  const H = 310;
  const isDrain = params.pipeType === 'pvc_evacuation';
  const yStart = isDrain ? 120 : 180;
  const yEnd = isDrain ? 190 : 180;
  const pipeColor = isDrain ? '#475569' : '#0284c7';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#f8fafc"/>
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="12" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="32" y="44" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#0f172a">${esc(params.title)}</text>
  <text x="32" y="62" font-family="system-ui,sans-serif" font-size="11" fill="#475569">Schéma hydraulique · ${esc(params.pipeType)} · Ø${params.plan.recommendedDiameterMm} mm · ${params.runLengthM} m</text>
  <rect x="44" y="88" width="90" height="58" rx="6" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
  <text x="89" y="114" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" fill="#0369a1">${isDrain ? 'Départ' : 'Source /'}</text>
  <text x="89" y="129" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" fill="#0369a1">${isDrain ? 'sanitaires' : 'Surpresseur'}</text>
  <line x1="134" y1="${yStart}" x2="510" y2="${yEnd}" stroke="${pipeColor}" stroke-width="8" stroke-linecap="round"/>
  <text x="320" y="${Math.min(yStart, yEnd) - 14}" text-anchor="middle" font-family="monospace" font-size="11" font-weight="700" fill="${pipeColor}">Ø${params.plan.recommendedDiameterMm}mm · ${params.runLengthM}m ${isDrain ? `· pente ${params.plan.slopePercent}% (Δ ${params.plan.dropCm} cm)` : ''}</text>
  ${Array.from({ length: Math.min(6, params.fixturesCount) })
    .map((_, i) => {
      const fx = 185 + i * 52;
      const fy = yStart + ((yEnd - yStart) * (fx - 134)) / (510 - 134);
      return `<line x1="${fx}" y1="${fy}" x2="${fx}" y2="${fy + 42}" stroke="${pipeColor}" stroke-width="3"/><circle cx="${fx}" cy="${fy + 48}" r="10" fill="#f1f5f9" stroke="${pipeColor}" stroke-width="1.5"/><text x="${fx}" y="${fy + 52}" text-anchor="middle" font-family="monospace" font-size="9" fill="#0f172a">P${i + 1}</text>`;
    })
    .join('')}
  <g transform="translate(534, 86)">
    <rect width="136" height="170" rx="8" fill="#f1f5f9" stroke="#e2e8f0"/>
    <text x="12" y="22" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" fill="#0f172a">Raccords & Tubes</text>
    ${params.plan.fittingsList
      .map((f, i) => `<text x="12" y="${44 + i * 22}" font-family="system-ui,sans-serif" font-size="9.5" fill="#334155">• ${f.qty}× ${esc(f.item.slice(0, 17))}</text>`)
      .join('')}
  </g>
</svg>`;
}

export interface RepairTicketRecord {
  id: string;
  category: RepairCategoryId;
  clientName: string;
  clientPhone: string;
  equipmentLabel: string; // Ex: Toyota Corolla 2018 / Frigo Samsung Inverter
  identifier: string; // Plaque ou n° série
  errorCode: string;
  symptoms: string;
  diagnosisSummary: string;
  status: 'diagnostic' | 'devis_envoye' | 'en_reparation' | 'termine';
  quotedXof: number;
  guaranteeDays: number;
  nextMaintenanceDate: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// ARSENAL 3 — MÉDICAL, SANTÉ, CLINIQUES & PHARMACIES
// (Outils d'organisation et de pédagogie — ne remplace jamais un médecin)
// ============================================================================

export function calculateBmi(weightKg: number, heightCm: number): {
  bmi: number;
  category: string;
  note: string;
} {
  const hM = Math.max(0.5, heightCm / 100);
  const bmi = Math.round((Math.max(1, weightKg) / (hM * hM)) * 10) / 10;
  let category = 'Corpulence normale';
  let note = 'Maintenir une alimentation équilibrée, hydratation et activité physique adaptée.';
  if (bmi < 18.5) {
    category = 'Insuffisance pondérale';
    note = 'Repère indicatif : discuter d’un bilan nutritionnel avec un professionnel de santé.';
  } else if (bmi >= 25 && bmi < 30) {
    category = 'Surpoids';
    note = 'Repère indicatif : un accompagnement hygiéno-diététique peut être utile.';
  } else if (bmi >= 30) {
    category = 'Obésité';
    note = 'Repère indicatif : suivi médical recommandé (tension, glycémie, bilan complet).';
  }
  return { bmi, category, note };
}

export function buildPregnancyMilestones(lmpDateIso: string): Array<{ label: string; dateIso: string; tip: string }> {
  const base = new Date(lmpDateIso);
  if (Number.isNaN(base.getTime())) return [];
  const addDays = (d: number) => {
    const n = new Date(base);
    n.setDate(n.getDate() + d);
    return n.toISOString().slice(0, 10);
  };
  return [
    { label: '1re consultation & bilan sanguin', dateIso: addDays(56), tip: '8 SA : suivi initial prescrit par médecin ou sage-femme.' },
    { label: 'Échographie T1 (datation)', dateIso: addDays(84), tip: '12 SA : estimation précise du terme.' },
    { label: 'Échographie T2 (morphologique)', dateIso: addDays(154), tip: '22 SA : contrôle croissance & prévention.' },
    { label: 'Échographie T3', dateIso: addDays(224), tip: '32 SA : préparation à l’accouchement.' },
    { label: 'Terme estimé (40 SA)', dateIso: addDays(280), tip: 'Repère indicatif — toujours confirmé en consultation.' },
  ];
}

export function buildMedicationScheduleSvg(params: {
  patientLabel: string;
  items: Array<{ name: string; morning: string; noon: string; evening: string; night: string; note?: string }>;
}): string {
  const esc = (s: string) =>
    String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const W = 720;
  const rowH = 38;
  const H = Math.max(220, 128 + params.items.length * rowH);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#f8fafc"/>
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="12" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="32" y="44" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="#0f172a">Planning de prise (mémo patient)</text>
  <text x="32" y="62" font-family="system-ui,sans-serif" font-size="11" fill="#475569">Patient : ${esc(params.patientLabel || 'Non précisé')} · À valider avec l’ordonnance du médecin / pharmacien</text>
  <rect x="32" y="78" width="656" height="28" rx="6" fill="#0f172a"/>
  <text x="44" y="96" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#ffffff">Médicament</text>
  <text x="310" y="96" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#ffffff">Matin</text>
  <text x="405" y="96" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#ffffff">Midi</text>
  <text x="500" y="96" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#ffffff">Soir</text>
  <text x="595" y="96" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#ffffff">Coucher</text>
  ${params.items
    .map(
      (it, idx) => `<rect x="32" y="${108 + idx * rowH}" width="656" height="${rowH - 2}" fill="${idx % 2 === 0 ? '#f8fafc' : '#ffffff'}" stroke="#e2e8f0" stroke-width="0.6"/>
      <text x="44" y="${130 + idx * rowH}" font-family="system-ui,sans-serif" font-size="11" font-weight="600" fill="#0f172a">${esc(it.name.slice(0, 32))}</text>
      <text x="310" y="${130 + idx * rowH}" font-family="monospace" font-size="11" fill="#0369a1">${esc(it.morning || '—')}</text>
      <text x="405" y="${130 + idx * rowH}" font-family="monospace" font-size="11" fill="#0369a1">${esc(it.noon || '—')}</text>
      <text x="500" y="${130 + idx * rowH}" font-family="monospace" font-size="11" fill="#0369a1">${esc(it.evening || '—')}</text>
      <text x="595" y="${130 + idx * rowH}" font-family="monospace" font-size="11" fill="#0369a1">${esc(it.night || '—')}</text>`,
    )
    .join('')}
  <text x="32" y="${H - 24}" font-family="system-ui,sans-serif" font-size="9.5" fill="#64748b">Mémo d’observance généré pour faciliter la lecture — ne modifie ni ne remplace aucune prescription médicale.</text>
</svg>`;
}

export interface MedicalAppointmentRecord {
  id: string;
  patientLabel: string; // Initiales ou nom selon consentement
  phone: string;
  service: string; // Consultation, Maternité, Dentaire, Kiné, Labo, Optique
  scheduledAt: string;
  urgency: 'normal' | 'prioritaire' | 'urgent';
  status: 'planifie' | 'confirme' | 'termine' | 'annule';
  notes: string;
  createdAt: string;
}

export interface PharmacyStockRecord {
  id: string;
  productName: string;
  batchCode: string;
  quantity: number;
  minThreshold: number;
  expiryDate: string; // YYYY-MM-DD
  unitPriceXof: number;
  updatedAt: string;
}

export type UniversalStudioWorkbenchDomain =
  | 'carpentry_metal'
  | 'jewelry_crafts'
  | 'packaging_print'
  | 'landscape_staging'
  | 'cinema_events_pastry';

export interface UniversalStudioProjectRecord {
  id: string;
  domain: UniversalStudioWorkbenchDomain;
  title: string;
  modelKind: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  widthScale: number;
  heightScale: number;
  depthScale: number;
  explosionFactor: number;
  sunHour: number;
  tiersCount: number;
  stagingVariant: 'furnished' | 'empty';
  alloyDensity: 'gold18k' | 'silver925' | 'platinum';
  logoUrl?: string | null;
  aiNotes?: string;
  createdAt: string;
  updatedAt: string;
}
