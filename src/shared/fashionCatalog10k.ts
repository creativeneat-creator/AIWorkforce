// ============================================================================
// Geniis — Moteur Combinatoire Haute Couture 10 800+ Modèles
// Classiques du Monde + Créations Inédites & Futuristes (0 octet de bloat)
// 36 silhouettes × 20 cultures × 5 architectures × 3 finitions = 10 800 modèles
// ============================================================================

import type { FashionGarmentCutId } from './fashionCatalog';

export interface GarmentSculptParams {
  shoulders: number; // 0.7 - 1.35
  bust: number; // 0.75 - 1.3
  waist: number; // 0.65 - 1.35
  hips: number; // 0.75 - 1.4
  hem: number; // 0.6 - 1.55
  length: number; // 0.62 - 1.25 (crop/mini to maxi/train)
  pleats: number; // 0 - 1.8
  asymmetry: number; // -0.5 - 0.5
  collarHeight: number; // 0 - 1.0
  beltWidth: number; // 0 - 1.0
}

export const DEFAULT_GARMENT_SCULPT: GarmentSculptParams = {
  shoulders: 1.0,
  bust: 1.0,
  waist: 1.0,
  hips: 1.0,
  hem: 1.0,
  length: 1.0,
  pleats: 1.0,
  asymmetry: 0,
  collarHeight: 0.35,
  beltWidth: 0.45,
};

export type FashionModelOrigin = 'classique_monde' | 'inedit_geniis';

export interface FashionCatalogSilhouette {
  id: string;
  label: string;
  baseCutId: FashionGarmentCutId;
  gender: 'femme' | 'homme' | 'mixte';
  occasion: string;
  difficulty: 'accessible' | 'intermediaire' | 'haute_couture';
  baseMeters: number;
  basePriceXof: number;
  defaultNeckline: string;
  defaultSleeves: string;
  sculpt: Partial<GarmentSculptParams>;
}

export interface FashionCatalogCulture {
  id: string;
  code: string;
  country: string;
  heritage: string;
  fabricId: string;
  swatchId: string;
  accentHex: string;
  palette: [string, string, string];
  signatureHint: string;
}

export interface FashionArchitectureStyle {
  id: string;
  label: string;
  origin: FashionModelOrigin;
  description: string;
  sculptDelta: Partial<GarmentSculptParams>;
  meterBonus: number;
}

export interface FashionFinishLevel {
  id: 'minimaliste' | 'broderie_royale' | 'fusion_bimatiere';
  label: string;
  detailNote: string;
  priceMultiplier: number;
  difficultyBump: number;
}

export interface GeneratedFashionModel {
  index: number;
  refCode: string;
  name: string;
  origin: FashionModelOrigin;
  isSignature?: boolean;
  silhouetteId: string;
  baseCutId: FashionGarmentCutId;
  country: string;
  countryCode: string;
  cultureId: string;
  heritage: string;
  fusionCultureCountry?: string;
  architectureLabel: string;
  architectureId: string;
  finishLabel: string;
  fabricId: string;
  swatchId: string;
  gender: 'femme' | 'homme' | 'mixte';
  occasion: string;
  difficulty: 'accessible' | 'intermediaire' | 'haute_couture';
  estimatedMeters: number;
  estimatedPagnes6Yds: number;
  estimatedPriceXof: number;
  accentHex: string;
  palette: [string, string, string];
  neckline: string;
  sleeves: string;
  story: string;
  sculpt: GarmentSculptParams;
}

// ---------------------------------------------------------------------------
// 36 silhouettes distinctes (couvrant tous les classiques + avant-garde)
// ---------------------------------------------------------------------------
export const CATALOG_SILHOUETTES: FashionCatalogSilhouette[] = [
  { id: 'sirene_royale', label: 'Robe Sirène Sculptée', baseCutId: 'robe_sirene', gender: 'femme', occasion: 'Mariage civil / Soirée gala', difficulty: 'haute_couture', baseMeters: 4.5, basePriceXof: 48000, defaultNeckline: 'Buste cœur / corset', defaultSleeves: 'Sans manches', sculpt: { waist: 0.85, hips: 1.08, hem: 1.25, length: 1.06 } },
  { id: 'sirene_cathedrale', label: 'Robe Sirène Cathédrale à Traîne', baseCutId: 'robe_sirene', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'haute_couture', baseMeters: 5.6, basePriceXof: 68000, defaultNeckline: 'Asymétrique une épaule', defaultSleeves: 'Manches ballon / sculpturales', sculpt: { shoulders: 1.15, waist: 0.82, hem: 1.42, length: 1.15, pleats: 1.35 } },
  { id: 'robe_origami', label: 'Robe-Origami Géométrique', baseCutId: 'compcard_look', gender: 'femme', occasion: 'Défilé / Shooting magazine', difficulty: 'haute_couture', baseMeters: 4.8, basePriceXof: 62000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.22, waist: 0.8, hips: 1.18, hem: 1.18, pleats: 1.45, asymmetry: 0.28 } },
  { id: 'robe_trapeze_soleil', label: 'Robe Trapèze Plissé Soleil', baseCutId: 'robe_evasee', gender: 'femme', occasion: 'Cocktail & Anniversaire', difficulty: 'intermediaire', baseMeters: 4.4, basePriceXof: 36000, defaultNeckline: 'Encolure bateau', defaultSleeves: 'Manches courtes ajustées', sculpt: { waist: 0.88, hem: 1.35, pleats: 1.5, length: 0.94 } },
  { id: 'robe_midi_porte', label: 'Robe Midi Portefeuille Chic', baseCutId: 'robe_evasee', gender: 'femme', occasion: 'Bureau chic / Direction', difficulty: 'accessible', baseMeters: 3.4, basePriceXof: 28000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches 3/4 fendues', sculpt: { waist: 0.9, hem: 1.12, length: 0.86, beltWidth: 0.8 } },
  { id: 'robe_empire_cour', label: 'Robe Taille Empire Fluide', baseCutId: 'caftan_fluide', gender: 'femme', occasion: 'Mariage civil / Soirée gala', difficulty: 'intermediaire', baseMeters: 4.2, basePriceXof: 40000, defaultNeckline: 'Encolure ronde brodée', defaultSleeves: 'Manches cloche / kimono', sculpt: { bust: 1.05, waist: 1.04, hem: 1.28, length: 1.04, beltWidth: 0.25 } },
  { id: 'robe_patineuse_mod', label: 'Robe Patineuse Moderne', baseCutId: 'robe_evasee', gender: 'femme', occasion: 'Tenue quotidienne moderne', difficulty: 'accessible', baseMeters: 3.0, basePriceXof: 22000, defaultNeckline: 'Encolure bateau', defaultSleeves: 'Sans manches', sculpt: { waist: 0.84, hem: 1.32, length: 0.72, pleats: 1.3 } },
  { id: 'robe_fourreau_fente', label: 'Robe Fourreau Haute Fente', baseCutId: 'robe_sirene', gender: 'femme', occasion: 'Cocktail & Anniversaire', difficulty: 'intermediaire', baseMeters: 3.0, basePriceXof: 32000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches longues cintrées', sculpt: { waist: 0.86, hips: 1.06, hem: 0.76, length: 0.95, asymmetry: -0.15 } },
  { id: 'robe_basque_peplum', label: 'Robe Péplum / Basque Royale', baseCutId: 'ensemble_deux_pieces', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'intermediaire', baseMeters: 3.8, basePriceXof: 38000, defaultNeckline: 'Asymétrique une épaule', defaultSleeves: 'Manches ballon / sculpturales', sculpt: { waist: 0.82, hips: 1.22, hem: 0.82, beltWidth: 0.7 } },
  { id: 'robe_babydoll_sculpt', label: 'Robe Volume Cathédrale Courte', baseCutId: 'robe_evasee', gender: 'femme', occasion: 'Cocktail & Anniversaire', difficulty: 'intermediaire', baseMeters: 3.6, basePriceXof: 34000, defaultNeckline: 'Buste cœur / corset', defaultSleeves: 'Manches ballon / sculpturales', sculpt: { shoulders: 1.18, hem: 1.44, length: 0.76, pleats: 1.6 } },
  { id: 'grand_boubou_heritage', label: 'Grand Boubou Royal Brodé', baseCutId: 'boubou_moderne', gender: 'mixte', occasion: 'Fête religieuse (Tabaski, Noël, Pâques)', difficulty: 'intermediaire', baseMeters: 5.5, basePriceXof: 46000, defaultNeckline: 'Encolure ronde brodée', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.18, waist: 1.15, hem: 1.2, pleats: 1.2, collarHeight: 0.6 } },
  { id: 'boubou_papillon', label: 'Boubou Papillon Aérien', baseCutId: 'boubou_moderne', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'accessible', baseMeters: 4.8, basePriceXof: 36000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.3, waist: 1.08, hem: 1.32, pleats: 1.45, length: 1.04 } },
  { id: 'boubou_asymetrique', label: 'Boubou Asymétrique Futuriste', baseCutId: 'boubou_moderne', gender: 'mixte', occasion: 'Défilé / Shooting magazine', difficulty: 'haute_couture', baseMeters: 5.2, basePriceXof: 54000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.26, asymmetry: 0.34, hem: 1.25, pleats: 1.25 } },
  { id: 'agbada_imperial', label: 'Agbada Impérial 3 Pièces', baseCutId: 'agbada_royal', gender: 'homme', occasion: 'Mariage coutumier / Dot', difficulty: 'haute_couture', baseMeters: 8.5, basePriceXof: 78000, defaultNeckline: 'Encolure ronde brodée', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.3, waist: 1.12, hem: 1.06, collarHeight: 0.7 } },
  { id: 'agbada_solaire', label: 'Agbada-Solaire Néo-Royal', baseCutId: 'agbada_royal', gender: 'homme', occasion: 'Mariage civil / Soirée gala', difficulty: 'haute_couture', baseMeters: 7.4, basePriceXof: 72000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches 3/4 fendues', sculpt: { shoulders: 1.24, waist: 0.98, asymmetry: 0.25, hem: 0.96, collarHeight: 0.85 } },
  { id: 'dansiki_architectural', label: 'Dansiki Moderne Structuré', baseCutId: 'chemise_mao', gender: 'homme', occasion: 'Fête religieuse (Tabaski, Noël, Pâques)', difficulty: 'accessible', baseMeters: 2.8, basePriceXof: 24000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches courtes ajustées', sculpt: { shoulders: 1.12, length: 0.78, hem: 1.05 } },
  { id: 'caftan_imperial', label: 'Caftan de Gala Ceinturé', baseCutId: 'caftan_fluide', gender: 'femme', occasion: 'Mariage civil / Soirée gala', difficulty: 'haute_couture', baseMeters: 4.6, basePriceXof: 58000, defaultNeckline: 'Encolure ronde brodée', defaultSleeves: 'Manches longues cintrées', sculpt: { waist: 0.84, hem: 1.24, length: 1.08, beltWidth: 0.85 } },
  { id: 'caftan_papillon_2', label: 'Caftan-Papillon Double Voile', baseCutId: 'caftan_fluide', gender: 'femme', occasion: 'Défilé / Shooting magazine', difficulty: 'haute_couture', baseMeters: 5.0, basePriceXof: 64000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.22, waist: 0.9, hem: 1.38, pleats: 1.5, length: 1.1 } },
  { id: 'takchita_royale', label: 'Takchita 2 Pièces Brodée', baseCutId: 'caftan_fluide', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'haute_couture', baseMeters: 5.8, basePriceXof: 82000, defaultNeckline: 'Encolure bateau', defaultSleeves: 'Manches 3/4 fendues', sculpt: { waist: 0.82, hips: 1.1, hem: 1.36, beltWidth: 0.92, length: 1.12 } },
  { id: 'kimono_fusion_long', label: 'Kimono Long Fusion Ceinture Obi', baseCutId: 'kimono_fusion', gender: 'mixte', occasion: 'Défilé / Shooting magazine', difficulty: 'intermediaire', baseMeters: 3.8, basePriceXof: 36000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.2, waist: 0.92, beltWidth: 0.95, hem: 1.08 } },
  { id: 'haori_street_couture', label: 'Veste Haori Street Couture', baseCutId: 'kimono_fusion', gender: 'mixte', occasion: 'Tenue quotidienne moderne', difficulty: 'accessible', baseMeters: 2.6, basePriceXof: 25000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches 3/4 fendues', sculpt: { shoulders: 1.16, length: 0.68, hem: 1.02, beltWidth: 0 } },
  { id: 'sari_drape_moderne', label: 'Robe-Sari Drapée Contemporaine', baseCutId: 'compcard_look', gender: 'femme', occasion: 'Mariage civil / Soirée gala', difficulty: 'haute_couture', baseMeters: 5.2, basePriceXof: 60000, defaultNeckline: 'Asymétrique une épaule', defaultSleeves: 'Sans manches', sculpt: { waist: 0.84, hem: 1.24, pleats: 1.4, asymmetry: -0.32, length: 1.06 } },
  { id: 'lehenga_royal', label: 'Ensemble Lehenga / Jupe Royale', baseCutId: 'robe_evasee', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'haute_couture', baseMeters: 5.6, basePriceXof: 66000, defaultNeckline: 'Buste cœur / corset', defaultSleeves: 'Manches courtes ajustées', sculpt: { waist: 0.78, hem: 1.5, pleats: 1.65, length: 1.05 } },
  { id: 'hanbok_neo', label: 'Robe Hanbok Néo-Moderne', baseCutId: 'robe_evasee', gender: 'femme', occasion: 'Cocktail & Anniversaire', difficulty: 'intermediaire', baseMeters: 4.4, basePriceXof: 44000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Manches ballon / sculpturales', sculpt: { bust: 1.06, waist: 1.02, hem: 1.42, pleats: 1.55, beltWidth: 0.55 } },
  { id: 'abaya_couture', label: 'Abaya Couture Sculptée', baseCutId: 'boubou_moderne', gender: 'femme', occasion: 'Fête religieuse (Tabaski, Noël, Pâques)', difficulty: 'intermediaire', baseMeters: 4.6, basePriceXof: 42000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches longues cintrées', sculpt: { shoulders: 1.06, waist: 1.0, hem: 1.22, collarHeight: 0.65, length: 1.1 } },
  { id: 'habesha_revisite', label: 'Robe Habesha Broderie Tibeb', baseCutId: 'caftan_fluide', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'intermediaire', baseMeters: 4.2, basePriceXof: 44000, defaultNeckline: 'Encolure ronde brodée', defaultSleeves: 'Manches longues cintrées', sculpt: { waist: 0.88, hem: 1.28, pleats: 1.2, beltWidth: 0.6 } },
  { id: 'tailleur_parisien', label: 'Tailleur Cintré Parisien', baseCutId: 'tailleur_cintre', gender: 'femme', occasion: 'Bureau chic / Direction', difficulty: 'haute_couture', baseMeters: 3.6, basePriceXof: 52000, defaultNeckline: 'Revers tailleur pointu', defaultSleeves: 'Manches longues cintrées', sculpt: { shoulders: 1.14, waist: 0.82, hips: 1.04, length: 0.72, collarHeight: 0.7 } },
  { id: 'tailleur_kimono', label: 'Tailleur-Kimono Bi-Culturel', baseCutId: 'tailleur_cintre', gender: 'mixte', occasion: 'Bureau chic / Direction', difficulty: 'haute_couture', baseMeters: 3.9, basePriceXof: 54000, defaultNeckline: 'Revers tailleur pointu', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.18, waist: 0.86, asymmetry: 0.22, beltWidth: 0.75, length: 0.78 } },
  { id: 'ensemble_palazzo', label: 'Ensemble Haut Sculpté & Palazzo', baseCutId: 'ensemble_deux_pieces', gender: 'femme', occasion: 'Cocktail & Anniversaire', difficulty: 'intermediaire', baseMeters: 4.0, basePriceXof: 38000, defaultNeckline: 'Asymétrique une épaule', defaultSleeves: 'Sans manches', sculpt: { waist: 0.84, hips: 1.1, hem: 1.24, beltWidth: 0.65 } },
  { id: 'modulable_3en1', label: 'Ensemble Modulable 3-en-1 « Dot-to-Gala »', baseCutId: 'compcard_look', gender: 'femme', occasion: 'Mariage coutumier / Dot', difficulty: 'haute_couture', baseMeters: 5.4, basePriceXof: 70000, defaultNeckline: 'Buste cœur / corset', defaultSleeves: 'Manches ballon / sculpturales', sculpt: { waist: 0.82, hips: 1.14, hem: 1.38, pleats: 1.3, beltWidth: 0.85 } },
  { id: 'chemise_mao_signature', label: 'Chemise Officier Col Mao Signature', baseCutId: 'chemise_mao', gender: 'homme', occasion: 'Bureau chic / Direction', difficulty: 'accessible', baseMeters: 2.5, basePriceXof: 20000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches longues cintrées', sculpt: { shoulders: 1.08, waist: 0.96, length: 0.7, collarHeight: 0.85 } },
  { id: 'senateur_moderne', label: 'Ensemble Sénateur / Tunic Suit', baseCutId: 'ensemble_deux_pieces', gender: 'homme', occasion: 'Mariage civil / Soirée gala', difficulty: 'intermediaire', baseMeters: 4.0, basePriceXof: 38000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches longues cintrées', sculpt: { shoulders: 1.16, waist: 0.95, hem: 0.92, collarHeight: 0.78 } },
  { id: 'costume_sartorial', label: 'Veste Sartorial Croisée Milan', baseCutId: 'tailleur_cintre', gender: 'homme', occasion: 'Mariage civil / Soirée gala', difficulty: 'haute_couture', baseMeters: 3.4, basePriceXof: 58000, defaultNeckline: 'Revers tailleur pointu', defaultSleeves: 'Manches longues cintrées', sculpt: { shoulders: 1.18, waist: 0.88, length: 0.74, collarHeight: 0.75 } },
  { id: 'cape_pagode', label: 'Cape-Pagode Sculpturale Podium', baseCutId: 'compcard_look', gender: 'mixte', occasion: 'Défilé / Shooting magazine', difficulty: 'haute_couture', baseMeters: 4.8, basePriceXof: 64000, defaultNeckline: 'Col Mao officier', defaultSleeves: 'Manches cloche / kimono', sculpt: { shoulders: 1.32, hem: 1.36, pleats: 1.2, collarHeight: 0.9, asymmetry: 0.18 } },
  { id: 'trench_pagne', label: 'Trench-Coat Long Structuré', baseCutId: 'kimono_fusion', gender: 'mixte', occasion: 'Bureau chic / Direction', difficulty: 'intermediaire', baseMeters: 4.2, basePriceXof: 48000, defaultNeckline: 'Revers tailleur pointu', defaultSleeves: 'Manches longues cintrées', sculpt: { shoulders: 1.16, waist: 0.86, hem: 1.14, beltWidth: 0.85, collarHeight: 0.8 } },
  { id: 'jumpsuit_couture', label: 'Combinaison Sculptée Haute Couture', baseCutId: 'ensemble_deux_pieces', gender: 'femme', occasion: 'Cocktail & Anniversaire', difficulty: 'intermediaire', baseMeters: 3.6, basePriceXof: 36000, defaultNeckline: 'Col V sculpté', defaultSleeves: 'Sans manches', sculpt: { shoulders: 1.06, waist: 0.82, hips: 1.08, hem: 0.98, beltWidth: 0.7 } },
];

// ---------------------------------------------------------------------------
// 20 pays & cultures textiles du monde
// ---------------------------------------------------------------------------
export const CATALOG_CULTURES: FashionCatalogCulture[] = [
  { id: 'benin-kanvo', code: 'BJ', country: 'Bénin', heritage: 'Kanvo d’Abomey / Cotonou', fabricId: 'kanvo', swatchId: 'kanvo-benin', accentHex: '#D97706', palette: ['#172554', '#D97706', '#F8FAFC'], signatureHint: 'Tissage artisanal Kanvo, géométrie Fon/Yoruba et luxe contemporain.' },
  { id: 'cote-ivoire-kita', code: 'CI', country: 'Côte d’Ivoire', heritage: 'Kita & Baoulé d’Abidjan', fabricId: 'kente', swatchId: 'kente-royal', accentHex: '#CA8A04', palette: ['#14532D', '#CA8A04', '#DC2626'], signatureHint: 'Bandes lumineuses Kita et glamour de soirée abidjanaise.' },
  { id: 'senegal-bazin', code: 'SN', country: 'Sénégal', heritage: 'Grand Bazin de Dakar', fabricId: 'bazin', swatchId: 'bazin-indigo', accentHex: '#38BDF8', palette: ['#0C4A6E', '#38BDF8', '#FBBF24'], signatureHint: 'Bazin amidonné brillant et broderies géométriques nobles.' },
  { id: 'ghana-kente', code: 'GH', country: 'Ghana', heritage: 'Kente Royal Akan', fabricId: 'kente', swatchId: 'kente-royal', accentHex: '#EAB308', palette: ['#15803D', '#EAB308', '#B91C1C'], signatureHint: 'Tissé royal Akan à forts contrastes or et émeraude.' },
  { id: 'nigeria-asoebi', code: 'NG', country: 'Nigeria', heritage: 'Aso-Ebi & Agbada Lagos', fabricId: 'dentelle', swatchId: 'kanvo-benin', accentHex: '#D4AF37', palette: ['#581C87', '#D4AF37', '#F8FAFC'], signatureHint: 'Corsets sculptés, dentelles perlées et grandeur cérémonielle.' },
  { id: 'mali-bogolan', code: 'ML', country: 'Mali', heritage: 'Bogolan de Bamako', fabricId: 'bogolan', swatchId: 'bogolan-terre', accentHex: '#D97706', palette: ['#451A03', '#F5F0E6', '#D97706'], signatureHint: 'Motifs géométriques peints à la terre sur coton organique.' },
  { id: 'burkina-faso-danfani', code: 'BF', country: 'Burkina Faso', heritage: 'Faso Dan Fani', fabricId: 'kanvo', swatchId: 'bogolan-terre', accentHex: '#B45309', palette: ['#7C2D12', '#FEF3C7', '#1E293B'], signatureHint: 'Rayures tissées à la main d’une élégance sobre et graphique.' },
  { id: 'cameroun-ndop', code: 'CM', country: 'Cameroun', heritage: 'Ndop & Toghu Royal', fabricId: 'velours', swatchId: 'bazin-indigo', accentHex: '#EAB308', palette: ['#1E3A8A', '#F8FAFC', '#CA8A04'], signatureHint: 'Indigo profond géométrique Ndop et broderies velours Toghu.' },
  { id: 'rdc-kinshasa', code: 'CD', country: 'RD Congo', heritage: 'Sape & Pagne Congolais', fabricId: 'wax', swatchId: 'wax-soleil', accentHex: '#FACC15', palette: ['#9A3412', '#FACC15', '#0F766E'], signatureHint: 'Audace chromatique, coupes précises et prestance de Kinshasa.' },
  { id: 'maroc-caftan', code: 'MA', country: 'Maroc', heritage: 'Caftan & Sfifa de Fès', fabricId: 'soie', swatchId: 'soie-emeraude', accentHex: '#D4AF37', palette: ['#065F46', '#D4AF37', '#831843'], signatureHint: 'Sfifa artisanale, ceintures bijoux et tombé soyeux liquide.' },
  { id: 'ethiopie-habesha', code: 'ET', country: 'Éthiopie', heritage: 'Habesha Tibeb', fabricId: 'lin', swatchId: 'bazin-indigo', accentHex: '#C0A062', palette: ['#F8FAFC', '#15803D', '#CA8A04'], signatureHint: 'Coton blanc aérien rehaussé de bordures géométriques Tibeb.' },
  { id: 'france-paris', code: 'FR', country: 'France', heritage: 'Haute Couture Paris', fabricId: 'soie', swatchId: 'soie-emeraude', accentHex: '#C0A062', palette: ['#0F172A', '#E2E8F0', '#9F1239'], signatureHint: 'Rigueur de coupe, minimalisme intemporel et lignes pures.' },
  { id: 'italie-milan', code: 'IT', country: 'Italie', heritage: 'Sartorial Milan', fabricId: 'lin', swatchId: 'wax-soleil', accentHex: '#B45309', palette: ['#7C2D12', '#1E3A8A', '#F5F5F4'], signatureHint: 'Revers fins, cintrage souple et glamour méditerranéen.' },
  { id: 'japon-kimono', code: 'JP', country: 'Japon', heritage: 'Origami & Kyoto', fabricId: 'soie', swatchId: 'soie-emeraude', accentHex: '#DC2626', palette: ['#1E293B', '#DC2626', '#F8FAFC'], signatureHint: 'Plis origami, ceintures obi sculpturales et asymétrie poétique.' },
  { id: 'inde-sari', code: 'IN', country: 'Inde', heritage: 'Soie Banarasi & Sari', fabricId: 'tulle', swatchId: 'wax-soleil', accentHex: '#EAB308', palette: ['#881337', '#EAB308', '#065F46'], signatureHint: 'Drapés royaux fluides, fils dorés et broderies lumineuses.' },
  { id: 'coree-hanbok', code: 'KR', country: 'Corée du Sud', heritage: 'Hanbok Contemporain', fabricId: 'soie', swatchId: 'bazin-indigo', accentHex: '#38BDF8', palette: ['#E0F2FE', '#1E293B', '#F43F5E'], signatureHint: 'Équilibre aérien entre volume jupe et corsage épuré.' },
  { id: 'mexique-huipil', code: 'MX', country: 'Mexique', heritage: 'Huipil & Broderies Florales', fabricId: 'lin', swatchId: 'wax-soleil', accentHex: '#E11D48', palette: ['#0F766E', '#E11D48', '#FACC15'], signatureHint: 'Couleurs solaires vibrantes et motifs symétriques artisanaux.' },
  { id: 'bresil-bahia', code: 'BR', country: 'Brésil', heritage: 'Couture Solaire Bahia', fabricId: 'wax', swatchId: 'wax-soleil', accentHex: '#10B981', palette: ['#065F46', '#FACC15', '#FFFFFF'], signatureHint: 'Lignes dansantes, mouvement fluide et éclat tropical.' },
  { id: 'emirats-dubai', code: 'AE', country: 'Moyen-Orient', heritage: 'Abaya Couture Dubaï', fabricId: 'velours', swatchId: 'soie-emeraude', accentHex: '#D4AF37', palette: ['#09090B', '#D4AF37', '#064E3B'], signatureHint: 'Volume fluide majestueux, finitions métalliques subtiles.' },
  { id: 'uk-london', code: 'GB', country: 'Royaume-Uni', heritage: 'Tailoring Savile Row', fabricId: 'lin', swatchId: 'kanvo-benin', accentHex: '#475569', palette: ['#0F172A', '#475569', '#D97706'], signatureHint: 'Épaules architecturales, capes structurées et modernité chic.' },
];

// ---------------------------------------------------------------------------
// 5 architectures sculpturales (2 classiques du monde + 3 inédites Geniis)
// ---------------------------------------------------------------------------
export const CATALOG_ARCHITECTURES: FashionArchitectureStyle[] = [
  { id: 'classique_maitrise', label: 'Classique Maîtrisé', origin: 'classique_monde', description: 'Proportions emblématiques fidèles à la tradition du pays.', sculptDelta: {}, meterBonus: 0 },
  { id: 'couture_contemporaine', label: 'Héritage Revisité', origin: 'classique_monde', description: 'Version allégée et cintrée pour un porté moderne urbain.', sculptDelta: { waist: -0.04, length: -0.04 }, meterBonus: 0.2 },
  { id: 'drape_origami', label: 'Drapé Origami Inédit', origin: 'inedit_geniis', description: 'Plis architecturaux angulaires et ceinture sculptée avant-gardiste.', sculptDelta: { shoulders: 0.1, pleats: 0.45, asymmetry: 0.22 }, meterBonus: 0.7 },
  { id: 'asymetrie_podium', label: 'Asymétrie Cathédrale', origin: 'inedit_geniis', description: 'Coupe déstructurée haute couture pensée pour tapis rouge et podium.', sculptDelta: { shoulders: 0.14, hem: 0.18, asymmetry: 0.36, length: 0.06 }, meterBonus: 0.9 },
  { id: 'modulable_2en1', label: 'Modulable 2-en-1', origin: 'inedit_geniis', description: 'Base épurée + sur-jupe ou cape amovible pour passer de la dot à la soirée.', sculptDelta: { waist: -0.05, hips: 0.1, hem: 0.22, beltWidth: 0.3 }, meterBonus: 1.1 },
];

// ---------------------------------------------------------------------------
// 3 niveaux de finition
// ---------------------------------------------------------------------------
export const CATALOG_FINISHES: FashionFinishLevel[] = [
  { id: 'minimaliste', label: 'Minimaliste Épuré', detailNote: 'Coutures invisibles, lignes pures, tombé naturel du tissu.', priceMultiplier: 1.0, difficultyBump: 0 },
  { id: 'broderie_royale', label: 'Broderie & Perlage Royal', detailNote: 'Galons brodés, encolure travaillée et ourlet souligné.', priceMultiplier: 1.28, difficultyBump: 1 },
  { id: 'fusion_bimatiere', label: 'Fusion Bi-Matière Couture', detailNote: 'Mariage pagne/tissé principal + soie, organza ou dentelle contrastée.', priceMultiplier: 1.42, difficultyBump: 1 },
];

export const TOTAL_CATALOG_MODELS =
  CATALOG_SILHOUETTES.length *
  CATALOG_CULTURES.length *
  CATALOG_ARCHITECTURES.length *
  CATALOG_FINISHES.length; // 36 * 20 * 5 * 3 = 10 800

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(v * 100) / 100));
}

function mergeSculpt(
  base: Partial<GarmentSculptParams>,
  delta: Partial<GarmentSculptParams>,
): GarmentSculptParams {
  return {
    shoulders: clamp((base.shoulders ?? DEFAULT_GARMENT_SCULPT.shoulders) + (delta.shoulders ?? 0), 0.7, 1.35),
    bust: clamp((base.bust ?? DEFAULT_GARMENT_SCULPT.bust) + (delta.bust ?? 0), 0.75, 1.3),
    waist: clamp((base.waist ?? DEFAULT_GARMENT_SCULPT.waist) + (delta.waist ?? 0), 0.65, 1.35),
    hips: clamp((base.hips ?? DEFAULT_GARMENT_SCULPT.hips) + (delta.hips ?? 0), 0.75, 1.4),
    hem: clamp((base.hem ?? DEFAULT_GARMENT_SCULPT.hem) + (delta.hem ?? 0), 0.6, 1.55),
    length: clamp((base.length ?? DEFAULT_GARMENT_SCULPT.length) + (delta.length ?? 0), 0.62, 1.25),
    pleats: clamp((base.pleats ?? DEFAULT_GARMENT_SCULPT.pleats) + (delta.pleats ?? 0), 0, 1.8),
    asymmetry: clamp((base.asymmetry ?? DEFAULT_GARMENT_SCULPT.asymmetry) + (delta.asymmetry ?? 0), -0.5, 0.5),
    collarHeight: clamp((base.collarHeight ?? DEFAULT_GARMENT_SCULPT.collarHeight) + (delta.collarHeight ?? 0), 0, 1),
    beltWidth: clamp((base.beltWidth ?? DEFAULT_GARMENT_SCULPT.beltWidth) + (delta.beltWidth ?? 0), 0, 1),
  };
}

function bumpDifficulty(
  base: 'accessible' | 'intermediaire' | 'haute_couture',
  bump: number,
): 'accessible' | 'intermediaire' | 'haute_couture' {
  const order: Array<'accessible' | 'intermediaire' | 'haute_couture'> = [
    'accessible',
    'intermediaire',
    'haute_couture',
  ];
  const idx = Math.min(order.length - 1, order.indexOf(base) + bump);
  return order[idx];
}

export function getFashionModelByIndex(index: number): GeneratedFashionModel {
  const safeIdx = ((Math.floor(index) % TOTAL_CATALOG_MODELS) + TOTAL_CATALOG_MODELS) % TOTAL_CATALOG_MODELS;
  const fCount = CATALOG_FINISHES.length;
  const aCount = CATALOG_ARCHITECTURES.length;
  const cCount = CATALOG_CULTURES.length;

  const fi = safeIdx % fCount;
  const ai = Math.floor(safeIdx / fCount) % aCount;
  const ci = Math.floor(safeIdx / (fCount * aCount)) % cCount;
  const si = Math.floor(safeIdx / (fCount * aCount * cCount)) % CATALOG_SILHOUETTES.length;

  const sil = CATALOG_SILHOUETTES[si];
  const cul = CATALOG_CULTURES[ci];
  const arch = CATALOG_ARCHITECTURES[ai];
  const fin = CATALOG_FINISHES[fi];

  const estimatedMeters = Math.round((sil.baseMeters + arch.meterBonus) * 10) / 10;
  const estimatedPagnes6Yds = Math.max(1, Math.ceil((estimatedMeters / 0.9144) / 6));
  const estimatedPriceXof = Math.round((sil.basePriceXof * fin.priceMultiplier) / 500) * 500;
  const refCode = `GEN-${cul.code}-${String(safeIdx + 1).padStart(5, '0')}`;

  return {
    index: safeIdx,
    refCode,
    name: `${sil.label} · ${cul.country} (${arch.label})`,
    origin: arch.origin,
    silhouetteId: sil.id,
    baseCutId: sil.baseCutId,
    country: cul.country,
    countryCode: cul.code,
    cultureId: cul.id,
    heritage: cul.heritage,
    architectureLabel: arch.label,
    architectureId: arch.id,
    finishLabel: fin.label,
    fabricId: cul.fabricId,
    swatchId: cul.swatchId,
    gender: sil.gender,
    occasion: sil.occasion,
    difficulty: bumpDifficulty(sil.difficulty, fin.difficultyBump),
    estimatedMeters,
    estimatedPagnes6Yds,
    estimatedPriceXof,
    accentHex: cul.accentHex,
    palette: cul.palette,
    neckline: sil.defaultNeckline,
    sleeves: sil.defaultSleeves,
    story: `${arch.description} ${cul.signatureHint} Finition : ${fin.detailNote}`,
    sculpt: mergeSculpt(sil.sculpt, arch.sculptDelta),
  };
}

// Galerie Signature — Créations iconiques & jamais vues mises en avant
export const SIGNATURE_FASHION_MODELS: GeneratedFashionModel[] = [
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'robe_origami') * (20 * 5 * 3) +
        0 * (5 * 3) +
        2 * 3 +
        2,
    ),
    isSignature: true,
    refCode: 'SIG-BJ-JP-01',
    name: 'Robe-Origami Kanvo × Kyoto',
    origin: 'inedit_geniis',
    fusionCultureCountry: 'Japon',
    story: 'Pièce inédite mariant le Kanvo tissé d’Abomey aux plis origami japonais et à une ceinture obi sculptée. Idéale podium, dot chic ou gala.',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'agbada_solaire') * (20 * 5 * 3) +
        0 * (5 * 3) +
        3 * 3 +
        1,
    ),
    isSignature: true,
    refCode: 'SIG-BJ-02',
    name: 'Agbada-Solaire Néo-Abomey',
    origin: 'inedit_geniis',
    story: 'Cape asymétrique majestueuse à arête dorée et col officier sculpté, pensée pour mariages royaux et tapis rouge.',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'sirene_cathedrale') * (20 * 5 * 3) +
        3 * (5 * 3) +
        4 * 3 +
        2,
    ),
    isSignature: true,
    refCode: 'SIG-GH-FR-03',
    name: 'Sirène-Cathédrale Kente × Paris',
    origin: 'inedit_geniis',
    fusionCultureCountry: 'France',
    story: 'Corset haute couture architecturé en Kente royal associé à une sur-traîne amovible réversible (cérémonie → soirée).',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'caftan_papillon_2') * (20 * 5 * 3) +
        5 * (5 * 3) +
        2 * 3 +
        2,
    ),
    isSignature: true,
    refCode: 'SIG-ML-MA-04',
    name: 'Caftan-Papillon Bogolan & Soie Liquide',
    origin: 'inedit_geniis',
    fusionCultureCountry: 'Maroc',
    story: 'Alliance graphique entre le Bogolan malien et la fluidité du caftan fassi : dos plissé soleil qui s’ouvre à chaque pas.',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'tailleur_kimono') * (20 * 5 * 3) +
        2 * (5 * 3) +
        2 * 3 +
        2,
    ),
    isSignature: true,
    refCode: 'SIG-SN-JP-05',
    name: 'Tailleur-Kimono Bazin & Organza',
    origin: 'inedit_geniis',
    fusionCultureCountry: 'Japon',
    story: 'Veste structurée croisée en Bazin Riche brillant avec manches kimono et panneau organza contrasté.',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'modulable_3en1') * (20 * 5 * 3) +
        1 * (5 * 3) +
        4 * 3 +
        2,
    ),
    isSignature: true,
    refCode: 'SIG-CI-06',
    name: 'Ensemble Modulable 3-en-1 « Dot-to-Gala »',
    origin: 'inedit_geniis',
    story: 'Une base Kita/Wax intelligente transformable en tenue de dot, cocktail puis soirée grâce à sa jupe/cape clipsable — économise du tissu !',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'cape_pagode') * (20 * 5 * 3) +
        7 * (5 * 3) +
        3 * 3 +
        2,
    ),
    isSignature: true,
    refCode: 'SIG-CM-07',
    name: 'Cape-Pagode Ndop & Velours Royal',
    origin: 'inedit_geniis',
    story: 'Volume architectural d’épaules pagodes inspiré du Ndop camerounais pour défilés internationaux et shootings magazine.',
  },
  {
    ...getFashionModelByIndex(
      CATALOG_SILHOUETTES.findIndex((s) => s.id === 'robe_trapeze_soleil') * (20 * 5 * 3) +
        8 * (5 * 3) +
        0 * 3 +
        1,
    ),
    isSignature: true,
    refCode: 'SIG-CD-08',
    name: 'Robe Solaire Pagne Congolais',
    origin: 'classique_monde',
    story: 'Grand classique festif aux plis généreux mettant parfaitement en valeur les rosaces et bordures de Wax.',
  },
];

export interface FashionCatalogQuery {
  search?: string;
  origin?: 'all' | FashionModelOrigin | 'signature';
  countryCode?: string;
  gender?: 'all' | 'femme' | 'homme' | 'mixte';
  difficulty?: 'all' | 'accessible' | 'intermediaire' | 'haute_couture';
  favoriteIndices?: number[];
  onlyFavorites?: boolean;
  page?: number;
  pageSize?: number;
}

export interface FashionCatalogSearchResult {
  totalMatches: number;
  page: number;
  pageSize: number;
  items: GeneratedFashionModel[];
}

export function searchFashionCatalog10k(query: FashionCatalogQuery): FashionCatalogSearchResult {
  const pageSize = Math.min(48, Math.max(6, query.pageSize || 18));
  const page = Math.max(1, query.page || 1);
  const q = (query.search || '').trim().toLowerCase();
  const favSet = query.onlyFavorites ? new Set(query.favoriteIndices || []) : null;

  if (query.origin === 'signature' && !query.onlyFavorites) {
    const filtered = SIGNATURE_FASHION_MODELS.filter((m) => {
      if (query.countryCode && query.countryCode !== 'ALL' && m.countryCode !== query.countryCode) return false;
      if (query.gender && query.gender !== 'all' && m.gender !== query.gender) return false;
      if (query.difficulty && query.difficulty !== 'all' && m.difficulty !== query.difficulty) return false;
      if (q && !`${m.name} ${m.country} ${m.heritage} ${m.story} ${m.refCode} ${m.occasion}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return {
      totalMatches: filtered.length,
      page: 1,
      pageSize: filtered.length || pageSize,
      items: filtered,
    };
  }

  // Filter indices mathematically across all 10 800 models in < 3 ms
  const fCount = CATALOG_FINISHES.length;
  const aCount = CATALOG_ARCHITECTURES.length;
  const cCount = CATALOG_CULTURES.length;

  const matchedIndices: number[] = [];
  if (favSet) {
    for (const idx of favSet) {
      if (idx >= 0 && idx < TOTAL_CATALOG_MODELS) matchedIndices.push(idx);
    }
  } else {
    for (let si = 0; si < CATALOG_SILHOUETTES.length; si++) {
      const sil = CATALOG_SILHOUETTES[si];
      if (query.gender && query.gender !== 'all' && sil.gender !== query.gender) continue;
      for (let ci = 0; ci < cCount; ci++) {
        const cul = CATALOG_CULTURES[ci];
        if (query.countryCode && query.countryCode !== 'ALL' && cul.code !== query.countryCode) continue;
        for (let ai = 0; ai < aCount; ai++) {
          const arch = CATALOG_ARCHITECTURES[ai];
          if (query.origin && query.origin !== 'all' && arch.origin !== query.origin) continue;
          for (let fi = 0; fi < fCount; fi++) {
            const fin = CATALOG_FINISHES[fi];
            if (query.difficulty && query.difficulty !== 'all' && bumpDifficulty(sil.difficulty, fin.difficultyBump) !== query.difficulty) {
              continue;
            }
            if (q) {
              const hay = `${sil.label} ${sil.occasion} ${cul.country} ${cul.heritage} ${arch.label} ${fin.label} ${cul.code}`.toLowerCase();
              if (!hay.includes(q)) continue;
            }
            matchedIndices.push(si * (cCount * aCount * fCount) + ci * (aCount * fCount) + ai * fCount + fi);
          }
        }
      }
    }
  }

  const start = (page - 1) * pageSize;
  const slice = matchedIndices.slice(start, start + pageSize);
  return {
    totalMatches: matchedIndices.length,
    page,
    pageSize,
    items: slice.map((idx) => getFashionModelByIndex(idx)),
  };
}

export function inventAvantGardeModel(
  seed?: number,
  cultureACode?: string,
  cultureBCode?: string,
): GeneratedFashionModel {
  const rngSeed = seed ?? Math.floor(Date.now() % 100000);
  const silIdx = rngSeed % CATALOG_SILHOUETTES.length;
  const cA =
    CATALOG_CULTURES.find((c) => c.code === cultureACode) ||
    CATALOG_CULTURES[rngSeed % CATALOG_CULTURES.length];
  let cB =
    CATALOG_CULTURES.find((c) => c.code === cultureBCode) ||
    CATALOG_CULTURES[(rngSeed * 7 + 3) % CATALOG_CULTURES.length];
  if (cB.code === cA.code) {
    cB = CATALOG_CULTURES[(CATALOG_CULTURES.indexOf(cA) + 5) % CATALOG_CULTURES.length];
  }
  const archIdx = 2 + (rngSeed % 3); // always one of the 3 avant-garde architectures
  const finishIdx = 1 + (rngSeed % 2); // royale or bi-matière

  const baseIdx =
    silIdx * (CATALOG_CULTURES.length * CATALOG_ARCHITECTURES.length * CATALOG_FINISHES.length) +
    CATALOG_CULTURES.indexOf(cA) * (CATALOG_ARCHITECTURES.length * CATALOG_FINISHES.length) +
    archIdx * CATALOG_FINISHES.length +
    finishIdx;
  const base = getFashionModelByIndex(baseIdx);

  return {
    ...base,
    isSignature: true,
    refCode: `LAB-${cA.code}${cB.code}-${String(rngSeed % 9999).padStart(4, '0')}`,
    name: `${CATALOG_SILHOUETTES[silIdx].label} · Fusion ${cA.country} × ${cB.country}`,
    origin: 'inedit_geniis',
    fusionCultureCountry: cB.country,
    story: `Création inédite imaginée en fusionnant ${cA.heritage} (${cA.country}) et ${cB.heritage} (${cB.country}) sur une architecture « ${base.architectureLabel} ». ${base.finishLabel}.`,
    sculpt: mergeSculpt(base.sculpt, {
      asymmetry: (rngSeed % 2 === 0 ? 1 : -1) * 0.24,
      pleats: 0.25,
    }),
  };
}
