// ============================================================================
// Geniis — Catalogue Partagé Mode, Haute Couture 3D, Beauté & Mannequinat
// Source unique de vérité (Front + Back) · Cascade économique 3 paliers
// ============================================================================

export const FASHION_TIER_0_COST = 0; // Studio 3D navigateur + patron plat SVG + métrage + devis
export const FASHION_TIER_1_COST = 0.5; // Aperçu IA rapide WebP optimisé faible data (avec watermark optionnel)
export const FASHION_TIER_2_COST = 2; // Rendu Studio Photoréaliste HD sans watermark (confirmation explicite)

export type FashionTierKey = 'tier0_local_3d' | 'tier1_fast_preview' | 'tier2_studio_hd';

export interface FashionTierSpec {
  key: FashionTierKey;
  label: string;
  shortLabel: string;
  creditCost: number;
  estimatedXof: string;
  description: string;
  badge: string;
  requiresConfirmation: boolean;
}

export const FASHION_ECONOMY_TIERS: FashionTierSpec[] = [
  {
    key: 'tier0_local_3d',
    label: 'Palier 0 · Studio 3D Local & Fiche Atelier SVG',
    shortLabel: '3D Gratuit',
    creditCost: FASHION_TIER_0_COST,
    estimatedXof: '0 FCFA',
    description:
      'Mannequin 3D interactif 360° dans le navigateur, placage exact de votre pagne, calculateur de métrage (yards/pagnes) et patron plat SVG téléchargeable.',
    badge: 'Gratuit · 0 crédit',
    requiresConfirmation: false,
  },
  {
    key: 'tier1_fast_preview',
    label: 'Palier 1 · Aperçu IA Rapide (Éco Data)',
    shortLabel: 'Aperçu IA Éco',
    creditCost: FASHION_TIER_1_COST,
    estimatedXof: '~ 50 FCFA',
    description:
      'Génère une proposition créative légère optimisée pour petit forfait mobile MTN/Moov avec watermark de protection avant acompte client.',
    badge: '0,5 crédit',
    requiresConfirmation: false,
  },
  {
    key: 'tier2_studio_hd',
    label: 'Palier 2 · Rendu Studio Photoréaliste HD',
    shortLabel: 'Studio HD',
    creditCost: FASHION_TIER_2_COST,
    estimatedXof: '~ 200 FCFA',
    description:
      'Rendu haute couture photoréaliste multi-détails sans filigrane, idéal une fois que la cliente a validé la coupe et versé son acompte.',
    badge: '2 crédits · Confirmation',
    requiresConfirmation: true,
  },
];

export const ARTISAN_MICRO_PACKS = [
  {
    id: 'micro-cotonou-500',
    label: 'Pack Essai Atelier',
    priceXof: 500,
    priceEur: 0.8,
    credits: 5,
    highlight: '10 aperçus IA ou 2 rendus HD + 3D illimité',
  },
  {
    id: 'micro-cotonou-1000',
    label: 'Pack Semaine Couturier',
    priceXof: 1000,
    priceEur: 1.5,
    credits: 12,
    highlight: '24 aperçus IA ou 6 rendus HD + fiches illimitées',
  },
  {
    id: 'micro-cotonou-2500',
    label: 'Pack Mariage / Cérémonie',
    priceXof: 2500,
    priceEur: 3.8,
    credits: 35,
    highlight: '70 aperçus IA ou 17 rendus HD pour toute une dot/mariage',
  },
];

export type FashionGarmentCutId =
  | 'robe_sirene'
  | 'boubou_moderne'
  | 'robe_evasee'
  | 'ensemble_deux_pieces'
  | 'chemise_mao'
  | 'agbada_royal'
  | 'caftan_fluide'
  | 'kimono_fusion'
  | 'tailleur_cintre'
  | 'compcard_look';

export type FabricMappingMode = 'plein_motif' | 'bordure_bas' | 'bordure_col' | 'centre_rosace';

export interface FashionGarmentCut {
  id: FashionGarmentCutId;
  label: string;
  gender: 'femme' | 'homme' | 'mixte';
  category: 'Ceremonie' | 'Haute Couture' | 'Bureau & Chic' | 'Tradition Revisitee' | 'Defile';
  baseMeters: number; // for standard M/L adult
  liningMeters: number;
  defaultDifficulty: 'accessible' | 'intermediaire' | 'haute_couture';
  defaultLaborHours: number;
  baseLaborXof: number;
  mercerie: string[];
  silhouetteDescription: string;
  defaultAccentHex: string;
}

export const FASHION_GARMENT_CUTS: FashionGarmentCut[] = [
  {
    id: 'robe_sirene',
    label: 'Robe Sirène Haute Couture',
    gender: 'femme',
    category: 'Haute Couture',
    baseMeters: 4.5,
    liningMeters: 3.2,
    defaultDifficulty: 'haute_couture',
    defaultLaborHours: 14,
    baseLaborXof: 25000,
    mercerie: ['Zip invisible 60 cm', 'Doublure satin/coton', 'Thermocollant buste', 'Baleines légères (option)', 'Fil assorti (2 bobines)'],
    silhouetteDescription: 'Buste sculpté, taille marquée, hanches ajustées et évasement gracieux dès mi-cuisse.',
    defaultAccentHex: '#D4AF37',
  },
  {
    id: 'boubou_moderne',
    label: 'Grand Boubou Revisité',
    gender: 'mixte',
    category: 'Tradition Revisitee',
    baseMeters: 5.5,
    liningMeters: 1.5,
    defaultDifficulty: 'intermediaire',
    defaultLaborHours: 10,
    baseLaborXof: 20000,
    mercerie: ['Galon brodé / passepoil', 'Entoilage col', 'Fil à broder contrasté', 'Boutons pression discrets'],
    silhouetteDescription: 'Tombé majestueux structuré par une encolure brodée géométrique et emmanchures fluides.',
    defaultAccentHex: '#F59E0B',
  },
  {
    id: 'robe_evasee',
    label: 'Robe Évasée / Trapèze Mariage',
    gender: 'femme',
    category: 'Ceremonie',
    baseMeters: 4.2,
    liningMeters: 3.0,
    defaultDifficulty: 'intermediaire',
    defaultLaborHours: 9,
    baseLaborXof: 18000,
    mercerie: ['Zip invisible 50 cm', 'Doublure voile', 'Ceinture assortie ou perles', 'Fil assorti'],
    silhouetteDescription: 'Corsage ajusté, taille soulignée et jupe à plis creux amples mettant en valeur les bordures de pagne.',
    defaultAccentHex: '#E11D48',
  },
  {
    id: 'ensemble_deux_pieces',
    label: 'Ensemble Tailleur 2 Pièces',
    gender: 'femme',
    category: 'Bureau & Chic',
    baseMeters: 3.8,
    liningMeters: 2.2,
    defaultDifficulty: 'intermediaire',
    defaultLaborHours: 11,
    baseLaborXof: 22000,
    mercerie: ['Épaulettes fines', 'Thermocollant veste', 'Boutons nacre/dorés (4)', 'Zip pantalon/jupe 20 cm'],
    silhouetteDescription: 'Veste structurée cintrée associée à une jupe crayon ou pantalon fluide haute taille.',
    defaultAccentHex: '#0F172A',
  },
  {
    id: 'chemise_mao',
    label: 'Chemise / Tunique Col Mao',
    gender: 'homme',
    category: 'Bureau & Chic',
    baseMeters: 2.6,
    liningMeters: 0.4,
    defaultDifficulty: 'accessible',
    defaultLaborHours: 5,
    baseLaborXof: 10000,
    mercerie: ['Thermocollant col & patte', 'Boutons bois/corne (7)', 'Bande broderie poche (option)', 'Fil assorti'],
    silhouetteDescription: 'Coupe droite moderne, col officier mao net, empiècement poitrine contrasté et poignets propres.',
    defaultAccentHex: '#1E293B',
  },
  {
    id: 'agbada_royal',
    label: 'Agbada / Ensemble Royal 3 Pièces',
    gender: 'homme',
    category: 'Ceremonie',
    baseMeters: 8.5,
    liningMeters: 2.0,
    defaultDifficulty: 'haute_couture',
    defaultLaborHours: 18,
    baseLaborXof: 40000,
    mercerie: ['Broderie plastron fil d’or/soie', 'Entoilage col rigide', 'Cordon taille pantalon sokoto', 'Fil broderie 4 cônes'],
    silhouetteDescription: 'Cape ample sculpturale, tunique brodée et pantalon fuselé pour dots, mariages royaux et galas.',
    defaultAccentHex: '#CA8A04',
  },
  {
    id: 'caftan_fluide',
    label: 'Caftan / Robe Longue Fluide',
    gender: 'femme',
    category: 'Tradition Revisitee',
    baseMeters: 4.0,
    liningMeters: 2.5,
    defaultDifficulty: 'intermediaire',
    defaultLaborHours: 10,
    baseLaborXof: 22000,
    mercerie: ['Sfifa & aakad / galon tressé', 'Ceinture mdamma / ruban', 'Doublure légère', 'Perles bordure'],
    silhouetteDescription: 'Ligne longue fluide fendue subtilement, galon central lumineux et manches cloche raffinées.',
    defaultAccentHex: '#10B981',
  },
  {
    id: 'kimono_fusion',
    label: 'Kimono / Veste Longue Fusion',
    gender: 'mixte',
    category: 'Defile',
    baseMeters: 3.4,
    liningMeters: 2.0,
    defaultDifficulty: 'accessible',
    defaultLaborHours: 6,
    baseLaborXof: 14000,
    mercerie: ['Ceinture obi large', 'Biais de finition soie', 'Doublure contraste (option)'],
    silhouetteDescription: 'Superposition contemporaine à larges manches drapées, parfaite pour sublimer Wax, Kanvo ou Soie.',
    defaultAccentHex: '#6366F1',
  },
  {
    id: 'tailleur_cintre',
    label: 'Veste Cintrée Structurée',
    gender: 'mixte',
    category: 'Haute Couture',
    baseMeters: 2.8,
    liningMeters: 2.2,
    defaultDifficulty: 'haute_couture',
    defaultLaborHours: 12,
    baseLaborXof: 26000,
    mercerie: ['Toile tailleur / thermocollant', 'Épaulettes sculptées', 'Boutons couture (2-6)', 'Doublure viscose'],
    silhouetteDescription: 'Revers affûtés, pinces princesse ou coupe italienne, poches passepoilées et jeu de raccords pagne.',
    defaultAccentHex: '#334155',
  },
  {
    id: 'compcard_look',
    label: 'Silhouette Défilé / Avant-Garde',
    gender: 'mixte',
    category: 'Defile',
    baseMeters: 5.0,
    liningMeters: 3.0,
    defaultDifficulty: 'haute_couture',
    defaultLaborHours: 16,
    baseLaborXof: 35000,
    mercerie: ['Tulle de maintien', 'Baleines spirale', 'Galons métalliques', 'Agrafes invisibles'],
    silhouetteDescription: 'Volume asymétrique pensé pour podium, shooting magazine, CompCard mannequin et tapis rouge.',
    defaultAccentHex: '#0EA5E9',
  },
];

export interface CulturalFashionPreset {
  id: string;
  countryCode: string;
  countryName: string;
  traditionLabel: string;
  signatureElements: string;
  recommendedFabrics: string[];
  colorHarmony: string[];
  promptDirective: string;
}

export const CULTURAL_FASHION_PRESETS: CulturalFashionPreset[] = [
  {
    id: 'benin-kanvo',
    countryCode: 'BJ',
    countryName: 'Bénin',
    traditionLabel: 'Cotonou / Abomey · Kanvo, Fon, Yoruba & Goun',
    signatureElements: 'Tissage artisanal Kanvo, broderies géométriques nobles, contrastes indigo/or/terre cuite, fusion contemporaine élégante.',
    recommendedFabrics: ['Kanvo (tissé béninois)', 'Wax Hollandais / Ankara', 'Bazin Riche'],
    colorHarmony: ['#1E3A8A', '#D97706', '#B45309', '#F8FAFC'],
    promptDirective: 'Beninese contemporary haute couture inspired by Cotonou and Abomey heritage, refined Kanvo woven texture, dignified tailoring, modern African luxury silhouette.',
  },
  {
    id: 'cote-ivoire-kita',
    countryCode: 'CI',
    countryName: 'Côte d’Ivoire',
    traditionLabel: 'Abidjan · Kita, Baoulé & Pagne Tissé',
    signatureElements: 'Bandes géométriques Kita lumineuses, coupes glamour de gala, drapés asymétriques et finitions dorées.',
    recommendedFabrics: ['Kente / Kita', 'Wax Hollandais / Ankara', 'Dentelle / Guipure'],
    colorHarmony: ['#CA8A04', '#059669', '#DC2626', '#111827'],
    promptDirective: 'Ivorian modern couture blending Kita/Baoulé woven strips with sculptural Abidjan red-carpet elegance.',
  },
  {
    id: 'senegal-bazin',
    countryCode: 'SN',
    countryName: 'Sénégal',
    traditionLabel: 'Dakar · Grand Boubou & Bazin Brodé',
    signatureElements: 'Bazin amidonné brillant, broderie richelieu raffinée sur l’encolure, ampleur noble et fluidité.',
    recommendedFabrics: ['Bazin Riche', 'Soie / Satin', 'Lin / Coton'],
    colorHarmony: ['#0284C7', '#EAB308', '#F8FAFC', '#0F172A'],
    promptDirective: 'Senegalese Dakar luxury couture showcasing crisp Bazin Riche sheen and intricate embroidered neckline geometry.',
  },
  {
    id: 'ghana-kente',
    countryCode: 'GH',
    countryName: 'Ghana',
    traditionLabel: 'Accra · Kente Royal Akan',
    signatureElements: 'Rythmes graphiques Kente royal, corsages sculptés, épaules travaillées et coupes sirène structurées.',
    recommendedFabrics: ['Kente / Kita', 'Velours', 'Dentelle / Guipure'],
    colorHarmony: ['#EAB308', '#15803D', '#B91C1C', '#111827'],
    promptDirective: 'Ghanaian regal Kente couture balancing bold Akan woven geometry with sleek architectural drapery.',
  },
  {
    id: 'nigeria-asoebi',
    countryCode: 'NG',
    countryName: 'Nigeria',
    traditionLabel: 'Lagos · Aso-Ebi, Agbada & Couture Cérémonie',
    signatureElements: 'Dentelles perlées, corsets haute structure, manches sculpturales et agbada impérial.',
    recommendedFabrics: ['Dentelle / Guipure', 'Tulle brodé', 'Bazin Riche'],
    colorHarmony: ['#9333EA', '#D4AF37', '#059669', '#F8FAFC'],
    promptDirective: 'Nigerian Lagos high-society Aso-Ebi and Agbada couture, sculptural craftsmanship, luminous beading and sharp tailoring.',
  },
  {
    id: 'mali-bogolan',
    countryCode: 'ML',
    countryName: 'Mali',
    traditionLabel: 'Bamako · Bogolan & Indigo Naturel',
    signatureElements: 'Symboles graphiques Bogolan peints à la terre, coupes épurées architecturales et textures organiques.',
    recommendedFabrics: ['Bogolan', 'Lin / Coton', 'Kanvo (tissé béninois)'],
    colorHarmony: ['#78350F', '#F5F0E6', '#1C1917', '#D97706'],
    promptDirective: 'Malian minimalist luxury featuring authentic Bogolan geometric motifs, organic cotton drape and contemporary architectural lines.',
  },
  {
    id: 'maroc-caftan',
    countryCode: 'MA',
    countryName: 'Maroc',
    traditionLabel: 'Casablanca / Fès · Caftan & Takchita',
    signatureElements: 'Sfifa artisanale, boutons aakad, soies brodées et ceintures bijoux structurant la taille.',
    recommendedFabrics: ['Soie / Satin', 'Velours', 'Tulle brodé'],
    colorHarmony: ['#065F46', '#D4AF37', '#831843', '#FEF3C7'],
    promptDirective: 'Moroccan luxury Caftan and Takchita couture with delicate sfifa braiding, fluid silk drape and regal belt proportions.',
  },
  {
    id: 'france-paris',
    countryCode: 'FR',
    countryName: 'France',
    traditionLabel: 'Paris · Haute Couture & Tailleur Structuré',
    signatureElements: 'Lignes pures, coupes tailleur impeccables, jeux de plis architecturaux et sobriété intemporelle.',
    recommendedFabrics: ['Soie / Satin', 'Lin / Coton', 'Velours'],
    colorHarmony: ['#0F172A', '#E2E8F0', '#9F1239', '#C0A062'],
    promptDirective: 'Parisian Haute Couture atelier finish with impeccable architectural seams, understated luxury and museum-grade drape.',
  },
  {
    id: 'japon-kimono',
    countryCode: 'JP',
    countryName: 'Japon',
    traditionLabel: 'Tokyo / Kyoto · Kimono Fusion & Minimalisme',
    signatureElements: 'Superpositions géométriques, manches origami, ceintures obi sculpturales et asymétrie poétique.',
    recommendedFabrics: ['Soie / Satin', 'Lin / Coton', 'Kanvo (tissé béninois)'],
    colorHarmony: ['#1E293B', '#B91C1C', '#F8FAFC', '#0F766E'],
    promptDirective: 'Japanese Kyoto-meets-modern avant-garde tailoring, origami folds, obi waist belt and refined textured fabric harmony.',
  },
  {
    id: 'italie-milan',
    countryCode: 'IT',
    countryName: 'Italie',
    traditionLabel: 'Milan · Tailoring Sartorial & Glamour',
    signatureElements: 'Revers fins, cintrage souple, matières nobles et allure solaire méditerranéenne.',
    recommendedFabrics: ['Lin / Coton', 'Soie / Satin', 'Wax Hollandais / Ankara'],
    colorHarmony: ['#7C2D12', '#1E3A8A', '#F5F5F4', '#D97706'],
    promptDirective: 'Italian Milanese sartorial tailoring with soft shoulders, sunlit palette and effortless couture poise.',
  },
];

export interface FabricCatalogItem {
  id: string;
  label: string;
  pricePerMeterXof: number;
  pricePerMeterEur: number;
  widthCm: number;
  drapeNote: string;
  careNote: string;
  defaultSwatchId: string;
}

export const FABRIC_CATALOG: FabricCatalogItem[] = [
  { id: 'wax', label: 'Wax Hollandais / Ankara', pricePerMeterXof: 3500, pricePerMeterEur: 5.5, widthCm: 115, drapeNote: 'Tenue moyenne, idéal coupes structurées et plis nets.', careNote: 'Lavage doux à froid sur l’envers.', defaultSwatchId: 'wax-soleil' },
  { id: 'kanvo', label: 'Kanvo (tissé béninois)', pricePerMeterXof: 6500, pricePerMeterEur: 10, widthCm: 100, drapeNote: 'Texture artisanale noble, superbe tombé tailleur et manteau.', careNote: 'Nettoyage à sec conseillé pour préserver la trame.', defaultSwatchId: 'kanvo-benin' },
  { id: 'kente', label: 'Kente / Kita', pricePerMeterXof: 8500, pricePerMeterEur: 13, widthCm: 100, drapeNote: 'Tissé épais structurant, idéal empiècements, corsages et jupes.', careNote: 'Nettoyage à sec, repassage vapeur doux.', defaultSwatchId: 'kente-royal' },
  { id: 'bazin', label: 'Bazin Riche', pricePerMeterXof: 5500, pricePerMeterEur: 8.5, widthCm: 140, drapeNote: 'Brillant et ferme, parfait boubous, agbada et broderies.', careNote: 'Amidon léger après lavage à la main.', defaultSwatchId: 'bazin-indigo' },
  { id: 'bogolan', label: 'Bogolan', pricePerMeterXof: 6000, pricePerMeterEur: 9.2, widthCm: 110, drapeNote: 'Coton organique mat au fort relief graphique.', careNote: 'Lavage séparé eau froide sans détergent agressif.', defaultSwatchId: 'bogolan-terre' },
  { id: 'soie', label: 'Soie / Satin', pricePerMeterXof: 7000, pricePerMeterEur: 11, widthCm: 140, drapeNote: 'Fluidité liquide, reflets lumineux haute couture.', careNote: 'Nettoyage à sec ou lavage soie à la main.', defaultSwatchId: 'soie-emeraude' },
  { id: 'dentelle', label: 'Dentelle / Guipure', pricePerMeterXof: 9000, pricePerMeterEur: 14, widthCm: 125, drapeNote: 'Raffinement cérémonie, à doubler en satin ton sur ton.', careNote: 'Housse respirante, repassage avec pattemouille.', defaultSwatchId: 'kanvo-benin' },
  { id: 'lin', label: 'Lin / Coton Premium', pricePerMeterXof: 4000, pricePerMeterEur: 6.2, widthCm: 145, drapeNote: 'Respirant et moderne pour climats tropicaux.', careNote: 'Lavage 30°C, repassage légèrement humide.', defaultSwatchId: 'bazin-indigo' },
  { id: 'velours', label: 'Velours', pricePerMeterXof: 7500, pricePerMeterEur: 11.5, widthCm: 140, drapeNote: 'Rendu profond de soirée, attention au sens du poil.', careNote: 'Vapeur verticale uniquement.', defaultSwatchId: 'soie-emeraude' },
  { id: 'tulle', label: 'Tulle brodé', pricePerMeterXof: 8000, pricePerMeterEur: 12.2, widthCm: 130, drapeNote: 'Volume aérien et transparence maîtrisée.', careNote: 'Pressing délicat.', defaultSwatchId: 'kente-royal' },
];

export const FASHION_SIZE_MULTIPLIERS: Record<string, { label: string; factor: number }> = {
  XS: { label: 'XS (34-36)', factor: 0.9 },
  S: { label: 'S (36-38)', factor: 0.95 },
  M: { label: 'M (38-40)', factor: 1.0 },
  L: { label: 'L (42-44)', factor: 1.1 },
  XL: { label: 'XL (46-48)', factor: 1.2 },
  XXL: { label: 'XXL+ (50+)', factor: 1.32 },
  ENFANT: { label: 'Enfant (6-12 ans)', factor: 0.65 },
};

export const FASHION_OCCASIONS = [
  'Mariage coutumier / Dot',
  'Mariage civil / Soirée gala',
  'Bureau chic / Direction',
  'Cocktail & Anniversaire',
  'Défilé / Shooting magazine',
  'Fête religieuse (Tabaski, Noël, Pâques)',
  'Tenue quotidienne moderne',
];

export const FASHION_NECKLINES = [
  'Col Mao officier',
  'Encolure bateau',
  'Col V sculpté',
  'Buste cœur / corset',
  'Asymétrique une épaule',
  'Encolure ronde brodée',
  'Revers tailleur pointu',
];

export const FASHION_SLEEVES = [
  'Sans manches',
  'Manches courtes ajustées',
  'Manches ballon / sculpturales',
  'Manches 3/4 fendues',
  'Manches longues cintrées',
  'Manches cloche / kimono',
];

export interface FabricCalculationResult {
  metersNeeded: number;
  yardsNeeded: number;
  pagnes6Yards: number;
  pagnes3Yards: number;
  pagnes2Yards: number;
  liningMeters: number;
  fabricWidthCm: number;
  patternSafetyMarginMeters: number;
  mercerie: string[];
  estimatedFabricCostXof: number;
  estimatedMercerieCostXof: number;
  estimatedLaborCostXof: number;
  totalProductionCostXof: number;
  recommendedSellingPriceXof: number;
  recommendedMarginPercent: number;
  recommendedDepositXof: number;
  estimatedFabricCostEur: number;
  totalProductionCostEur: number;
  recommendedSellingPriceEur: number;
  cuttingTip: string;
}

export function calculateFabricAndCost(input: {
  cutId: FashionGarmentCutId;
  fabricId: string;
  sizeCode: string;
  marginPercent?: number;
  hasMatchingPattern?: boolean;
  customFabricPricePerMeterXof?: number;
  customLaborXof?: number;
}): FabricCalculationResult {
  const cut = FASHION_GARMENT_CUTS.find((c) => c.id === input.cutId) || FASHION_GARMENT_CUTS[0];
  const fabric = FABRIC_CATALOG.find((f) => f.id === input.fabricId) || FABRIC_CATALOG[0];
  const sizeSpec = FASHION_SIZE_MULTIPLIERS[input.sizeCode] || FASHION_SIZE_MULTIPLIERS.M;
  const marginPct = Math.min(200, Math.max(20, Number(input.marginPercent ?? 55)));

  // Extra fabric allowance when width is narrow (<= 115 cm) or pattern matching is requested
  const widthFactor = fabric.widthCm <= 105 ? 1.16 : fabric.widthCm <= 120 ? 1.08 : 1.0;
  const patternSafetyMarginMeters = input.hasMatchingPattern !== false ? 0.5 : 0.25;

  const rawMeters = cut.baseMeters * sizeSpec.factor * widthFactor + patternSafetyMarginMeters;
  const metersNeeded = Math.round(rawMeters * 10) / 10;
  const yardsNeeded = Math.round((metersNeeded / 0.9144) * 10) / 10;

  const pagnes6Yards = Math.max(1, Math.ceil(yardsNeeded / 6));
  const pagnes3Yards = Math.max(1, Math.ceil(yardsNeeded / 3));
  const pagnes2Yards = Math.max(1, Math.ceil(yardsNeeded / 2));

  const liningMeters = Math.round(cut.liningMeters * sizeSpec.factor * 10) / 10;

  const unitPriceXof =
    typeof input.customFabricPricePerMeterXof === 'number' && input.customFabricPricePerMeterXof > 0
      ? input.customFabricPricePerMeterXof
      : fabric.pricePerMeterXof;

  const estimatedFabricCostXof = Math.round((metersNeeded * unitPriceXof) / 100) * 100;
  const estimatedMercerieCostXof = Math.round((liningMeters * 1500 + 2500 + (cut.defaultDifficulty === 'haute_couture' ? 4000 : 1500)) / 100) * 100;
  const estimatedLaborCostXof =
    typeof input.customLaborXof === 'number' && input.customLaborXof > 0
      ? Math.round(input.customLaborXof)
      : Math.round((cut.baseLaborXof * (sizeSpec.factor > 1.15 ? 1.15 : 1)) / 500) * 500;

  const totalProductionCostXof = estimatedFabricCostXof + estimatedMercerieCostXof + estimatedLaborCostXof;
  const recommendedSellingPriceXof = Math.round((totalProductionCostXof * (1 + marginPct / 100)) / 500) * 500;
  const recommendedDepositXof = Math.round((recommendedSellingPriceXof * 0.5) / 500) * 500;

  // Approximate XOF <-> EUR peg (655.957)
  const XOF_PER_EUR = 655.957;
  const estimatedFabricCostEur = Math.round((estimatedFabricCostXof / XOF_PER_EUR) * 100) / 100;
  const totalProductionCostEur = Math.round((totalProductionCostXof / XOF_PER_EUR) * 100) / 100;
  const recommendedSellingPriceEur = Math.round(recommendedSellingPriceXof / XOF_PER_EUR);

  const cuttingTip =
    fabric.id === 'wax' || fabric.id === 'kente' || fabric.id === 'kanvo'
      ? `Respectez le sens du droit-fil et alignez les bordures/rosaces sur le buste et le bas avant de couper (${patternSafetyMarginMeters} m de marge raccord incluse).`
      : fabric.id === 'velours'
        ? 'Coupez toutes les pièces dans le même sens du poil pour éviter les différences de reflet.'
        : `Laissez 1,5 à 2 cm de valeur de couture sur chaque pièce et repassez à la vapeur après chaque assemblage.`;

  return {
    metersNeeded,
    yardsNeeded,
    pagnes6Yards,
    pagnes3Yards,
    pagnes2Yards,
    liningMeters,
    fabricWidthCm: fabric.widthCm,
    patternSafetyMarginMeters,
    mercerie: cut.mercerie,
    estimatedFabricCostXof,
    estimatedMercerieCostXof,
    estimatedLaborCostXof,
    totalProductionCostXof,
    recommendedSellingPriceXof,
    recommendedMarginPercent: marginPct,
    recommendedDepositXof,
    estimatedFabricCostEur,
    totalProductionCostEur,
    recommendedSellingPriceEur,
    cuttingTip,
  };
}

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Génère une fiche technique & patron plat vectoriel SVG (0 crédit serveur, 100 % net à l'impression)
 */
export function buildFashionFlatPatternSvg(input: {
  cutId: FashionGarmentCutId;
  title?: string;
  countryLabel: string;
  fabricLabel: string;
  occasion: string;
  sizeCode: string;
  neckline?: string;
  sleeves?: string;
  accentColor?: string;
  primaryColor?: string;
  watermark?: string;
  calc: FabricCalculationResult;
}): string {
  const cut = FASHION_GARMENT_CUTS.find((c) => c.id === input.cutId) || FASHION_GARMENT_CUTS[0];
  const accent = /^#[0-9a-f]{3,8}$/i.test(input.accentColor || '') ? input.accentColor! : cut.defaultAccentHex;
  const primary = /^#[0-9a-f]{3,8}$/i.test(input.primaryColor || '') ? input.primaryColor! : '#0F172A';
  const title = escapeXml((input.title || cut.label).slice(0, 56));
  const subtitle = escapeXml(`${input.countryLabel} · ${input.fabricLabel} · Taille ${input.sizeCode} · ${input.occasion}`.slice(0, 90));
  const wm = escapeXml((input.watermark || '').slice(0, 40));

  // Front & back flat technical silhouette path per cut group
  const isWide = input.cutId === 'boubou_moderne' || input.cutId === 'agbada_royal' || input.cutId === 'kimono_fusion';
  const isMensTop = input.cutId === 'chemise_mao' || input.cutId === 'tailleur_cintre';
  const isTwoPiece = input.cutId === 'ensemble_deux_pieces';

  const drawGarment = (cx: number, isBack: boolean) => {
    if (isWide) {
      return `
        <path d="M ${cx - 88} 165 L ${cx - 32} 145 L ${cx} ${isBack ? 152 : 178} L ${cx + 32} 145 L ${cx + 88} 165 L ${cx + 106} 275 L ${cx + 76} 278 L ${cx + 72} 410 L ${cx - 72} 410 L ${cx - 76} 278 L ${cx - 106} 275 Z" fill="#ffffff" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M ${cx - 72} 388 L ${cx + 72} 388" stroke="${accent}" stroke-width="4"/>
        ${!isBack ? `<path d="M ${cx - 24} 148 L ${cx} 228 L ${cx + 24} 148" fill="none" stroke="${accent}" stroke-width="3.2"/>` : `<line x1="${cx}" y1="152" x2="${cx}" y2="410" stroke="#94a3b8" stroke-dasharray="4 4" stroke-width="1"/>`}
        <line x1="${cx - 46}" y1="168" x2="${cx - 46}" y2="410" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-width="1"/>
        <line x1="${cx + 46}" y1="168" x2="${cx + 46}" y2="410" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-width="1"/>
      `;
    }
    if (isMensTop) {
      return `
        <path d="M ${cx - 62} 160 L ${cx - 22} 142 L ${cx} ${isBack ? 148 : 162} L ${cx + 22} 142 L ${cx + 62} 160 L ${cx + 82} 280 L ${cx + 56} 284 L ${cx + 48} 215 L ${cx + 48} 350 L ${cx - 48} 350 L ${cx - 48} 215 L ${cx - 56} 284 L ${cx - 82} 280 Z" fill="#ffffff" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
        ${!isBack ? `<line x1="${cx}" y1="162" x2="${cx}" y2="350" stroke="${accent}" stroke-width="2.2"/><rect x="${cx + 12}" y="205" width="22" height="24" fill="none" stroke="${accent}" stroke-width="1.6"/>` : `<line x1="${cx - 48}" y1="176" x2="${cx + 48}" y2="176" stroke="#94a3b8" stroke-width="1.2"/>`}
      `;
    }
    if (isTwoPiece) {
      return `
        <path d="M ${cx - 52} 158 L ${cx - 20} 142 L ${cx} ${isBack ? 149 : 178} L ${cx + 20} 142 L ${cx + 52} 158 L ${cx + 68} 252 L ${cx + 48} 256 L ${cx + 42} 200 L ${cx + 44} 266 L ${cx - 44} 266 L ${cx - 42} 200 L ${cx - 48} 256 L ${cx - 68} 252 Z" fill="#ffffff" stroke="${primary}" stroke-width="2.1"/>
        <path d="M ${cx - 38} 274 L ${cx + 38} 274 L ${cx + 48} 410 L ${cx + 8} 410 L ${cx} 325 L ${cx - 8} 410 L ${cx - 48} 410 Z" fill="#ffffff" stroke="${primary}" stroke-width="2.1"/>
        <line x1="${cx - 38}" y1="274" x2="${cx + 38}" y2="274" stroke="${accent}" stroke-width="4"/>
      `;
    }
    // Dresses (sirene, evasee, caftan, compcard)
    const flare = input.cutId === 'robe_evasee' ? 88 : input.cutId === 'robe_sirene' ? 76 : 62;
    const knee = input.cutId === 'robe_sirene' ? 30 : 48;
    return `
      <path d="M ${cx - 44} 158 L ${cx - 18} 142 L ${cx} ${isBack ? 150 : 178} L ${cx + 18} 142 L ${cx + 44} 158 L ${cx + 58} 225 L ${cx + 38} 228 L ${cx + 34} 200 L ${cx + 28} 245 L ${cx + 44} 290 L ${cx + knee} 340 L ${cx + flare} 412 L ${cx - flare} 412 L ${cx - knee} 340 L ${cx - 44} 290 L ${cx - 28} 245 L ${cx - 34} 200 L ${cx - 38} 228 L ${cx - 58} 225 Z" fill="#ffffff" stroke="${primary}" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="${cx - 28}" y1="245" x2="${cx + 28}" y2="245" stroke="${accent}" stroke-width="3.5"/>
      <line x1="${cx - flare + 6}" y1="396" x2="${cx + flare - 6}" y2="396" stroke="${accent}" stroke-width="3"/>
      ${isBack ? `<line x1="${cx}" y1="152" x2="${cx}" y2="335" stroke="#94a3b8" stroke-dasharray="4 3" stroke-width="1.4"/>` : `<path d="M ${cx - 14} 186 Q ${cx - 10} 218 ${cx - 16} 245 M ${cx + 14} 186 Q ${cx + 10} 218 ${cx + 16} 245" fill="none" stroke="#94a3b8" stroke-width="1"/>`}
    `;
  };

  const mercerieLines = input.calc.mercerie
    .slice(0, 5)
    .map((m, idx) => `<text x="585" y="${288 + idx * 18}" font-family="system-ui, sans-serif" font-size="11" fill="#334155">• ${escapeXml(m.slice(0, 40))}</text>`)
    .join('');

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 500" width="880" height="500">',
    '<rect width="880" height="500" rx="16" fill="#FAF8F5"/>',
    `<rect x="0" y="0" width="880" height="82" rx="16" fill="${primary}"/>`,
    `<rect x="0" y="66" width="880" height="16" fill="${primary}"/>`,
    `<rect x="0" y="80" width="880" height="4" fill="${accent}"/>`,
    `<text x="28" y="38" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="#FFFFFF">FICHE TECHNIQUE &amp; PATRON PLAT — ${title}</text>`,
    `<text x="28" y="62" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#CBD5E1">${subtitle}</text>`,
    `<text x="852" y="36" text-anchor="end" font-family="ui-monospace, monospace" font-size="11" fill="${accent}">GENIIS ATELIER 3D · 0 CRÉDIT</text>`,
    // Drawing grid cards
    '<rect x="24" y="106" width="254" height="330" rx="10" fill="#FFFFFF" stroke="#E2E8F0"/>',
    '<rect x="294" y="106" width="254" height="330" rx="10" fill="#FFFFFF" stroke="#E2E8F0"/>',
    '<text x="151" y="128" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#475569">VUE FACE</text>',
    '<text x="421" y="128" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#475569">VUE DOS (ZIP / PINCES)</text>',
    drawGarment(151, false),
    drawGarment(421, true),
    // Specs panel
    '<rect x="566" y="106" width="290" height="330" rx="10" fill="#FFFFFF" stroke="#E2E8F0"/>',
    `<text x="585" y="132" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${primary}">MÉTRAGE &amp; APPROVISIONNEMENT</text>`,
    '<line x1="585" y1="142" x2="836" y2="142" stroke="#E2E8F0"/>',
    `<text x="585" y="164" font-family="system-ui, sans-serif" font-size="12" fill="#0F172A">Tissu principal : <tspan font-weight="700">${input.calc.metersNeeded} m</tspan> (${input.calc.yardsNeeded} yds)</text>`,
    `<text x="585" y="184" font-family="system-ui, sans-serif" font-size="12" fill="#0F172A">Pagnes (6 yds) : <tspan font-weight="700">${input.calc.pagnes6Yards}</tspan> · (2 yds) : ${input.calc.pagnes2Yards}</text>`,
    `<text x="585" y="204" font-family="system-ui, sans-serif" font-size="12" fill="#0F172A">Doublure : <tspan font-weight="700">${input.calc.liningMeters} m</tspan> · Laize ${input.calc.fabricWidthCm} cm</text>`,
    `<text x="585" y="224" font-family="system-ui, sans-serif" font-size="11" fill="#64748B">Col : ${escapeXml((input.neckline || 'Standard').slice(0, 32))}</text>`,
    `<text x="585" y="241" font-family="system-ui, sans-serif" font-size="11" fill="#64748B">Manches : ${escapeXml((input.sleeves || 'Standard').slice(0, 30))}</text>`,
    `<text x="585" y="268" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${primary}">MERCERIE REQUISE</text>`,
    mercerieLines,
    '<rect x="585" y="382" width="252" height="40" rx="8" fill="#F1F5F9"/>',
    `<text x="598" y="399" font-family="system-ui, sans-serif" font-size="10" fill="#475569">Prix vente conseillé (marge ${input.calc.recommendedMarginPercent}%)</text>`,
    `<text x="598" y="415" font-family="ui-monospace, monospace" font-size="13" font-weight="700" fill="${primary}">${input.calc.recommendedSellingPriceXof.toLocaleString('fr-FR')} FCFA (~${input.calc.recommendedSellingPriceEur} €)</text>`,
    // Footer
    `<text x="24" y="468" font-family="system-ui, sans-serif" font-size="10.5" fill="#64748B">${escapeXml(input.calc.cuttingTip.slice(0, 125))}</text>`,
    wm ? `<text x="440" y="285" text-anchor="middle" transform="rotate(-18 440 285)" font-family="system-ui, sans-serif" font-size="30" font-weight="700" fill="${primary}" fill-opacity="0.11">© ${wm}</text>` : '',
    '</svg>',
  ].join('');
}

// ============================================================================
// Beauté, Coiffure, Esthétique & Mannequinat (Visagisme & CompCard)
// ============================================================================

export const BEAUTY_FACE_SHAPES = [
  { id: 'ovale', label: 'Ovale (équilibré)' },
  { id: 'rond', label: 'Rond (joues douces)' },
  { id: 'carre', label: 'Carré (mâchoire marquée)' },
  { id: 'coeur', label: 'Cœur (front large, menton fin)' },
  { id: 'allonge', label: 'Allongé / Rectangulaire' },
];

export const BEAUTY_HAIR_TYPES = [
  { id: 'crepus_4c', label: 'Crépus 4C / Naturels' },
  { id: 'frises_3c_4a', label: 'Frisés / Bouclés 3C–4A' },
  { id: 'tresses_protectrices', label: 'Tresses, Knotless, Cornrows' },
  { id: 'locks', label: 'Locks / Sisterlocks / Retwist' },
  { id: 'perruque_lace', label: 'Perruque Lace / Closure' },
  { id: 'lisses_ondules', label: 'Lisses / Ondulés' },
];

export const BEAUTY_SKIN_TONES = [
  { id: 'ebene_profond', label: 'Ébène profond (sous-ton chaud/neutre)' },
  { id: 'chocolat_dore', label: 'Chocolat / Cacao doré' },
  { id: 'caramel', label: 'Caramel / Ambre' },
  { id: 'claire_doree', label: 'Claire dorée / Méditerranéenne' },
  { id: 'porcelaine', label: 'Claire rosée / Neutre' },
];

export function generateVisagismPlan(input: {
  faceShape: string;
  hairType: string;
  skinTone: string;
  occasion: string;
  outfitColors?: string;
}): {
  hairstyles: string[];
  makeupLook: string[];
  nailArt: string[];
  careRoutine: string[];
  priceHintXof: string;
  whatsappPitch: string;
} {
  const faceTips: Record<string, string[]> = {
    ovale: ['Presque toutes les coupes subliment l’ovale : Knotless mi-longues raie centrale', 'Chignon bas sculpté avec baby hairs discrets', 'Carré wavy / Bob lace court au menton'],
    rond: ['Tresses longues dégradées ou queue de cheval haute pour allonger', 'Nattes collées verticales (Fulani / Stitch braids) vers l’arrière', 'Volume sur le sommet + mèches encadrant les joues'],
    carre: ['Boucles souples, Boho Knotless braids avec pointes ondulées', 'Frange rideau légère ou raie latérale pour adoucir la mâchoire', 'Afro puff haut ou locks en cascade'],
    coeur: ['Carré long au niveau de la clavicule ou twists volumineux en bas', 'Braid bob épais sous le menton', 'Demi-attache naturelle dégageant le regard'],
    allonge: ['Volume latéral : Twist-out, passion twists épaisses ou afro sculpté', 'Frange douce ou bandeau assorti au pagne', 'Perruque bouclée mi-longue à étages'],
  };

  const skinMakeup: Record<string, string[]> = {
    ebene_profond: ['Teint lumineux satiné (anti-grisaillement, base hydratante)', 'Regard bronze, or cuivré ou prune irisé', 'Lèvres gloss caramel-chocolat ou bordeaux profond'],
    chocolat_dore: ['Finition peau de velours dorée + highlighter champagne', 'Smoky chaud terre de Sienne / or doux', 'Lèvres nude cacao ou corail soutenu'],
    caramel: ['Blush abricot/terracotta subtil', 'Eyeliner graphique fin + fard cuivre', 'Lèvres rose bois ou rouge brique'],
    claire_doree: ['Glow miel léger + sourcils structurés naturels', 'Fards sable, bronze et vert émeraude selon tenue', 'Lèvres pêche ou nude rosé'],
    porcelaine: ['Teint frais aérien + correcteur ciblé', 'Palette taupe, rose poudré ou champagne', 'Lèvres bois de rose ou rouge cerise'],
  };

  const nailIdeas =
    input.occasion.toLowerCase().includes('mariage')
      ? ['French amande nacrée avec micro-strass dorés', 'Baby-boomer laiteux + accent marbre or 24k', 'Nude rosé gloss ultra-élégant assorti aux alliances']
      : ['Amande nude / terracotta brillante', 'Chrome perle subtil ou vert émeraude', 'Minimaliste lignes dorées assorties au pagne'];

  const careRoutine = [
    'Préparation cuir chevelu (huile légère jojoba/ricin) 48h avant la pose.',
    'Hydratation intense peau (sérum + base matifiante zone T) idéale climat humide.',
    'Fixateur longue tenue résistant chaleur et photos flash.',
  ];

  return {
    hairstyles: faceTips[input.faceShape] || faceTips.ovale,
    makeupLook: skinMakeup[input.skinTone] || skinMakeup.chocolat_dore,
    nailArt: nailIdeas,
    careRoutine,
    priceHintXof: input.occasion.toLowerCase().includes('mariage')
      ? 'Forfait Mariée Complet (Coiffure + Maquillage + Ongles) : 45 000 – 95 000 FCFA'
      : 'Prestation Studio (Coiffure + Glow) : 15 000 – 35 000 FCFA',
    whatsappPitch: `Bonjour ✨ Voici notre proposition personnalisée pour votre ${input.occasion}${input.outfitColors ? ` (harmonie ${input.outfitColors})` : ''} : ${(faceTips[input.faceShape] || faceTips.ovale)[0]} + maquillage longue tenue résistant à la chaleur. Souhaitez-vous bloquer votre créneau avec un acompte ?`,
  };
}
