// ============================================================================
// Geniis — Socle BIM 2D↔3D BTP & Arsenal Peinture 3D (Partagé Front + Back)
// Plans 2D->3D multi-niveaux infinis, textures PBR procédurales, assets,
// quantitatif ciment/fers/outils & calculateur Peintre 3D.
// ============================================================================

export type BtpFeatureKey =
  | 'hdRealisticMode'
  | 'assetPackInterior'
  | 'assetPackPremiumExterior'
  | 'glbCustomImport'
  | 'aiSketch2dTo3d'
  | 'aiMarketPriceLookup'
  | 'painterProArsenal'
  | 'painterAiSimulation';

export type BtpFeaturePricingMap = Record<BtpFeatureKey, number>;

export const DEFAULT_BTP_FEATURE_PRICING: BtpFeaturePricingMap = {
  hdRealisticMode: 1,
  assetPackInterior: 0,
  assetPackPremiumExterior: 0.5,
  glbCustomImport: 0.5,
  aiSketch2dTo3d: 1,
  aiMarketPriceLookup: 0.5,
  painterProArsenal: 0,
  painterAiSimulation: 1,
};

export interface BtpFeatureMetadata {
  key: BtpFeatureKey;
  label: string;
  description: string;
}

export const BTP_FEATURE_CATALOG: BtpFeatureMetadata[] = [
  {
    key: 'hdRealisticMode',
    label: 'Mode 3D Ultra-Réaliste (PBR & Ombres HDR)',
    description: 'Rendu photoréaliste temps réel avec réflexions environnement, ombres douces PCF et matériaux physiques.',
  },
  {
    key: 'assetPackInterior',
    label: 'Pack Assets Intérieurs (Salon, Chambre, Cuisine, Douche, Bureau)',
    description: 'Meubles et équipements intérieurs 3D complets (0 = Gratuit par défaut).',
  },
  {
    key: 'assetPackPremiumExterior',
    label: 'Pack Assets Premium (Piscine, Garage/Véhicules, Jardin, Clôture)',
    description: 'Piscines, voitures, palmiers, salons de véranda et éclairages extérieurs.',
  },
  {
    key: 'glbCustomImport',
    label: 'Import Modèles 3D Externes (.GLB / .GLTF / .OBJ)',
    description: 'Importer ses propres objets 3D personnalisés dans la scène.',
  },
  {
    key: 'aiSketch2dTo3d',
    label: 'Extraction IA Plan 2D / Croquis main → 3D',
    description: 'Analyse intelligente d’une photo ou d’un dessin papier pour générer murs, portes et pièces 3D.',
  },
  {
    key: 'aiMarketPriceLookup',
    label: 'Recherche IA Prix Actuels du Pays (Web)',
    description: 'Interrogation en direct des prix locaux (ciment, fers, gravier, peinture, main-d’œuvre) par pays.',
  },
  {
    key: 'painterProArsenal',
    label: 'Arsenal Peintre 3D Pro (Calculateur Pots & Outils)',
    description: 'Simulateur 3D murs + devis exact pots 5L/15L/20L, enduit, sous-couche et outillage.',
  },
  {
    key: 'painterAiSimulation',
    label: 'Simulation Peinture IA sur Photo Client',
    description: 'Application photoréaliste par IA de la teinte et finition choisies sur une vraie photo.',
  },
];

export type BtpWallMaterialType =
  | 'agglos_15'
  | 'agglos_20'
  | 'brique_rouge'
  | 'beton_arme'
  | 'placo_ba13'
  | 'pierre'
  | 'bois'
  | 'verre'
  | 'cloture';

export type BtpTexturePresetId =
  | 'peinture_lisse'
  | 'enduit_gratt'
  | 'beton_cire'
  | 'brique_rouge'
  | 'parpaing_brut'
  | 'pierre_taille'
  | 'carrelage_marbre'
  | 'carrelage_gris'
  | 'carrelage_terracotta'
  | 'mosaique_piscine'
  | 'parquet_chene'
  | 'parquet_noyer'
  | 'gazon_jardin'
  | 'pave_cour'
  | 'gravier_cour'
  | 'tuiles_terre'
  | 'tole_bac_acier'
  | 'bois_lame';

export interface BtpTexturePreset {
  id: BtpTexturePresetId;
  label: string;
  category: 'mur' | 'sol' | 'toit' | 'exterieur';
  baseHex: string;
  secondaryHex: string;
  roughness: number;
  metalness: number;
  repeatScale: number;
  bumpScale: number;
}

export const BTP_TEXTURE_PRESETS: BtpTexturePreset[] = [
  { id: 'peinture_lisse', label: 'Peinture Lisse / Satinée', category: 'mur', baseHex: '#F3EFE6', secondaryHex: '#EAE4D7', roughness: 0.52, metalness: 0.02, repeatScale: 2, bumpScale: 0.01 },
  { id: 'enduit_gratt', label: 'Enduit Gratté Façade', category: 'mur', baseHex: '#E5DCCB', secondaryHex: '#CFC2AC', roughness: 0.88, metalness: 0.0, repeatScale: 4, bumpScale: 0.045 },
  { id: 'beton_cire', label: 'Béton Ciré / Armé', category: 'mur', baseHex: '#9EA4AA', secondaryHex: '#7E858C', roughness: 0.62, metalness: 0.04, repeatScale: 2, bumpScale: 0.025 },
  { id: 'brique_rouge', label: 'Brique Rouge Terre Cuite', category: 'mur', baseHex: '#A64D36', secondaryHex: '#D5C7BA', roughness: 0.85, metalness: 0.0, repeatScale: 3, bumpScale: 0.05 },
  { id: 'parpaing_brut', label: 'Agglos / Parpaings Apparents', category: 'mur', baseHex: '#8C9298', secondaryHex: '#696F75', roughness: 0.92, metalness: 0.0, repeatScale: 2.5, bumpScale: 0.06 },
  { id: 'pierre_taille', label: 'Pierre de Taille / Parement', category: 'mur', baseHex: '#C9B99F', secondaryHex: '#9B8A72', roughness: 0.82, metalness: 0.0, repeatScale: 2.5, bumpScale: 0.055 },
  { id: 'carrelage_marbre', label: 'Carrelage Marbre 60×60', category: 'sol', baseHex: '#F6F4EF', secondaryHex: '#C8C1B4', roughness: 0.18, metalness: 0.06, repeatScale: 3, bumpScale: 0.015 },
  { id: 'carrelage_gris', label: 'Carrelage Grès Cérame Gris', category: 'sol', baseHex: '#6B7280', secondaryHex: '#4B5563', roughness: 0.34, metalness: 0.05, repeatScale: 3.5, bumpScale: 0.02 },
  { id: 'carrelage_terracotta', label: 'Carrelage Terracotta / Véranda', category: 'sol', baseHex: '#BC6A47', secondaryHex: '#8C4B30', roughness: 0.55, metalness: 0.02, repeatScale: 4, bumpScale: 0.025 },
  { id: 'mosaique_piscine', label: 'Mosaïque Piscine Azur', category: 'exterieur', baseHex: '#1D8AC4', secondaryHex: '#E0F2FE', roughness: 0.16, metalness: 0.08, repeatScale: 6, bumpScale: 0.02 },
  { id: 'parquet_chene', label: 'Parquet Chêne Naturel', category: 'sol', baseHex: '#B88754', secondaryHex: '#8F6235', roughness: 0.44, metalness: 0.02, repeatScale: 3, bumpScale: 0.025 },
  { id: 'parquet_noyer', label: 'Parquet Noyer Prestige', category: 'sol', baseHex: '#634025', secondaryHex: '#422814', roughness: 0.38, metalness: 0.03, repeatScale: 3, bumpScale: 0.025 },
  { id: 'gazon_jardin', label: 'Gazon Naturel Jardin', category: 'exterieur', baseHex: '#4E8C44', secondaryHex: '#3B6F32', roughness: 0.94, metalness: 0.0, repeatScale: 5, bumpScale: 0.05 },
  { id: 'pave_cour', label: 'Pavés Autobloquants Cour', category: 'exterieur', baseHex: '#9A8E83', secondaryHex: '#71675E', roughness: 0.86, metalness: 0.0, repeatScale: 5, bumpScale: 0.04 },
  { id: 'gravier_cour', label: 'Gravier Concassé Cour', category: 'exterieur', baseHex: '#A7ACB2', secondaryHex: '#7A8087', roughness: 0.92, metalness: 0.0, repeatScale: 6, bumpScale: 0.06 },
  { id: 'tuiles_terre', label: 'Toit Tuiles Terre Cuite', category: 'toit', baseHex: '#AE4C31', secondaryHex: '#7C321E', roughness: 0.68, metalness: 0.04, repeatScale: 4, bumpScale: 0.06 },
  { id: 'tole_bac_acier', label: 'Toit Tôle Bac Acier Nervurée', category: 'toit', baseHex: '#365872', secondaryHex: '#233B4E', roughness: 0.32, metalness: 0.72, repeatScale: 5, bumpScale: 0.05 },
  { id: 'bois_lame', label: 'Bois Bardage / Pergola', category: 'mur', baseHex: '#9E6E3E', secondaryHex: '#6E4822', roughness: 0.65, metalness: 0.0, repeatScale: 3, bumpScale: 0.035 },
];

export interface BtpWallElement {
  id: string;
  levelIndex: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thicknessM: number;
  heightM: number;
  wallType: BtpWallMaterialType;
  textureId: BtpTexturePresetId;
  paintHex: string;
  exteriorTextureId?: BtpTexturePresetId;
  exteriorColorHex?: string;
  finish: 'mat' | 'satin' | 'velours' | 'brut';
  isFence?: boolean;
}

export interface BtpColumnElement {
  id: string;
  levelIndex: number;
  x: number;
  z: number;
  widthM: number;
  depthM: number;
  heightM: number;
  shape: 'square' | 'round';
  colorHex: string;
}

export type BtpOpeningKind =
  | 'door_single'
  | 'door_double'
  | 'window_standard'
  | 'window_bay'
  | 'garage_door'
  | 'gate_portal'
  | 'arch';

export interface BtpOpeningElement {
  id: string;
  wallId: string;
  levelIndex: number;
  kind: BtpOpeningKind;
  offsetRatio: number; // 0.1..0.9 along wall
  widthM: number;
  heightM: number;
  sillHeightM: number;
  frameColorHex: string;
}

export type BtpZoneType =
  | 'salon'
  | 'chambre'
  | 'cuisine'
  | 'douche'
  | 'bureau'
  | 'veranda'
  | 'terrasse'
  | 'balcon'
  | 'cour'
  | 'jardin'
  | 'piscine'
  | 'garage';

export interface BtpRoomZone {
  id: string;
  levelIndex: number;
  label: string;
  zoneType: BtpZoneType;
  x: number; // center X (m)
  z: number; // center Z (m)
  widthM: number;
  depthM: number;
  floorTextureId: BtpTexturePresetId;
  floorColorHex: string;
}

export type BtpRoofStyle = 'flat_dalle' | 'one_slope' | 'two_slope' | 'four_slope' | 'pergola';
export type BtpRoofCovering = 'tuiles_terre' | 'tole_bac_acier' | 'dalle_beton' | 'bois_pergola';

export interface BtpRoofElement {
  id: string;
  levelIndex: number;
  style: BtpRoofStyle;
  covering: BtpRoofCovering;
  colorHex: string;
  x: number;
  z: number;
  widthM: number;
  depthM: number;
  pitchDeg: number;
  overhangM: number;
}

export interface BtpStairElement {
  id: string;
  levelIndex: number;
  style: 'straight' | 'l_turn' | 'spiral';
  x: number;
  z: number;
  widthM: number;
  runM: number;
  rotationDeg: number;
  material: 'beton' | 'bois' | 'metal';
}

export interface BtpPipeElement {
  id: string;
  levelIndex: number;
  system: 'eau_potable' | 'evacuation_pvc' | 'electrique' | 'clim';
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  diameterMm: number;
}

export type BtpAssetCategory =
  | 'bureau'
  | 'chambre'
  | 'salon'
  | 'douche'
  | 'cuisine'
  | 'veranda_terrasse'
  | 'cour_jardin'
  | 'piscine'
  | 'garage'
  | 'cloture_portail'
  | 'custom_glb';

export interface BtpAssetCatalogItem {
  id: string;
  label: string;
  category: BtpAssetCategory;
  categoryLabel: string;
  tierCategory: 'free' | 'interior_pack' | 'premium_exterior';
  defaultWidthM: number;
  defaultHeightM: number;
  defaultDepthM: number;
  defaultColorHex: string;
}

export const BTP_ASSET_CATALOG: BtpAssetCatalogItem[] = [
  // Bureau
  { id: 'desk_exec', label: 'Bureau Direction + Écran', category: 'bureau', categoryLabel: 'Bureau', tierCategory: 'free', defaultWidthM: 1.6, defaultHeightM: 0.76, defaultDepthM: 0.8, defaultColorHex: '#7A502F' },
  { id: 'chair_ergo', label: 'Chaise Ergonomique', category: 'bureau', categoryLabel: 'Bureau', tierCategory: 'interior_pack', defaultWidthM: 0.62, defaultHeightM: 1.1, defaultDepthM: 0.62, defaultColorHex: '#1F2937' },
  { id: 'shelf_office', label: 'Bibliothèque / Rangement', category: 'bureau', categoryLabel: 'Bureau', tierCategory: 'interior_pack', defaultWidthM: 1.2, defaultHeightM: 1.9, defaultDepthM: 0.4, defaultColorHex: '#8F6235' },
  // Chambre
  { id: 'bed_double', label: 'Lit Double (180×200)', category: 'chambre', categoryLabel: 'Chambre', tierCategory: 'free', defaultWidthM: 1.9, defaultHeightM: 0.95, defaultDepthM: 2.1, defaultColorHex: '#E7E0D4' },
  { id: 'wardrobe_std', label: 'Armoire Dressing', category: 'chambre', categoryLabel: 'Chambre', tierCategory: 'interior_pack', defaultWidthM: 1.8, defaultHeightM: 2.15, defaultDepthM: 0.6, defaultColorHex: '#A07042' },
  { id: 'nightstand', label: 'Chevet + Lampe', category: 'chambre', categoryLabel: 'Chambre', tierCategory: 'interior_pack', defaultWidthM: 0.5, defaultHeightM: 0.75, defaultDepthM: 0.45, defaultColorHex: '#7B5434' },
  // Salon
  { id: 'sofa_l', label: 'Canapé d’Angle Salon', category: 'salon', categoryLabel: 'Salon', tierCategory: 'free', defaultWidthM: 2.5, defaultHeightM: 0.85, defaultDepthM: 1.7, defaultColorHex: '#475569' },
  { id: 'coffee_table', label: 'Table Basse Salon', category: 'salon', categoryLabel: 'Salon', tierCategory: 'free', defaultWidthM: 1.1, defaultHeightM: 0.42, defaultDepthM: 0.65, defaultColorHex: '#8C5E35' },
  { id: 'tv_unit', label: 'Meuble TV + Écran 65"', category: 'salon', categoryLabel: 'Salon', tierCategory: 'interior_pack', defaultWidthM: 2.0, defaultHeightM: 1.35, defaultDepthM: 0.45, defaultColorHex: '#1E293B' },
  // Douche / WC
  { id: 'shower_glass', label: 'Douche Vitrée Italienne', category: 'douche', categoryLabel: 'Douche & WC', tierCategory: 'free', defaultWidthM: 1.1, defaultHeightM: 2.1, defaultDepthM: 1.1, defaultColorHex: '#E2E8F0' },
  { id: 'wc_toilet', label: 'WC Céramique', category: 'douche', categoryLabel: 'Douche & WC', tierCategory: 'free', defaultWidthM: 0.45, defaultHeightM: 0.8, defaultDepthM: 0.68, defaultColorHex: '#F8FAFC' },
  { id: 'vanity_sink', label: 'Meuble Lavabo + Miroir', category: 'douche', categoryLabel: 'Douche & WC', tierCategory: 'interior_pack', defaultWidthM: 0.9, defaultHeightM: 1.85, defaultDepthM: 0.5, defaultColorHex: '#CBD5E1' },
  { id: 'bathtub', label: 'Baignoire Îlot', category: 'douche', categoryLabel: 'Douche & WC', tierCategory: 'interior_pack', defaultWidthM: 1.75, defaultHeightM: 0.6, defaultDepthM: 0.8, defaultColorHex: '#FFFFFF' },
  // Cuisine
  { id: 'kitchen_counter', label: 'Comptoir Cuisine + Évier', category: 'cuisine', categoryLabel: 'Cuisine', tierCategory: 'free', defaultWidthM: 2.4, defaultHeightM: 0.92, defaultDepthM: 0.65, defaultColorHex: '#E5E7EB' },
  { id: 'kitchen_island', label: 'Îlot Central Marbre', category: 'cuisine', categoryLabel: 'Cuisine', tierCategory: 'interior_pack', defaultWidthM: 2.0, defaultHeightM: 0.92, defaultDepthM: 0.95, defaultColorHex: '#D1D5DB' },
  { id: 'fridge_double', label: 'Réfrigérateur Américain', category: 'cuisine', categoryLabel: 'Cuisine', tierCategory: 'interior_pack', defaultWidthM: 0.92, defaultHeightM: 1.85, defaultDepthM: 0.72, defaultColorHex: '#94A3B8' },
  { id: 'dining_table', label: 'Table à Manger + 4 Chaises', category: 'cuisine', categoryLabel: 'Cuisine', tierCategory: 'interior_pack', defaultWidthM: 1.8, defaultHeightM: 0.76, defaultDepthM: 1.1, defaultColorHex: '#7B4E2D' },
  // Véranda / Terrasse
  { id: 'patio_lounger', label: 'Transat + Parasol Terrasse', category: 'veranda_terrasse', categoryLabel: 'Véranda & Terrasse', tierCategory: 'free', defaultWidthM: 1.8, defaultHeightM: 2.3, defaultDepthM: 1.8, defaultColorHex: '#C2854E' },
  { id: 'veranda_set', label: 'Salon Véranda Rotin', category: 'veranda_terrasse', categoryLabel: 'Véranda & Terrasse', tierCategory: 'premium_exterior', defaultWidthM: 2.2, defaultHeightM: 0.8, defaultDepthM: 1.8, defaultColorHex: '#8E6239' },
  // Cour / Jardin
  { id: 'palm_tree', label: 'Palmier Tropical', category: 'cour_jardin', categoryLabel: 'Cour & Jardin', tierCategory: 'free', defaultWidthM: 2.2, defaultHeightM: 4.5, defaultDepthM: 2.2, defaultColorHex: '#2E7D32' },
  { id: 'garden_tree', label: 'Arbre Feuillu Jardin', category: 'cour_jardin', categoryLabel: 'Cour & Jardin', tierCategory: 'free', defaultWidthM: 2.6, defaultHeightM: 4.0, defaultDepthM: 2.6, defaultColorHex: '#3B7A38' },
  { id: 'hedge_bush', label: 'Haie / Massif Floral', category: 'cour_jardin', categoryLabel: 'Cour & Jardin', tierCategory: 'premium_exterior', defaultWidthM: 2.0, defaultHeightM: 1.0, defaultDepthM: 0.7, defaultColorHex: '#3F8F39' },
  // Piscine
  { id: 'pool_deck', label: 'Bassin Piscine Équipé (6×3,5 m)', category: 'piscine', categoryLabel: 'Piscine', tierCategory: 'premium_exterior', defaultWidthM: 6.0, defaultHeightM: 0.25, defaultDepthM: 3.5, defaultColorHex: '#0EA5E9' },
  // Garage
  { id: 'car_suv', label: 'Véhicule SUV 3D', category: 'garage', categoryLabel: 'Garage', tierCategory: 'premium_exterior', defaultWidthM: 1.9, defaultHeightM: 1.6, defaultDepthM: 4.4, defaultColorHex: '#334155' },
  { id: 'moto_sport', label: 'Moto 3D', category: 'garage', categoryLabel: 'Garage', tierCategory: 'premium_exterior', defaultWidthM: 0.75, defaultHeightM: 1.1, defaultDepthM: 2.0, defaultColorHex: '#DC2626' },
  // Clôture / Portail
  { id: 'portal_pillar', label: 'Portail Motorisé + Piliers', category: 'cloture_portail', categoryLabel: 'Clôture & Portail', tierCategory: 'premium_exterior', defaultWidthM: 4.0, defaultHeightM: 2.1, defaultDepthM: 0.45, defaultColorHex: '#334155' },
];

export interface BtpPlacedAsset {
  id: string;
  levelIndex: number;
  catalogId: string;
  category: BtpAssetCategory;
  label: string;
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  scale: number;
  colorHex: string;
  customModelName?: string;
  customModelFormat?: 'glb' | 'gltf' | 'obj';
  /** Session-only object URL or compact inline GLB if user chose to bundle small asset */
  customModelUrl?: string;
}

export type BtpLightKind =
  | 'spot_encastre'
  | 'lustre'
  | 'applique'
  | 'ruban_led'
  | 'lampadaire'
  | 'projecteur_piscine';

export interface BtpLightElement {
  id: string;
  levelIndex: number;
  kind: BtpLightKind;
  x: number;
  y: number;
  z: number;
  colorHex: string;
  intensity: number; // 0..5
  kelvin: number; // 2700..6500
  enabled: boolean;
}

export interface BtpDimensionLine {
  id: string;
  levelIndex: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  label?: string;
}

export interface BtpBuildingLevel {
  index: number; // -1 sous-sol, 0 RDC, 1 R+1, 2 R+2...
  name: string;
  ceilingHeightM: number;
  slabThicknessM: number;
  floorTextureId: BtpTexturePresetId;
  floorColorHex: string;
}

export interface BtpUnderlay2D {
  imageDataUrl: string;
  scaleMetersPerPixel: number;
  offsetX: number;
  offsetZ: number;
  opacity: number;
  rotationDeg: number;
}

export interface BtpCountryMarketPrices {
  country: string;
  city: string;
  currencyCode: string;
  xofRateFactor: number; // 1 for XOF countries, conversion if EUR/USD/etc
  cementBag50kgXof: number;
  rebar12mBarAvgXof: number;
  aggloBlock15UnitXof: number;
  sandM3Xof: number;
  gravelM3Xof: number;
  tileM2Xof: number;
  roofSheetM2Xof: number;
  paintBucket15LXof: number;
  primerBucket15LXof: number;
  puttyBag25kgXof: number;
  masonDailyLaborXof: number;
  painterLaborM2Xof: number;
  sources: Array<{ title: string; url: string }>;
  summaryNote: string;
  fetchedAt: string;
  isLiveWebGrounded: boolean;
}

export interface PainterWallSegment {
  id: string;
  label: string;
  lengthM: number;
  heightM: number;
  openingsM2: number;
  colorHex: string;
  finish: 'mat' | 'satin' | 'velours' | 'laque' | 'enduit';
  coats: number;
  includePrimer: boolean;
  includePutty: boolean;
}

export interface PainterTilingConfig {
  layout: 'straight' | 'diagonal' | 'herringbone';
  sizePreset: '30x30' | '45x45' | '60x60' | '20x60' | '60x120';
  tileHex: string;
  groutHex: string;
  wastePercent: number;
  cartonPriceXof: number;
  laborPerM2Xof: number;
}

export interface PainterProProjectState {
  roomLengthM: number;
  roomWidthM: number;
  ceilingHeightM: number;
  paintCeiling: boolean;
  ceilingColorHex: string;
  wastePercent: number;
  coverageM2PerL: number;
  applicationTool: 'rouleau_antigoutte' | 'pistolet_airless' | 'brosse_effet';
  walls: PainterWallSegment[];
  wallPhotoUrl?: string | null;
  photoOpacity?: number;
  tilingConfig?: PainterTilingConfig;
}

export interface BtpBuildingProject {
  id: string;
  name: string;
  clientName: string;
  clientPhone: string;
  country: string;
  city: string;
  plotWidthM: number;
  plotDepthM: number;
  activeLevelIndex: number;
  sunHour: number; // 6..20
  sunAzimuthDeg: number; // 0..360
  showPipesXray: boolean;
  showRoofs: boolean;
  levels: BtpBuildingLevel[];
  walls: BtpWallElement[];
  columns: BtpColumnElement[];
  openings: BtpOpeningElement[];
  rooms: BtpRoomZone[];
  roofs: BtpRoofElement[];
  stairs: BtpStairElement[];
  pipes: BtpPipeElement[];
  assets: BtpPlacedAsset[];
  lights: BtpLightElement[];
  dimensions: BtpDimensionLine[];
  underlay2d?: BtpUnderlay2D | null;
  marketPrices?: BtpCountryMarketPrices | null;
  painterState: PainterProProjectState;
  unlockedFeatures: BtpFeatureKey[];
  status: 'etude' | 'devis' | 'chantier' | 'livre';
  createdAt: string;
  updatedAt: string;
}

export const BTP_COUNTRY_BASELINES: Array<{
  country: string;
  defaultCity: string;
  currencyCode: string;
  cementBag50kgXof: number;
  rebar12mBarAvgXof: number;
  aggloBlock15UnitXof: number;
  sandM3Xof: number;
  gravelM3Xof: number;
  tileM2Xof: number;
  roofSheetM2Xof: number;
  paintBucket15LXof: number;
  primerBucket15LXof: number;
  puttyBag25kgXof: number;
  masonDailyLaborXof: number;
  painterLaborM2Xof: number;
}> = [
  {
    country: 'Bénin',
    defaultCity: 'Cotonou',
    currencyCode: 'FCFA',
    cementBag50kgXof: 4400,
    rebar12mBarAvgXof: 4800,
    aggloBlock15UnitXof: 360,
    sandM3Xof: 12000,
    gravelM3Xof: 22000,
    tileM2Xof: 5500,
    roofSheetM2Xof: 5200,
    paintBucket15LXof: 28500,
    primerBucket15LXof: 19000,
    puttyBag25kgXof: 8500,
    masonDailyLaborXof: 6000,
    painterLaborM2Xof: 1600,
  },
  {
    country: 'Côte d’Ivoire',
    defaultCity: 'Abidjan',
    currencyCode: 'FCFA',
    cementBag50kgXof: 4800,
    rebar12mBarAvgXof: 5200,
    aggloBlock15UnitXof: 400,
    sandM3Xof: 13500,
    gravelM3Xof: 24000,
    tileM2Xof: 6200,
    roofSheetM2Xof: 5800,
    paintBucket15LXof: 32000,
    primerBucket15LXof: 21000,
    puttyBag25kgXof: 9200,
    masonDailyLaborXof: 7000,
    painterLaborM2Xof: 1800,
  },
  {
    country: 'Sénégal',
    defaultCity: 'Dakar',
    currencyCode: 'FCFA',
    cementBag50kgXof: 4200,
    rebar12mBarAvgXof: 5100,
    aggloBlock15UnitXof: 380,
    sandM3Xof: 13000,
    gravelM3Xof: 23500,
    tileM2Xof: 6500,
    roofSheetM2Xof: 5600,
    paintBucket15LXof: 31000,
    primerBucket15LXof: 20500,
    puttyBag25kgXof: 9000,
    masonDailyLaborXof: 7500,
    painterLaborM2Xof: 1900,
  },
  {
    country: 'Togo',
    defaultCity: 'Lomé',
    currencyCode: 'FCFA',
    cementBag50kgXof: 4300,
    rebar12mBarAvgXof: 4700,
    aggloBlock15UnitXof: 350,
    sandM3Xof: 11500,
    gravelM3Xof: 21000,
    tileM2Xof: 5400,
    roofSheetM2Xof: 5100,
    paintBucket15LXof: 27500,
    primerBucket15LXof: 18500,
    puttyBag25kgXof: 8200,
    masonDailyLaborXof: 5800,
    painterLaborM2Xof: 1500,
  },
  {
    country: 'Cameroun',
    defaultCity: 'Douala',
    currencyCode: 'FCFA',
    cementBag50kgXof: 5100,
    rebar12mBarAvgXof: 5400,
    aggloBlock15UnitXof: 420,
    sandM3Xof: 14000,
    gravelM3Xof: 25000,
    tileM2Xof: 6500,
    roofSheetM2Xof: 5900,
    paintBucket15LXof: 33000,
    primerBucket15LXof: 22000,
    puttyBag25kgXof: 9500,
    masonDailyLaborXof: 6500,
    painterLaborM2Xof: 1750,
  },
  {
    country: 'France',
    defaultCity: 'Paris',
    currencyCode: 'FCFA (équiv.)',
    cementBag50kgXof: 9500,
    rebar12mBarAvgXof: 8200,
    aggloBlock15UnitXof: 1300,
    sandM3Xof: 39000,
    gravelM3Xof: 42000,
    tileM2Xof: 16500,
    roofSheetM2Xof: 15000,
    paintBucket15LXof: 82000,
    primerBucket15LXof: 52000,
    puttyBag25kgXof: 22000,
    masonDailyLaborXof: 118000,
    painterLaborM2Xof: 19500,
  },
];

export function getCountryBaselinePrices(country: string): BtpCountryMarketPrices {
  const found =
    BTP_COUNTRY_BASELINES.find((c) => c.country.toLowerCase() === (country || '').trim().toLowerCase()) ||
    BTP_COUNTRY_BASELINES[0];
  return {
    country: found.country,
    city: found.defaultCity,
    currencyCode: found.currencyCode,
    xofRateFactor: 1,
    cementBag50kgXof: found.cementBag50kgXof,
    rebar12mBarAvgXof: found.rebar12mBarAvgXof,
    aggloBlock15UnitXof: found.aggloBlock15UnitXof,
    sandM3Xof: found.sandM3Xof,
    gravelM3Xof: found.gravelM3Xof,
    tileM2Xof: found.tileM2Xof,
    roofSheetM2Xof: found.roofSheetM2Xof,
    paintBucket15LXof: found.paintBucket15LXof,
    primerBucket15LXof: found.primerBucket15LXof,
    puttyBag25kgXof: found.puttyBag25kgXof,
    masonDailyLaborXof: found.masonDailyLaborXof,
    painterLaborM2Xof: found.painterLaborM2Xof,
    sources: [],
    summaryNote: `Barème indicatif de départ (${found.country} · ${found.defaultCity}). Cliquez sur « Actualiser prix réels du pays (Web) » pour interroger le marché actuel.`,
    fetchedAt: new Date(0).toISOString(),
    isLiveWebGrounded: false,
  };
}

export function createBlankBtpProject(name = 'Nouveau Projet BTP', country = 'Bénin'): BtpBuildingProject {
  const baseline = getCountryBaselinePrices(country);
  const now = new Date().toISOString();
  return {
    id: `bim-${Date.now().toString(36)}`,
    name,
    clientName: '',
    clientPhone: '',
    country: baseline.country,
    city: baseline.city,
    plotWidthM: 20,
    plotDepthM: 18,
    activeLevelIndex: 0,
    sunHour: 11,
    sunAzimuthDeg: 135,
    showPipesXray: false,
    showRoofs: true,
    levels: [
      {
        index: 0,
        name: 'Rez-de-chaussée (RDC)',
        ceilingHeightM: 3.0,
        slabThicknessM: 0.2,
        floorTextureId: 'carrelage_marbre',
        floorColorHex: '#F3EFE6',
      },
    ],
    walls: [],
    columns: [],
    openings: [],
    rooms: [],
    roofs: [],
    stairs: [],
    pipes: [],
    assets: [],
    lights: [],
    dimensions: [],
    underlay2d: null,
    marketPrices: baseline,
    painterState: {
      roomLengthM: 5,
      roomWidthM: 4,
      ceilingHeightM: 3.0,
      paintCeiling: true,
      ceilingColorHex: '#FFFFFF',
      wastePercent: 10,
      coverageM2PerL: 10,
      applicationTool: 'rouleau_antigoutte',
      walls: [
        { id: 'pw-nord', label: 'Mur Nord (Façade fenêtre)', lengthM: 5, heightM: 3, openingsM2: 2.2, colorHex: '#F3EFE6', finish: 'velours', coats: 2, includePrimer: true, includePutty: false },
        { id: 'pw-est', label: 'Mur Est (Accent)', lengthM: 4, heightM: 3, openingsM2: 0, colorHex: '#B45D3A', finish: 'mat', coats: 2, includePrimer: true, includePutty: true },
        { id: 'pw-sud', label: 'Mur Sud (Entrée)', lengthM: 5, heightM: 3, openingsM2: 1.9, colorHex: '#F3EFE6', finish: 'velours', coats: 2, includePrimer: true, includePutty: false },
        { id: 'pw-ouest', label: 'Mur Ouest', lengthM: 4, heightM: 3, openingsM2: 0, colorHex: '#F3EFE6', finish: 'velours', coats: 2, includePrimer: true, includePutty: false },
      ],
    },
    unlockedFeatures: [],
    status: 'etude',
    createdAt: now,
    updatedAt: now,
  };
}

/** Explicit structural footprint generator triggered only by user click (never demo history) */
export function buildVillaTemplateElements(floorsCount: number): Pick<
  BtpBuildingProject,
  'levels' | 'walls' | 'columns' | 'openings' | 'rooms' | 'roofs' | 'stairs' | 'pipes' | 'assets' | 'lights'
> {
  const levels: BtpBuildingLevel[] = [];
  const walls: BtpWallElement[] = [];
  const columns: BtpColumnElement[] = [];
  const openings: BtpOpeningElement[] = [];
  const rooms: BtpRoomZone[] = [];
  const roofs: BtpRoofElement[] = [];
  const stairs: BtpStairElement[] = [];
  const pipes: BtpPipeElement[] = [];
  const assets: BtpPlacedAsset[] = [];
  const lights: BtpLightElement[] = [];

  for (let lv = 0; lv < Math.max(1, Math.min(8, floorsCount)); lv++) {
    levels.push({
      index: lv,
      name: lv === 0 ? 'Rez-de-chaussée (RDC)' : `Étage R+${lv}`,
      ceilingHeightM: 3.0,
      slabThicknessM: 0.2,
      floorTextureId: lv === 0 ? 'carrelage_marbre' : 'parquet_chene',
      floorColorHex: lv === 0 ? '#F3EFE6' : '#C89D6C',
    });

    const pfx = `lv${lv}`;
    // Exterior rectangular shell 12m x 9m (x: -6..6, z: -4.5..4.5)
    walls.push(
      { id: `${pfx}-w1`, levelIndex: lv, x1: -6, z1: -4.5, x2: 6, z2: -4.5, thicknessM: 0.2, heightM: 3.0, wallType: 'agglos_15', textureId: 'enduit_gratt', paintHex: '#F3EFE6', finish: 'mat' },
      { id: `${pfx}-w2`, levelIndex: lv, x1: 6, z1: -4.5, x2: 6, z2: 4.5, thicknessM: 0.2, heightM: 3.0, wallType: 'agglos_15', textureId: 'enduit_gratt', paintHex: '#F3EFE6', finish: 'mat' },
      { id: `${pfx}-w3`, levelIndex: lv, x1: 6, z1: 4.5, x2: -6, z2: 4.5, thicknessM: 0.2, heightM: 3.0, wallType: 'agglos_15', textureId: 'enduit_gratt', paintHex: '#F3EFE6', finish: 'mat' },
      { id: `${pfx}-w4`, levelIndex: lv, x1: -6, z1: 4.5, x2: -6, z2: -4.5, thicknessM: 0.2, heightM: 3.0, wallType: 'agglos_15', textureId: 'enduit_gratt', paintHex: '#F3EFE6', finish: 'mat' },
      // Interior partitions
      { id: `${pfx}-wi1`, levelIndex: lv, x1: 0, z1: -4.5, x2: 0, z2: 4.5, thicknessM: 0.15, heightM: 3.0, wallType: 'agglos_15', textureId: 'peinture_lisse', paintHex: '#B45D3A', finish: 'velours' },
      { id: `${pfx}-wi2`, levelIndex: lv, x1: 0, z1: 0, x2: 6, z2: 0, thicknessM: 0.15, heightM: 3.0, wallType: 'agglos_15', textureId: 'peinture_lisse', paintHex: '#F3EFE6', finish: 'velours' },
    );

    // Structural RC Columns at corners & midpoints
    const pts: Array<[number, number]> = [[-6, -4.5], [0, -4.5], [6, -4.5], [-6, 4.5], [0, 4.5], [6, 4.5], [6, 0]];
    pts.forEach(([cx, cz], idx) => {
      columns.push({ id: `${pfx}-col${idx}`, levelIndex: lv, x: cx, z: cz, widthM: 0.25, depthM: 0.25, heightM: 3.0, shape: 'square', colorHex: '#CBD5E1' });
    });

    openings.push(
      { id: `${pfx}-op1`, wallId: `${pfx}-w3`, levelIndex: lv, kind: lv === 0 ? 'door_double' : 'window_bay', offsetRatio: 0.28, widthM: 1.6, heightM: 2.2, sillHeightM: 0, frameColorHex: '#334155' },
      { id: `${pfx}-op2`, wallId: `${pfx}-w1`, levelIndex: lv, kind: 'window_standard', offsetRatio: 0.25, widthM: 1.4, heightM: 1.3, sillHeightM: 0.9, frameColorHex: '#334155' },
      { id: `${pfx}-op3`, wallId: `${pfx}-w1`, levelIndex: lv, kind: 'window_standard', offsetRatio: 0.75, widthM: 1.4, heightM: 1.3, sillHeightM: 0.9, frameColorHex: '#334155' },
      { id: `${pfx}-op4`, wallId: `${pfx}-wi1`, levelIndex: lv, kind: 'door_single', offsetRatio: 0.72, widthM: 0.95, heightM: 2.15, sillHeightM: 0, frameColorHex: '#6E4822' },
    );

    if (lv === 0) {
      rooms.push(
        { id: 'r-salon', levelIndex: 0, label: 'Salon / Séjour', zoneType: 'salon', x: -3, z: 0, widthM: 6, depthM: 9, floorTextureId: 'carrelage_marbre', floorColorHex: '#F3EFE6' },
        { id: 'r-cuisine', levelIndex: 0, label: 'Cuisine Moderne', zoneType: 'cuisine', x: 3, z: -2.25, widthM: 6, depthM: 4.5, floorTextureId: 'carrelage_gris', floorColorHex: '#CBD5E1' },
        { id: 'r-chambre0', levelIndex: 0, label: 'Chambre Amis / Bureau', zoneType: 'chambre', x: 3, z: 2.25, widthM: 6, depthM: 4.5, floorTextureId: 'parquet_chene', floorColorHex: '#C89D6C' },
        { id: 'r-terrasse', levelIndex: 0, label: 'Véranda & Terrasse', zoneType: 'terrasse', x: -2.5, z: 6.1, widthM: 7, depthM: 3.0, floorTextureId: 'carrelage_terracotta', floorColorHex: '#BC6A47' },
      );
      assets.push(
        { id: 'a-sofa', levelIndex: 0, catalogId: 'sofa_l', category: 'salon', label: 'Canapé Salon', x: -3.2, y: 0, z: 0.6, rotationDeg: 90, scale: 1, colorHex: '#334155' },
        { id: 'a-table-b', levelIndex: 0, catalogId: 'coffee_table', category: 'salon', label: 'Table Basse', x: -2.4, y: 0, z: 0.6, rotationDeg: 0, scale: 1, colorHex: '#8C5E35' },
        { id: 'a-kit', levelIndex: 0, catalogId: 'kitchen_counter', category: 'cuisine', label: 'Cuisine Équipée', x: 3.2, y: 0, z: -3.9, rotationDeg: 0, scale: 1, colorHex: '#E5E7EB' },
        { id: 'a-desk0', levelIndex: 0, catalogId: 'desk_exec', category: 'bureau', label: 'Bureau', x: 3.2, y: 0, z: 2.4, rotationDeg: 180, scale: 1, colorHex: '#7A502F' },
      );
      pipes.push(
        { id: 'pipe-1', levelIndex: 0, system: 'eau_potable', x1: 5.7, y1: 0.4, z1: -4.1, x2: 2.2, y2: 0.4, z2: -4.1, diameterMm: 25 },
        { id: 'pipe-2', levelIndex: 0, system: 'evacuation_pvc', x1: 2.2, y1: 0.15, z1: -4.1, x2: 5.8, y2: 0.1, z2: -4.1, diameterMm: 100 },
      );
    } else {
      rooms.push(
        { id: `${pfx}-r-suite`, levelIndex: lv, label: `Suite Parentale ${lv}`, zoneType: 'chambre', x: -3, z: 0, widthM: 6, depthM: 9, floorTextureId: 'parquet_chene', floorColorHex: '#C89D6C' },
        { id: `${pfx}-r-sdb`, levelIndex: lv, label: `Douche & Dressing ${lv}`, zoneType: 'douche', x: 3, z: -2.25, widthM: 6, depthM: 4.5, floorTextureId: 'carrelage_marbre', floorColorHex: '#F3EFE6' },
      );
      assets.push(
        { id: `${pfx}-bed`, levelIndex: lv, catalogId: 'bed_double', category: 'chambre', label: 'Lit Double', x: -3.0, y: 0, z: -1.5, rotationDeg: 0, scale: 1, colorHex: '#E7E0D4' },
        { id: `${pfx}-shw`, levelIndex: lv, catalogId: 'shower_glass', category: 'douche', label: 'Douche Italienne', x: 4.6, y: 0, z: -3.4, rotationDeg: 0, scale: 1, colorHex: '#E2E8F0' },
      );
    }

    if (lv < floorsCount - 1) {
      stairs.push({ id: `${pfx}-stair`, levelIndex: lv, style: 'straight', x: 3.4, z: 2.6, widthM: 1.1, runM: 3.4, rotationDeg: 0, material: 'beton' });
    }

    lights.push(
      { id: `${pfx}-l1`, levelIndex: lv, kind: 'lustre', x: -3, y: 2.7, z: 0, colorHex: '#FFE4B5', intensity: 1.8, kelvin: 3200, enabled: true },
      { id: `${pfx}-l2`, levelIndex: lv, kind: 'spot_encastre', x: 3, y: 2.85, z: -2.2, colorHex: '#FFF5E0', intensity: 1.4, kelvin: 4000, enabled: true },
    );
  }

  roofs.push({
    id: 'roof-main',
    levelIndex: floorsCount - 1,
    style: 'four_slope',
    covering: 'tuiles_terre',
    colorHex: '#AE4C31',
    x: 0,
    z: 0,
    widthM: 12.6,
    depthM: 9.6,
    pitchDeg: 22,
    overhangM: 0.45,
  });

  return { levels, walls, columns, openings, rooms, roofs, stairs, pipes, assets, lights };
}

// ============================================================================
// QUANTITATIF STRUCTURAL COMPLET : CIMENT, FERS, AGGLOS, SABLE, GRAVIER, OUTILS
// ============================================================================

export interface BtpBomLineItem {
  category: 'Gros Œuvre' | 'Ferraillage' | 'Second Œuvre' | 'Couverture & Réseaux' | 'Outillage Chantier';
  item: string;
  spec: string;
  qty: number;
  unit: string;
  unitPriceXof: number;
  totalXof: number;
}

export interface BtpProjectBomResult {
  totalWallLengthM: number;
  totalWallSurfaceNetM2: number;
  totalFloorAreaM2: number;
  cementBags50kg: number;
  rebarBars12mTotal: number;
  rebarBreakdown: { phi6: number; phi8: number; phi10: number; phi12: number; bindingWireKg: number };
  aggloBlocksCount: number;
  sandM3: number;
  gravelM3: number;
  roofAreaM2: number;
  toolsChecklist: Array<{ name: string; qty: number; purpose: string }>;
  lines: BtpBomLineItem[];
  materialTotalXof: number;
  laborEstimateXof: number;
  grandTotalXof: number;
  currencyCode: string;
}

export function calculateBtpProjectBom(project: BtpBuildingProject): BtpProjectBomResult {
  const prices = project.marketPrices || getCountryBaselinePrices(project.country);

  let totalWallLengthM = 0;
  let totalWallSurfaceGrossM2 = 0;
  let masonryVolumeM3 = 0;
  let concreteWallVolumeM3 = 0;
  let aggloBlocksCount = 0;

  for (const w of project.walls) {
    const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
    totalWallLengthM += len;
    const area = len * (w.heightM || 3);
    totalWallSurfaceGrossM2 += area;
    if (w.wallType === 'beton_arme') {
      concreteWallVolumeM3 += area * (w.thicknessM || 0.2);
    } else if (w.wallType !== 'verre' && w.wallType !== 'placo_ba13') {
      masonryVolumeM3 += area * (w.thicknessM || 0.15);
      // ~12.5 agglos per m² of wall
      aggloBlocksCount += Math.ceil(area * 12.5);
    }
  }

  let openingsArea = 0;
  for (const op of project.openings) {
    openingsArea += (op.widthM || 1) * (op.heightM || 1.2);
  }
  const totalWallSurfaceNetM2 = Math.max(0, Math.round((totalWallSurfaceGrossM2 - openingsArea) * 100) / 100);
  aggloBlocksCount = Math.max(0, aggloBlocksCount - Math.floor(openingsArea * 12.5));

  const roomsArea = project.rooms.reduce((acc, r) => acc + Math.max(0, r.widthM * r.depthM), 0);
  const boundingFallbackArea =
    roomsArea > 0 ? roomsArea : Math.max(0, totalWallLengthM > 0 ? (totalWallLengthM / 4) ** 2 : 0);
  const totalFloorAreaM2 = Math.round(boundingFallbackArea * 100) / 100;

  // Concrete volume: slabs (thickness 0.16m per level) + footings + columns + beams + stairs + pool shell
  const levelCount = Math.max(1, project.levels.length);
  const slabConcreteM3 = totalFloorAreaM2 * 0.16 * levelCount;
  const columnsConcreteM3 = project.columns.reduce(
    (s, c) => s + (c.widthM || 0.25) * (c.depthM || 0.25) * (c.heightM || 3.0),
    0,
  );
  const footingsAndBeamsConcreteM3 = totalWallLengthM * (0.2 * 0.25 + 0.35 * 0.25); // semelle + chaînage haut/bas
  const stairsConcreteM3 = project.stairs.length * 1.45;
  const totalStructuralConcreteM3 =
    slabConcreteM3 + columnsConcreteM3 + footingsAndBeamsConcreteM3 + stairsConcreteM3 + concreteWallVolumeM3;

  // Cement: ~7 bags/m³ concrete (350 kg/m³) + ~1.1 bags per 10m² masonry mortar/plastering
  const cementConcreteBags = totalStructuralConcreteM3 * 7.0;
  const cementMortarBags = (masonryVolumeM3 * 4.2) + (totalWallSurfaceNetM2 * 2 * 0.18);
  const cementBags50kg = Math.max(0, Math.ceil(cementConcreteBags + cementMortarBags));

  // Sand & Gravel: 0.45 m³ sand/m³ concrete + mortar sand ; 0.85 m³ gravel/m³ concrete
  const sandM3 = Math.max(0, Math.ceil((totalStructuralConcreteM3 * 0.45 + masonryVolumeM3 * 0.35 + totalWallSurfaceNetM2 * 0.03) * 10) / 10);
  const gravelM3 = Math.max(0, Math.ceil(totalStructuralConcreteM3 * 0.85 * 10) / 10);

  // Steel Rebar (Fers à béton in 12m bars):
  // Ø6 (cadres/étriers): ~22m per column + ~1.8m per m of beam
  const phi6 = Math.ceil(((project.columns.length * 22) + totalWallLengthM * 2.1) / 12);
  // Ø8 (dalles/chaînages): ~6.5m per m² slab + 4m per m chaînage
  const phi8 = Math.ceil(((totalFloorAreaM2 * levelCount * 6.5) + totalWallLengthM * 4) / 12);
  // Ø10 (poutres/poteaux secondaires)
  const phi10 = Math.ceil(((project.columns.length * 12) + totalWallLengthM * 2.4) / 12);
  // Ø12 (poteaux porteurs principaux & semelles)
  const phi12 = Math.ceil(((project.columns.length * 16) + footingsAndBeamsConcreteM3 * 12) / 12);
  const rebarBars12mTotal = phi6 + phi8 + phi10 + phi12;
  const bindingWireKg = Math.max(0, Math.ceil(rebarBars12mTotal * 0.18));

  // Roof area
  const roofAreaM2 = Math.round(
    project.roofs.reduce((acc, r) => {
      const pitchFactor = 1 / Math.cos((Math.min(45, Math.max(0, r.pitchDeg)) * Math.PI) / 180);
      return acc + r.widthM * r.depthM * pitchFactor * 1.08;
    }, 0) * 10,
  ) / 10;

  const paintLitersNeeded = Math.ceil((totalWallSurfaceNetM2 * 2 * 2) / 10); // interior + exterior 2 coats
  const paintBuckets15L = totalWallSurfaceNetM2 > 0 ? Math.ceil(paintLitersNeeded / 15) : 0;

  const lines: BtpBomLineItem[] = [];
  if (cementBags50kg > 0) {
    lines.push({
      category: 'Gros Œuvre',
      item: 'Ciment Portland CPJ 42.5 (sacs 50 kg)',
      spec: 'Béton armé, mortier pose & enduit',
      qty: cementBags50kg,
      unit: 'sacs',
      unitPriceXof: prices.cementBag50kgXof,
      totalXof: Math.round(cementBags50kg * prices.cementBag50kgXof),
    });
  }
  if (aggloBlocksCount > 0) {
    lines.push({
      category: 'Gros Œuvre',
      item: 'Agglos / Briques (pose 12,5 u/m²)',
      spec: 'Murs porteurs, cloisons & clôtures',
      qty: aggloBlocksCount,
      unit: 'unités',
      unitPriceXof: prices.aggloBlock15UnitXof,
      totalXof: Math.round(aggloBlocksCount * prices.aggloBlock15UnitXof),
    });
  }
  if (rebarBars12mTotal > 0) {
    lines.push({
      category: 'Ferraillage',
      item: `Fers à béton HA (barres 12m) — Ø6:${phi6} · Ø8:${phi8} · Ø10:${phi10} · Ø12:${phi12}`,
      spec: `+ ${bindingWireKg} kg fil d’attache recuit`,
      qty: rebarBars12mTotal,
      unit: 'barres',
      unitPriceXof: prices.rebar12mBarAvgXof,
      totalXof: Math.round(rebarBars12mTotal * prices.rebar12mBarAvgXof),
    });
  }
  if (sandM3 > 0) {
    lines.push({
      category: 'Gros Œuvre',
      item: 'Sable lavé (lagune / carrière)',
      spec: 'Bétonnage & enduits',
      qty: sandM3,
      unit: 'm³',
      unitPriceXof: prices.sandM3Xof,
      totalXof: Math.round(sandM3 * prices.sandM3Xof),
    });
  }
  if (gravelM3 > 0) {
    lines.push({
      category: 'Gros Œuvre',
      item: 'Gravier concassé 5/15 – 15/25',
      spec: 'Fondations, poteaux, dalles',
      qty: gravelM3,
      unit: 'm³',
      unitPriceXof: prices.gravelM3Xof,
      totalXof: Math.round(gravelM3 * prices.gravelM3Xof),
    });
  }
  if (totalFloorAreaM2 > 0) {
    const tilesWithWaste = Math.ceil(totalFloorAreaM2 * 1.1);
    lines.push({
      category: 'Second Œuvre',
      item: 'Carrelage / Revêtement de sol (+10% coupe)',
      spec: 'Colle et joints inclus à prévoir',
      qty: tilesWithWaste,
      unit: 'm²',
      unitPriceXof: prices.tileM2Xof,
      totalXof: Math.round(tilesWithWaste * prices.tileM2Xof),
    });
  }
  if (paintBuckets15L > 0) {
    lines.push({
      category: 'Second Œuvre',
      item: 'Peinture murs Intérieur/Façade (2 couches)',
      spec: `~${paintLitersNeeded} L estimés`,
      qty: paintBuckets15L,
      unit: 'pots 15L',
      unitPriceXof: prices.paintBucket15LXof,
      totalXof: Math.round(paintBuckets15L * prices.paintBucket15LXof),
    });
  }
  if (roofAreaM2 > 0) {
    lines.push({
      category: 'Couverture & Réseaux',
      item: 'Couverture toiture (Tuiles / Bac acier)',
      spec: 'Charpente & faîtières associées',
      qty: Math.ceil(roofAreaM2),
      unit: 'm²',
      unitPriceXof: prices.roofSheetM2Xof,
      totalXof: Math.round(Math.ceil(roofAreaM2) * prices.roofSheetM2Xof),
    });
  }

  const materialTotalXof = lines.reduce((s, l) => s + l.totalXof, 0);
  // Estimated skilled mason/team labor ~32% of structural material cost (or per day scaled by m²)
  const estimatedDays = Math.max(1, Math.ceil((totalFloorAreaM2 * 0.45 + totalWallSurfaceNetM2 * 0.18)));
  const laborEstimateXof = Math.round(estimatedDays * prices.masonDailyLaborXof * 3); // chef + 2 aides
  const grandTotalXof = materialTotalXof + laborEstimateXof;

  const toolsChecklist = [
    { name: 'Bétonnière 350L (location/chantier)', qty: totalStructuralConcreteM3 > 5 ? 1 : 0, purpose: 'Malaxage béton dalles & poteaux' },
    { name: 'Brouettes renforcées & Pelles', qty: Math.max(2, Math.ceil(totalFloorAreaM2 / 45)), purpose: 'Acheminement sable, gravier, mortier' },
    { name: 'Truelles, Taloches & Règle Alu 2–3m', qty: Math.max(3, levelCount * 2), purpose: 'Montage agglos et dressage enduits' },
    { name: 'Cintreuse / Griffe & Cisaille à fers', qty: Math.max(1, Math.ceil(rebarBars12mTotal / 80)), purpose: 'Façonnage cadres Ø6/Ø8 et armatures Ø10/Ø12' },
    { name: 'Aiguille vibrante béton', qty: totalStructuralConcreteM3 > 3 ? 1 : 0, purpose: 'Suppression des bulles dans poteaux & dalles' },
    { name: 'Étais métalliques & Serre-joints coffrage', qty: Math.max(8, Math.ceil(totalFloorAreaM2 * 0.65)), purpose: 'Soutien coffrage poutres et planchers hauts' },
    { name: 'Niveau laser / Cordeau & Fil à plomb', qty: 2, purpose: 'Implantation 2D->3D et aplomb vertical' },
    { name: 'Échafaudages / Tréteaux maçon', qty: Math.max(2, levelCount * 2), purpose: 'Élévation en hauteur et ravalement' },
  ].filter((t) => t.qty > 0);

  return {
    totalWallLengthM: Math.round(totalWallLengthM * 100) / 100,
    totalWallSurfaceNetM2,
    totalFloorAreaM2,
    cementBags50kg,
    rebarBars12mTotal,
    rebarBreakdown: { phi6, phi8, phi10, phi12, bindingWireKg },
    aggloBlocksCount,
    sandM3,
    gravelM3,
    roofAreaM2,
    toolsChecklist,
    lines,
    materialTotalXof,
    laborEstimateXof,
    grandTotalXof,
    currencyCode: prices.currencyCode,
  };
}

// ============================================================================
// ARSENAL PEINTRE 3D PRO — CALCULATEUR POTS, SOUS-COUCHE, ENDUIT & OUTILLAGE
// ============================================================================

export interface PainterProBomResult {
  totalGrossM2: number;
  totalOpeningsM2: number;
  netWallM2: number;
  ceilingM2: number;
  totalPaintableM2: number;
  effectiveM2WithWaste: number;
  totalLitersFinish: number;
  cansBreakdown: {
    pots20L: number;
    pots15L: number;
    pots5L: number;
    totalCanLiters: number;
    byColor: Array<{ hex: string; label: string; netM2: number; liters: number; suggestedCans: string }>;
  };
  primerLiters: number;
  puttyKg: number;
  toolsNeeded: Array<{ tool: string; qty: number; spec: string }>;
  materialCostXof: number;
  laborCostXof: number;
  totalQuoteXof: number;
  estimatedDays: number;
}

export function calculatePainterProBom(
  painter: PainterProProjectState,
  marketPrices?: BtpCountryMarketPrices | null,
): PainterProBomResult {
  const prices = marketPrices || getCountryBaselinePrices('Bénin');
  const cov = Math.max(4, painter.coverageM2PerL || 10);
  const wasteMult = 1 + Math.max(0, Math.min(35, painter.wastePercent || 10)) / 100;

  let totalGrossM2 = 0;
  let totalOpeningsM2 = 0;
  let netWallM2 = 0;
  let primerAreaM2 = 0;
  let puttyAreaM2 = 0;
  let wallLiters = 0;

  const byColorMap = new Map<string, { hex: string; label: string; netM2: number; liters: number }>();

  for (const w of painter.walls) {
    const gross = Math.max(0.5, w.lengthM) * Math.max(0.5, w.heightM);
    const open = Math.min(gross * 0.85, Math.max(0, w.openingsM2));
    const net = Math.max(0.2, gross - open);
    totalGrossM2 += gross;
    totalOpeningsM2 += open;
    netWallM2 += net;
    if (w.includePrimer) primerAreaM2 += net;
    if (w.includePutty) puttyAreaM2 += net;
    const finishFactor = w.finish === 'enduit' ? 1.35 : w.finish === 'laque' ? 0.9 : 1;
    const l = (net * wasteMult * Math.max(1, w.coats || 2) * finishFactor) / cov;
    wallLiters += l;

    const hexKey = w.colorHex.toUpperCase();
    const cur = byColorMap.get(hexKey) || { hex: hexKey, label: w.label, netM2: 0, liters: 0 };
    cur.netM2 += net;
    cur.liters += l;
    byColorMap.set(hexKey, cur);
  }

  const ceilingM2 = painter.paintCeiling ? Math.max(1, painter.roomLengthM * painter.roomWidthM) : 0;
  const ceilingLiters = ceilingM2 > 0 ? (ceilingM2 * wasteMult * 2) / cov : 0;
  if (ceilingM2 > 0) {
    primerAreaM2 += ceilingM2;
    const hexKey = (painter.ceilingColorHex || '#FFFFFF').toUpperCase();
    const cur = byColorMap.get(hexKey) || { hex: hexKey, label: 'Plafond', netM2: 0, liters: 0 };
    cur.netM2 += ceilingM2;
    cur.liters += ceilingLiters;
    byColorMap.set(hexKey, cur);
  }

  const totalPaintableM2 = Math.round((netWallM2 + ceilingM2) * 100) / 100;
  const effectiveM2WithWaste = Math.round(totalPaintableM2 * wasteMult * 100) / 100;
  const totalLitersFinish = Math.ceil(wallLiters + ceilingLiters);

  const allocateCans = (liters: number) => {
    let rem = Math.ceil(liters);
    const pots20L = Math.floor(rem / 20);
    rem %= 20;
    const pots15L = rem >= 12 ? 1 : 0;
    rem = pots15L ? Math.max(0, rem - 15) : rem;
    const pots5L = rem > 0 ? Math.ceil(rem / 5) : 0;
    return { pots20L, pots15L, pots5L };
  };

  let totalPots20L = 0;
  let totalPots15L = 0;
  let totalPots5L = 0;
  const byColor = Array.from(byColorMap.values()).map((c) => {
    const cans = allocateCans(c.liters);
    totalPots20L += cans.pots20L;
    totalPots15L += cans.pots15L;
    totalPots5L += cans.pots5L;
    const parts: string[] = [];
    if (cans.pots20L) parts.push(`${cans.pots20L}×20L`);
    if (cans.pots15L) parts.push(`${cans.pots15L}×15L`);
    if (cans.pots5L) parts.push(`${cans.pots5L}×5L`);
    return {
      hex: c.hex,
      label: c.label,
      netM2: Math.round(c.netM2 * 10) / 10,
      liters: Math.ceil(c.liters),
      suggestedCans: parts.join(' + ') || '1×5L',
    };
  });

  const totalCanLiters = totalPots20L * 20 + totalPots15L * 15 + totalPots5L * 5;
  const primerLiters = Math.ceil((primerAreaM2 * wasteMult) / 11);
  const puttyKg = Math.ceil(puttyAreaM2 * 1.4); // ~1.4 kg/m² 2 passes ratissage

  const highCeiling = Math.max(painter.ceilingHeightM, ...painter.walls.map((w) => w.heightM)) > 3.2;
  const toolsNeeded: Array<{ tool: string; qty: number; spec: string }> = [
    {
      tool: painter.applicationTool === 'pistolet_airless' ? 'Station Pistolet Airless + Buses 517' : 'Rouleaux anti-goutte 180 mm (microfibre 12mm)',
      qty: painter.applicationTool === 'pistolet_airless' ? 1 : Math.max(2, Math.ceil(totalPaintableM2 / 35)),
      spec: painter.applicationTool === 'pistolet_airless' ? 'Gain de temps ×3, rendement homogène' : 'Finition sans trace sur murs & plafonds',
    },
    { tool: 'Brosse à réchampir + Pinceau coudé radiateur', qty: Math.max(2, byColor.length), spec: 'Angles, plinthes, contours portes/fenêtres' },
    { tool: 'Perche télescopique (2m à 3,5m)', qty: 1, spec: 'Application plafond et hauts de murs sans fatigue' },
    { tool: 'Bacs à peinture + Grilles d’essorage', qty: Math.max(1, byColor.length), spec: '1 bac dédié par couleur pour éviter les mélanges' },
    { tool: 'Ruban de masquage + Bâches protection sol', qty: Math.max(2, Math.ceil(totalPaintableM2 / 25)), spec: 'Protection prises, plinthes et carrelage' },
    { tool: 'Papier abrasif P120 / P180 + Cale à poncer', qty: Math.max(4, Math.ceil(totalPaintableM2 / 12)), spec: 'Égrenage avant impression et entre couches' },
    ...(puttyKg > 0 ? [{ tool: 'Couteaux à enduire larges (25cm & 10cm)', qty: 2, spec: 'Rebouchage et ratissage fin avant sous-couche' }] : []),
    { tool: highCeiling ? 'Échafaudage roulant intérieur' : 'Escabeau aluminium 5–7 marches', qty: 1, spec: highCeiling ? 'Hauteur > 3,2m sécurisée' : 'Accès sécurisé plafonds et découpes hautes' },
  ];

  // Cost calculation based on country market price per 15L bucket
  const pricePerLiter = prices.paintBucket15LXof / 15;
  const finishCost = Math.round(totalCanLiters * pricePerLiter);
  const primerCost = Math.round(primerLiters * (prices.primerBucket15LXof / 15));
  const puttyCost = Math.round(Math.ceil(puttyKg / 25) * prices.puttyBag25kgXof);
  const materialCostXof = finishCost + primerCost + puttyCost;
  const laborCostXof = Math.round(totalPaintableM2 * prices.painterLaborM2Xof);
  const totalQuoteXof = materialCostXof + laborCostXof;
  const estimatedDays = Math.max(1, Math.ceil(totalPaintableM2 / 42));

  return {
    totalGrossM2: Math.round(totalGrossM2 * 100) / 100,
    totalOpeningsM2: Math.round(totalOpeningsM2 * 100) / 100,
    netWallM2: Math.round(netWallM2 * 100) / 100,
    ceilingM2: Math.round(ceilingM2 * 100) / 100,
    totalPaintableM2,
    effectiveM2WithWaste,
    totalLitersFinish,
    cansBreakdown: {
      pots20L: totalPots20L,
      pots15L: totalPots15L,
      pots5L: totalPots5L,
      totalCanLiters,
      byColor,
    },
    primerLiters,
    puttyKg,
    toolsNeeded,
    materialCostXof,
    laborCostXof,
    totalQuoteXof,
    estimatedDays,
  };
}
