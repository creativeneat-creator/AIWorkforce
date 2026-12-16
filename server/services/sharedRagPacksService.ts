import crypto from 'node:crypto';
import type { SharedKnowledgePack, TocSyllabusRecord } from '../../src/shared/types.ts';
import {
  doesPackMatchAcademicLevel,
  findCountrySpec,
  getRoleFamily,
  type RoleFamily,
} from '../../src/shared/roleIntelligence.ts';
import { extractReadableTextFromBuffer } from './deskFileStorage.ts';
import { createEnterpriseClause } from './grandRagAndCacheService.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from './unifiedAiBrain.ts';

function isMissingTableError(err: any): boolean {
  const msg = String(err?.message || err?.details || err?.hint || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function normStr(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

const NOW_ISO = new Date().toISOString();

const SEEDED_SHARED_PACKS: SharedKnowledgePack[] = [
  {
    id: 'pack-bj-tutor-4eme',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: '4ème',
    subject: 'Tronc Commun (Maths, PC, Français, SVT, HG, Anglais)',
    language: 'fr',
    title: 'Programme Officiel Bénin · Classe de 4ème (APC Collège)',
    summary:
      'Référentiel complet du programme béninois de 4ème selon l’Approche Par Compétences (APC) : chapitres clés, savoir-faire exigibles aux interrogations et devoirs surveillés.',
    chapters: [
      'MATHÉMATIQUES 4ème : Nombres rationnels et calcul littéral (développement, factorisation simple)',
      'MATHÉMATIQUES 4ème : Équations et inéquations du 1er degré à une inconnue & problèmes concrets',
      'MATHÉMATIQUES 4ème : Géométrie — Distance, médiatrice, bissectrice, cercle et angles au centre',
      'MATHÉMATIQUES 4ème : Triangles (droite des milieux, Thalès dans le triangle, Pythagore introduction) & Translations/Vecteurs',
      'MATHÉMATIQUES 4ème : Statistiques élémentaires et proportionnalité (pourcentages, échelles, vitesses)',
      'PHYSIQUE-CHIMIE 4ème : Circuits électriques (intensité, tension, loi d’Ohm, associations en série/dérivation)',
      'PHYSIQUE-CHIMIE 4ème : Optique géométrique (propagation rectiligne de la lumière, ombres, réflexion, lentilles)',
      'PHYSIQUE-CHIMIE 4ème : Atomes, molécules, réactions chimiques, conservation de la masse et équations bilans',
      'FRANÇAIS 4ème : Grammaire (propositions subordonnées, voix active/passive, concordance des temps)',
      'FRANÇAIS 4ème : Rédaction narrative, portrait, texte argumentatif simple et compte-rendu de lecture',
      'SVT 4ème : Reproduction humaine, hygiène, nutrition végétale/animale, géologie interne et volcans/séismes',
      'HISTOIRE-GÉOGRAPHIE 4ème : Traite négrière, royaumes africains (Danxomè, Oyo, Ashanti), Révolution industrielle et géographie du Bénin/Afrique',
      'ANGLAIS 4ème : Past simple / Past continuous, Present perfect, comparatifs/superlatifs et compréhension écrite',
    ],
    keyReferences: [
      'Approche Par Compétences (APC) — MEMP / MESTFP Bénin',
      'Collection CIAM / Mathématiques 4ème & Physique-Chimie 4ème',
      'Calendrier scolaire béninois : Interrogations écrites, Devoirs Surveillés (DS1/DS2) et Compositions trimestrielles',
    ],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 1420,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-3eme-bepc',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: '3ème (BEPC)',
    subject: 'Préparation BEPC Bénin · Toutes matières',
    language: 'fr',
    title: 'Programme Officiel Bénin · 3ème & Préparation BEPC',
    summary:
      'Programme d’examen BEPC Bénin : théorèmes fondamentaux, annales types, méthodologie de rédaction et gestion du barème.',
    chapters: [
      'MATHS 3ème : Calcul sur les radicaux, identités remarquables et systèmes d’équations/inéquations à 2 inconnues',
      'MATHS 3ème : Théorème de Thalès, Théorème de Pythagore, Trigonométrie dans le triangle rectangle (sin, cos, tan)',
      'MATHS 3ème : Vecteurs, coordonnées dans un repère orthonormé, équations de droites et fonctions affines/linéaires',
      'MATHS 3ème : Pyramides, cônes de révolution, sections planes et statistiques',
      'PHYSIQUE-CHIMIE 3ème : Forces, travail et puissance mécanique, énergie mécanique et résistance électrique',
      'PHYSIQUE-CHIMIE 3ème : Chimie organique (alcanes, combustion), solutions aqueuses acides/basiques, pH et métaux',
      'FRANÇAIS BEPC : Compréhension de texte, grammaire d’analyse, rédaction argumentative et œuvre intégrale au programme',
      'SVT BEPC : Système nerveux, immunologie, génétique mendélienne et nutrition humaine',
    ],
    keyReferences: [
      'Annales officielles BEPC Bénin (MESTFP)',
      'Fiches méthodes APC Situations d’Évaluation (SA)',
    ],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 2150,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-tle-bac',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: 'Terminale (BAC C/D/A)',
    subject: 'Préparation Baccalauréat Bénin',
    language: 'fr',
    title: 'Programme Officiel Bénin · Terminale & Baccalauréat (C, D, A)',
    summary:
      'Notions phares du Baccalauréat béninois : analyse, probabilités, physique nucléaire/oscillations, SVT génétique et philosophie.',
    chapters: [
      'MATHS Tle C/D : Nombres complexes, suites numériques, limites, continuité, dérivabilité, fonctions ln et exp',
      'MATHS Tle C/D : Calcul intégral, équations différentielles, probabilités conditionnelles et lois usuelles',
      'PHYSIQUE-CHIMIE Tle : Cinématique, dynamique newtonienne, oscillations mécaniques/électriques RLC, chimie des solutions/cinétique',
      'SVT Tle D : Synthèse des protéines, génétique humaine, immunologie, régulation hormonale et reproduction',
      'PHILOSOPHIE Tle : Dissertation philosophique et commentaire de texte selon les thèmes officiels',
    ],
    keyReferences: ['Office du Baccalauréat du Bénin (OB)', 'Épreuves types séries C, D, A1/A2'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 980,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-cm2-cep',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: 'CM2 (CEP)',
    subject: 'Primaire · Fondamentaux & CEP',
    language: 'fr',
    title: 'Programme Officiel Bénin · CM2 & Préparation CEP',
    summary: 'Lecture, expression écrite, calcul rapide, problèmes de proportionnalité et éveil scientifique/social.',
    chapters: [
      'MATHÉMATIQUES CM2 : Grands nombres, fractions, nombres décimaux, règle de trois, pourcentages et aires/périmètres',
      'FRANÇAIS CM2 : Dictée préparée, conjugaison (temps simples et composés), analyse grammaticale et rédaction guidée',
      'EST / ES CM2 : Corps humain, environnement, hygiène, histoire et géographie du Bénin',
    ],
    keyReferences: ['Programme Primaire APC Bénin — Examen CEP'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 610,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-ci-tutor-3eme-bepc',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'CI',
    levelOrSector: '3ème (BEPC)',
    subject: 'Programme Côte d’Ivoire 3ème',
    language: 'fr',
    title: 'Programme Officiel Côte d’Ivoire · 3ème & BEPC (APC)',
    summary: 'Programme ivoirien de 3ème (MENA) : Mathématiques, Physique-Chimie, SVT, Français et Anglais.',
    chapters: [
      'MATHS 3ème CI : Calcul numérique, racines carrées, Thalès, triangles rectangles & trigonométrie, vecteurs et affine',
      'PHYSIQUE-CHIMIE 3ème CI : Poids et masse, travail/puissance, optique (lentilles), alcanes et solutions aqueuses',
      'FRANÇAIS 3ème CI : Orthographe, résumé de texte, texte argumentatif et étude d’œuvres',
      'SVT 3ème CI : Alimentation, digestion, sang, reproduction et sols',
    ],
    keyReferences: ['MENA Côte d’Ivoire — DECO Annales BEPC'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 890,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-sn-tutor-3eme-bfem',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'SN',
    levelOrSector: '3ème (BFEM)',
    subject: 'Programme Sénégal 3ème',
    language: 'fr',
    title: 'Programme Officiel Sénégal · 3ème & BFEM',
    summary: 'Référentiel sénégalais du cycle moyen (3ème) et préparation au Brevet de Fin d’Études Moyennes (BFEM).',
    chapters: [
      'MATHS 3ème SN : Racines carrées, équations/inéquations, Thalès, trigonométrie, vecteurs et géométrie dans l’espace',
      'PC 3ème SN : Lentilles convergentes, énergie électrique, hydrocarbures et acides-bases',
      'FRANÇAIS BFEM : Texte suivi de questions, rédaction et grammaire',
    ],
    keyReferences: ['Ministère de l’Éducation Nationale Sénégal — Annales BFEM'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 740,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-fr-tutor-4eme-3eme',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'FR',
    levelOrSector: '4ème / 3ème (Cycle 4 · Brevet)',
    subject: 'Programme Éducation Nationale France',
    language: 'fr',
    title: 'Programme Officiel France · Cycle 4 (4ème & 3ème / DNB Brevet)',
    summary: 'Attendus officiels Cycle 4 Éducation Nationale française et entraînement au Diplôme National du Brevet.',
    chapters: [
      'MATHS Cycle 4 : Nombres relatifs, puissances, calcul littéral, équations, Thalès, Pythagore, trigonométrie, fonctions et probabilités',
      'PHYSIQUE-CHIMIE Cycle 4 : Transformations chimiques, atomes/ions/pH, électricité (U=RI, P=UI), vitesse et énergie',
      'FRANÇAIS Cycle 4 : Dictée, réécriture, questions de compréhension/analyse d’image et sujet d’imagination/réflexion',
      'HISTOIRE-GÉO-EMC DNB : Guerres mondiales, Guerre froide, Ve République, aires urbaines et citoyenneté',
    ],
    keyReferences: ['Bulletin Officiel Éducation Nationale (Cycle 4)', 'Annales DNB'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 1680,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-6eme',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: '6ème',
    subject: 'Tronc Commun Collège (Maths, Français, PC/SVT, HG, Anglais)',
    language: 'fr',
    title: 'Programme Officiel Bénin · Classe de 6ème (APC Entrée au Collège)',
    summary:
      'Transition Primaire → Collège selon l’Approche Par Compétences (APC) au Bénin : bases arithmétiques, géométrie plane, orthographe/grammaire, SVT et initiation scientifique.',
    chapters: [
      'MATHÉMATIQUES 6ème : Nombres entiers et décimaux, opérations, multiples/diviseurs et fractions simples',
      'MATHÉMATIQUES 6ème : Géométrie — Droites parallèles et perpendiculaires, segments, médiatrice, cercle, triangles et quadrilatères usuels',
      'MATHÉMATIQUES 6ème : Périmètres, aires, volumes simples (pavé droit) et proportionnalité de base',
      'FRANÇAIS 6ème : Classes grammaticales, fonctions de base (sujet, COD/COI), temps simples/composés et rédaction narrative',
      'SVT / SCIENCES 6ème : Êtres vivants et milieux, nutrition des plantes/animaux, hygiène et environnement',
      'HISTOIRE-GÉOGRAPHIE 6ème : Préhistoire, Égypte antique, repères géographiques du Bénin et de l’Afrique de l’Ouest',
      'ANGLAIS 6ème : Salutations, présent simple / présent continu, vocabulaire du quotidien scolaire et familial',
    ],
    keyReferences: ['Programme officiel APC Bénin — Classe de 6ème (MESTFP)', 'Collection CIAM 6ème'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 870,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-5eme',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: '5ème',
    subject: 'Tronc Commun Collège (Maths, PC, Français, SVT, HG, Anglais)',
    language: 'fr',
    title: 'Programme Officiel Bénin · Classe de 5ème (APC Collège)',
    summary:
      'Programme béninois de 5ème (APC) : nombres relatifs, symétrie centrale, géométrie des angles, circuits électriques simples, chimie de base et analyse grammaticale.',
    chapters: [
      'MATHÉMATIQUES 5ème : Nombres décimaux relatifs (addition, soustraction, comparaison) et priorités opératoires',
      'MATHÉMATIQUES 5ème : Fractions (comparaison, somme, produit) et introduction au calcul littéral',
      'MATHÉMATIQUES 5ème : Symétrie centrale, angles (alternes-internes, correspondants), triangles et parallélogrammes',
      'PHYSIQUE-CHIMIE 5ème : États de la matière, mélanges, masse/volume, circuits électriques simples et conducteurs/isolants',
      'FRANÇAIS 5ème : Accord du participe passé, propositions juxtaposées/coordonnées, récit d’aventure et portrait',
      'SVT 5ème : Respiration, circulation sanguine, reproduction des plantes et équilibre écologique',
      'ANGLAIS 5ème : Prétérit régulier/irrégulier, modaux simples (can/must), description et compréhension écrite',
    ],
    keyReferences: ['Programme officiel APC Bénin — Classe de 5ème (MESTFP)'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 910,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-2nde',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: '2nde (Seconde C/D/A)',
    subject: 'Lycée Tronc Commun & Séries Scientifiques/Littéraires',
    language: 'fr',
    title: 'Programme Officiel Bénin · Classe de Seconde (2nde C, D, A)',
    summary:
      'Entrée au lycée au Bénin (MESTFP) : calcul algébrique, vecteurs et repérage, fonctions usuelles, mécanique/chimie quantitative et dissertation littéraire.',
    chapters: [
      'MATHÉMATIQUES 2nde : Ensembles de nombres, intervalles, valeur absolue, inéquations et tableaux de signes',
      'MATHÉMATIQUES 2nde : Généralités sur les fonctions, variations, fonctions affines, carré et inverse',
      'MATHÉMATIQUES 2nde : Vecteurs du plan, colinéarité, géométrie analytique et trigonométrie sur le cercle',
      'PHYSIQUE-CHIMIE 2nde : Quantité de matière (mole), concentration molaire, forces/équilibre et cinématique de base',
      'FRANÇAIS 2nde : Méthodologie du commentaire composé, de la dissertation et genres littéraires africains/francophones',
      'SVT 2nde : Structure cellulaire, métabolisme, géodynamique et génétique introductive',
    ],
    keyReferences: ['Programme officiel Lycée Bénin (APC — MESTFP)', 'Collection CIAM Seconde'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 790,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-1ere',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: '1ère (Première C/D/A)',
    subject: 'Lycée Séries C, D & A · Toutes matières',
    language: 'fr',
    title: 'Programme Officiel Bénin · Classe de Première (1ère C, D, A)',
    summary:
      'Consolidation pré-Baccalauréat au Bénin : polynômes du 2nd degré, dérivation, barycentres/produit scalaire, optique/chimie organique et préparation aux épreuves du BAC.',
    chapters: [
      'MATHÉMATIQUES 1ère : Équations/inéquations du second degré (discriminant), polynômes et systèmes linéaires',
      'MATHÉMATIQUES 1ère : Dérivation, tangentes, étude complète de fonctions et suites numériques',
      'MATHÉMATIQUES 1ère : Produit scalaire, barycentre, trigonométrie avancée et dénombrement/probabilités',
      'PHYSIQUE-CHIMIE 1ère : Travail/énergie cinétique & potentielle, électrostatique, oxydoréduction et alcanes/alcènes',
      'FRANÇAIS 1ère : Maîtrise de l’écrit pré-BAC (dissertation, commentaire composé, contraction de texte)',
      'SVT 1ère : Mitose/méiose, réplication de l’ADN, énergie cellulaire et tectonique des plaques',
    ],
    keyReferences: ['Programme officiel Lycée Bénin — 1ère (MESTFP)'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 760,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-bj-tutor-cm1',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'BJ',
    levelOrSector: 'CM1 (Primaire)',
    subject: 'Primaire Fondamentaux · CM1',
    language: 'fr',
    title: 'Programme Officiel Bénin · CM1 (APC Primaire)',
    summary: 'Consolidation des bases avant le CM2/CEP : opérations sur grands nombres et décimaux, fractions, dictée, conjugaison et éveil.',
    chapters: [
      'MATHÉMATIQUES CM1 : Numération jusqu’aux millions, 4 opérations, fractions simples et mesures de longueur/masse/durée',
      'FRANÇAIS CM1 : Conjugaison (présent, futur, imparfait, passé composé), accords sujet-verbe et rédaction de paragraphes',
      'EST / ES CM1 : Découverte scientifique, hygiène, civisme et géographie du Bénin',
    ],
    keyReferences: ['Programme Primaire APC Bénin — MEMP'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 430,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-ci-tutor-4eme',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'CI',
    levelOrSector: '4ème',
    subject: 'Programme Côte d’Ivoire 4ème (MENA)',
    language: 'fr',
    title: 'Programme Officiel Côte d’Ivoire · Classe de 4ème (APC)',
    summary: 'Programme ivoirien de 4ème (MENA) : nombres rationnels, géométrie (Thalès/triangles), optique/électricité et expression écrite.',
    chapters: [
      'MATHS 4ème CI : Nombres décimaux relatifs, nombres rationnels, calcul littéral et géométrie du triangle',
      'PHYSIQUE-CHIMIE 4ème CI : Lumière et propagation, sources électriques, atomes et réactions chimiques',
      'FRANÇAIS / SVT 4ème CI : Grammaire, rédaction structurée, reproduction et géologie',
    ],
    keyReferences: ['MENA Côte d’Ivoire — Progressions APC 4ème'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 520,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-ci-tutor-tle-bac',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'CI',
    levelOrSector: 'Terminale (BAC C/D/A)',
    subject: 'Préparation Baccalauréat Côte d’Ivoire',
    language: 'fr',
    title: 'Programme Officiel Côte d’Ivoire · Terminale & Baccalauréat (DECO)',
    summary: 'Préparation complète au Baccalauréat ivoirien : analyse, probabilités, physique-chimie, SVT et philosophie.',
    chapters: [
      'MATHS Tle CI : Limites, continuité, dérivabilité, fonctions ln/exp, intégrales, complexes et probabilités',
      'PHYSIQUE-CHIMIE Tle CI : Cinématique, champs magnétiques/électriques, RLC, cinétique chimique et acides-bases',
      'SVT & PHILO Tle CI : Génétique, immunologie, dissertation et commentaire philosophique',
    ],
    keyReferences: ['DECO Côte d’Ivoire — Annales Baccalauréat'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 680,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-sn-tutor-tle-bac',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'SN',
    levelOrSector: 'Terminale (BAC S1/S2/L)',
    subject: 'Préparation Baccalauréat Sénégal',
    language: 'fr',
    title: 'Programme Officiel Sénégal · Terminale & Baccalauréat (S1, S2, L)',
    summary: 'Attendus officiels du Baccalauréat sénégalais (Office du Bac) : maths, physique-chimie, SVT et philosophie.',
    chapters: [
      'MATHS Tle S Sénégal : Analyse (limites, primitives, équations différentielles), nombres complexes et probabilités',
      'PC / SVT Tle S Sénégal : Mécanique, oscillations, chimie organique, acides-bases, système nerveux et génétique',
    ],
    keyReferences: ['Office du Baccalauréat du Sénégal (UCAD)'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 540,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-fr-tutor-6eme-5eme',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'FR',
    levelOrSector: '6ème / 5ème (Cycle 3 & Cycle 4)',
    subject: 'Programme Éducation Nationale France 6ème-5ème',
    language: 'fr',
    title: 'Programme Officiel France · Collège 6ème & 5ème',
    summary: 'Socle commun France 6ème/5ème : fractions, nombres relatifs, proportionnalité, grammaire/orthographe et méthodologie collège.',
    chapters: [
      'MATHS 6ème-5ème FR : Fractions, décimaux, nombres relatifs, symétries axiale/centrale, angles et proportionnalité',
      'FRANÇAIS 6ème-5ème FR : Classes grammaticales, conjugaison, analyse littéraire et expression écrite',
      'SCIENCES FR : Physique-Chimie (états, mélanges, circuits), SVT et Technologie',
    ],
    keyReferences: ['Bulletin Officiel Éducation Nationale France'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 940,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-fr-tutor-lycee',
    roleFamily: 'pedagogy_tutor',
    countryCode: 'FR',
    levelOrSector: '2nde / 1ère / Terminale (Lycée & BAC)',
    subject: 'Programme Lycée France & Spécialités BAC',
    language: 'fr',
    title: 'Programme Officiel France · Lycée (Seconde, Première & Terminale BAC)',
    summary: 'Attendus Lycée général/technologique en France : spécialité Maths, Physique-Chimie, SVT, SES, Français EAF et Philosophie.',
    chapters: [
      'MATHS Lycée FR : Fonctions, vecteurs, dérivation, suites, intégrales, logarithme/exponentielle et probabilités',
      'PHYSIQUE-CHIMIE & SVT FR : Transformations, dosages, mécanique, ondes, génétique et climat',
      'FRANÇAIS (1ère) & PHILO (Tle) FR : Commentaire, dissertation et préparation Grand Oral',
    ],
    keyReferences: ['Bulletin Officiel Lycée — Eduscol'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 1050,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-ohada-finance-syscohada',
    roleFamily: 'finance_accounting',
    countryCode: 'BJ',
    levelOrSector: 'SYSCOHADA Révisé & Fiscalité UEMOA',
    subject: 'Comptabilité & Fiscalité OHADA',
    language: 'fr',
    title: 'Référentiel Comptable SYSCOHADA Révisé & Fiscalité UEMOA (BJ/CI/SN/TG)',
    summary:
      'Plan des comptes SYSCOHADA révisé (classes 1 à 8), règles TVA 18%, retenues AIB/BNC, états financiers annuels (Bilan, Compte de Résultat, TFT) et calendrier déclaratif.',
    chapters: [
      'Classe 1 à 5 : Capitaux propres, Immobilisations, Stocks, Tiers (401/411/44 TVA) et Trésorerie',
      'Classe 6 à 8 : Charges et Produits HAO/AO, dotations aux amortissements et cessions d’actifs',
      'TVA 18% (ou taux national applicable), retenues à la source prestataires (AIB) et rapprochements bancaires',
      'États financiers SYSCOHADA révisé : Bilan, Compte de résultat, Tableau des Flux de Trésorerie (TFT) et Notes annexes',
    ],
    keyReferences: ['Acte Uniforme OHADA relatif au Droit Comptable et à l’Information Financière (AUDCIF)'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 1120,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-fr-finance-pcg',
    roleFamily: 'finance_accounting',
    countryCode: 'FR',
    levelOrSector: 'PCG France & Fiscalité PME',
    subject: 'Comptabilité & Fiscalité France',
    language: 'fr',
    title: 'Plan Comptable Général (PCG) France & Obligations Fiscales',
    summary: 'Plan de comptes PCG, TVA (CA3/CA12), IS, FEC et écritures d’inventaire.',
    chapters: [
      'Plan de comptes PCG (classes 1 à 7) et lettrage des comptes auxiliaires 401/411',
      'TVA collectée / déductible (20%, 10%, 5,5%), autoliquidation et déclarations CA3',
      'Norme FEC (Fichier des Écritures Comptables) et liasse fiscale 2033 / 2050',
    ],
    keyReferences: ['Règlement ANC n°2014-03 (PCG)', 'CGI France'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 930,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-ohada-legal-hr',
    roleFamily: 'legal_hr',
    countryCode: 'BJ',
    levelOrSector: 'Droit OHADA & Code du Travail',
    subject: 'Juridique & RH Afrique Francophone',
    language: 'fr',
    title: 'Actes Uniformes OHADA & Droit du Travail (Espace UEMOA/OHADA)',
    summary: 'Repères essentiels pour contrats commerciaux (AUDCG), sociétés (AUSCGIE), recouvrement et contrats de travail.',
    chapters: [
      'Contrats de travail CDI/CDD : période d’essai, durée légale, congés, préavis et procédure disciplinaire',
      'Droit des sociétés OHADA (SARL, SAS, SA) : gouvernance, assemblées et responsabilités',
      'Contrats commerciaux, baux à usage professionnel et recouvrement amiable / injonction de payer',
    ],
    keyReferences: ['Actes Uniformes OHADA (AUSCGIE, AUDCG, AUPSRVE)', 'Codes du Travail nationaux'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 640,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
  {
    id: 'pack-btp-norms-global',
    roleFamily: 'btp_engineering',
    countryCode: 'GLOBAL',
    levelOrSector: 'BTP, Métrés, DQE & QHSE',
    subject: 'Génie Civil & Conduite de Travaux',
    language: 'fr',
    title: 'Référentiel BTP : Métrés, DQE, Béton Armé & Sécurité QHSE',
    summary: 'Structure type de DQE/BPU, dosages béton/mortier, coefficients de perte matériaux et checklists QHSE chantier.',
    chapters: [
      'Structure DQE : Terrassements, Fondations, Gros Œuvre, Étanchéité, Second Œuvre, Fluides/Électricité',
      'Sous-détail de prix : Déboursés secs (matériaux + main-d’œuvre + matériel), frais de chantier et marge',
      'Contrôles qualité : Réception ferraillage, essais d’écrasement béton, étanchéité et sécurité EPI',
    ],
    keyReferences: ['DTU / Eurocodes / Bonnes pratiques Génie Civil'],
    sourceType: 'official_seed',
    status: 'active',
    usageCount: 510,
    createdAt: NOW_ISO,
    updatedAt: NOW_ISO,
  },
];

const gShared = globalThis as typeof globalThis & {
  __geniisSharedRagPacks?: SharedKnowledgePack[];
};

function getMemStore(): SharedKnowledgePack[] {
  if (!gShared.__geniisSharedRagPacks) {
    gShared.__geniisSharedRagPacks = SEEDED_SHARED_PACKS.map((p) => ({
      ...p,
      chapters: [...p.chapters],
      keyReferences: [...p.keyReferences],
    }));
  }
  return gShared.__geniisSharedRagPacks;
}

function mapDbRowToPack(row: any): SharedKnowledgePack {
  return {
    id: String(row.id),
    roleFamily: String(row.role_family || 'operations'),
    countryCode: String(row.country_code || 'GLOBAL'),
    levelOrSector: String(row.level_or_sector || ''),
    subject: row.subject ? String(row.subject) : null,
    language: String(row.language || 'fr'),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    chapters: Array.isArray(row.chapters) ? row.chapters.map(String) : [],
    keyReferences: Array.isArray(row.key_references) ? row.key_references.map(String) : [],
    sourceType: row.source_type || 'official_seed',
    status: row.status || 'active',
    usageCount: Number(row.usage_count || 0),
    contributedByOrgId: row.contributed_by_org_id ? String(row.contributed_by_org_id) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

async function persistPackToStore(pack: SharedKnowledgePack): Promise<SharedKnowledgePack> {
  const mem = getMemStore();
  const idx = mem.findIndex((p) => p.id === pack.id);
  if (idx >= 0) mem[idx] = pack;
  else mem.unshift(pack);

  const admin = getSupabaseAdmin();
  if (!admin) return pack;

  try {
    const { data, error } = await admin
      .from('shared_knowledge_packs')
      .upsert(
        {
          id: pack.id,
          role_family: pack.roleFamily,
          country_code: pack.countryCode,
          level_or_sector: pack.levelOrSector,
          subject: pack.subject || null,
          language: pack.language,
          title: pack.title,
          summary: pack.summary,
          chapters: pack.chapters,
          key_references: pack.keyReferences,
          source_type: pack.sourceType,
          status: pack.status,
          usage_count: pack.usageCount,
          contributed_by_org_id: pack.contributedByOrgId || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      )
      .select('*')
      .maybeSingle();
    if (error && isMissingTableError(error)) return pack;
    if (data) return mapDbRowToPack(data);
  } catch {
    // non-blocking fallback to memory
  }
  return pack;
}

export async function listSharedKnowledgePacks(filters?: {
  roleFamily?: string;
  countryCode?: string;
  levelOrSector?: string;
  includePending?: boolean;
  q?: string;
}): Promise<SharedKnowledgePack[]> {
  const mem = getMemStore();
  let merged = [...mem];

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      let query = admin.from('shared_knowledge_packs').select('*').order('usage_count', { ascending: false });
      if (!filters?.includePending) {
        query = query.eq('status', 'active');
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const dbPacks = data.map(mapDbRowToPack);
        const byId = new Map<string, SharedKnowledgePack>();
        for (const p of mem) byId.set(p.id, p);
        for (const p of dbPacks) byId.set(p.id, p);
        merged = Array.from(byId.values());
      }
    } catch {
      // use memory store
    }
  }

  return merged
    .filter((p) => {
      if (!filters?.includePending && p.status !== 'active') return false;
      if (filters?.roleFamily) {
        const famMatch =
          p.roleFamily === filters.roleFamily ||
          (filters.roleFamily === 'pedagogy_teacher' && p.roleFamily === 'pedagogy_tutor');
        if (!famMatch) return false;
      }
      if (filters?.countryCode) {
        const cc = filters.countryCode.toUpperCase();
        if (p.countryCode.toUpperCase() !== cc && p.countryCode.toUpperCase() !== 'GLOBAL') {
          return false;
        }
      }
      if (filters?.levelOrSector) {
        if (!doesPackMatchAcademicLevel(p.levelOrSector, p.title, filters.levelOrSector)) {
          return false;
        }
      }
      if (filters?.q) {
        const qNorm = normStr(filters.q);
        const hay = normStr(`${p.title} ${p.summary} ${p.levelOrSector} ${p.subject || ''} ${p.chapters.join(' ')}`);
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.status === 'pending_review' && b.status !== 'pending_review') return -1;
      if (b.status === 'pending_review' && a.status !== 'pending_review') return 1;
      return b.usageCount - a.usageCount;
    });
}

export async function getSharedPacksByIds(ids: string[]): Promise<SharedKnowledgePack[]> {
  if (!ids || ids.length === 0) return [];
  const all = await listSharedKnowledgePacks({ includePending: false });
  const set = new Set(ids);
  return all.filter((p) => set.has(p.id));
}

export async function findBestMatchingPacksForAgent(input: {
  agentRole?: string;
  countryCode?: string;
  levelOrSector?: string;
  explicitPackIds?: string[];
}): Promise<SharedKnowledgePack[]> {
  const allActive = await listSharedKnowledgePacks({ includePending: false });
  const selectedMap = new Map<string, SharedKnowledgePack>();

  if (Array.isArray(input.explicitPackIds)) {
    for (const id of input.explicitPackIds) {
      const match = allActive.find((p) => p.id === id);
      if (match) selectedMap.set(match.id, match);
    }
  }

  if (selectedMap.size === 0 && input.agentRole) {
    const family = getRoleFamily(input.agentRole, '');
    const cc = (input.countryCode || '').toUpperCase();
    const levelNorm = normStr(input.levelOrSector || '');

    const candidates = allActive.filter(
      (p) =>
        p.roleFamily === family ||
        (family === 'pedagogy_teacher' && p.roleFamily === 'pedagogy_tutor'),
    );
    const ranked = candidates
      .map((p) => {
        let score = 0;
        if (cc && p.countryCode.toUpperCase() === cc) score += 10;
        else if (p.countryCode.toUpperCase() === 'GLOBAL') score += 3;
        if (levelNorm) {
          if (doesPackMatchAcademicLevel(p.levelOrSector, p.title, input.levelOrSector || '')) {
            score += 15;
          }
        }
        return { pack: p, score };
      })
      .filter((x) => x.score >= 10 || (!levelNorm && x.score >= 3))
      .sort((a, b) => b.score - a.score);

    for (const item of ranked.slice(0, 2)) {
      selectedMap.set(item.pack.id, item.pack);
    }
  }

  return Array.from(selectedMap.values());
}

function buildDeterministicSharedPack(input: {
  roleFamily: RoleFamily;
  countryCode: string;
  countryName: string;
  levelOrSector: string;
  subject?: string;
  language: string;
}): Omit<SharedKnowledgePack, 'id' | 'usageCount' | 'createdAt' | 'updatedAt'> {
  const level = input.levelOrSector.trim() || 'Niveau Standard';
  const subj = input.subject?.trim();
  const cName = input.countryName || input.countryCode;

  if (input.roleFamily === 'pedagogy_tutor' || input.roleFamily === 'pedagogy_teacher') {
    return {
      roleFamily: input.roleFamily,
      countryCode: input.countryCode,
      levelOrSector: level,
      subject: subj || 'Programme Officiel Complet',
      language: input.language,
      title: `Programme Officiel ${cName} · ${level}${subj ? ` (${subj})` : ''}`,
      summary: `Pack programme mutualisé pour la classe de ${level} (${cName}) : progression annuelle, notions fondamentales, méthodologie d’évaluation et préparation aux devoirs.`,
      chapters: [
        `Module 1 (${level} · ${cName}) : Diagnostic des prérequis et remise à niveau ciblée`,
        `Module 2 (${level}) : Mathématiques & Raisonnement logique — calcul, géométrie et résolution de problèmes`,
        `Module 3 (${level}) : Français & Expression écrite — grammaire, compréhension et rédaction structurée`,
        `Module 4 (${level}) : Sciences expérimentales (Physique-Chimie / SVT) — méthodes, expériences et schémas`,
        `Module 5 (${level}) : Langues vivantes & Sciences humaines — repères, vocabulaire et argumentation`,
        `Module 6 (${level}) : Préparation interrogations, devoirs surveillés et examens officiels (${cName})`,
      ],
      keyReferences: [
        `Référentiel éducatif officiel — ${cName}`,
        `Approche pédagogique progressive & socratique (niveau ${level})`,
      ],
      sourceType: 'official_seed',
      status: 'active',
    };
  }

  return {
    roleFamily: input.roleFamily,
    countryCode: input.countryCode,
    levelOrSector: level,
    subject: subj || 'Référentiel Métier National',
    language: input.language,
    title: `Pack Savoirs Mutualisés · ${level} (${cName})`,
    summary: `Socle de connaissances métier, normes applicables et bonnes pratiques opérationnelles pour ${level} en ${cName}.`,
    chapters: [
      `Socle 1 : Cadre réglementaire, normes et obligations locales applicables (${cName})`,
      `Socle 2 : Méthodes d’exécution professionnelle et contrôles qualité (${level})`,
      `Socle 3 : Modèles de livrables structurés et indicateurs de performance (KPI)`,
      `Socle 4 : Points de vigilance, risques et validations humaines obligatoires`,
    ],
    keyReferences: [`Réglementation et usages en vigueur — ${cName}`],
    sourceType: 'official_seed',
    status: 'active',
  };
}

/**
 * Mutualized "Write Once, Share Forever" Shared RAG resolver:
 * 1) Cache Hit -> <10ms, 0 AI call, 0 user credits
 * 2) Cache Miss ("Premier Arrivant") -> Generates once using platform AI (or deterministic baseline if no AI key configured)
 *    with recordLedger=false (0 credits charged to user) and stores permanently for all future users.
 */
export async function resolveOrCreateSharedPack(input: {
  roleFamily?: RoleFamily | string;
  roleTitle?: string;
  department?: string;
  countryCode: string;
  levelOrSector: string;
  subject?: string;
  language?: string;
  organizationId?: string;
  allowAiGeneration?: boolean;
}): Promise<{
  pack: SharedKnowledgePack;
  cacheHit: boolean;
  generatedByAi: boolean;
  creditsChargedToUser: number;
}> {
  const family: RoleFamily =
    (input.roleFamily as RoleFamily) ||
    getRoleFamily(input.roleTitle || 'Agent', input.department || '');
  const countrySpec = findCountrySpec(input.countryCode);
  const cc = (countrySpec?.code || input.countryCode || 'FR').toUpperCase();
  const countryName = countrySpec?.name || cc;
  const level = (input.levelOrSector || 'Général').trim();
  const subject = (input.subject || '').trim();
  const lang = (input.language || 'fr').trim().toLowerCase();

  // 1) Look up exact or strong match in existing shared packs (0 AI, 0 credit)
  const existing = await listSharedKnowledgePacks({
    roleFamily: family,
    countryCode: cc,
    includePending: false,
  });

  const levelNorm = normStr(level);
  const subjNorm = normStr(subject);
  const matched = existing.find((p) => {
    if (p.countryCode.toUpperCase() !== cc) return false;
    if (!doesPackMatchAcademicLevel(p.levelOrSector, p.title, level)) return false;
    if (!subjNorm || p.sourceType === 'official_seed') return true;
    const pSubj = normStr(`${p.subject || ''} ${p.title} ${p.chapters.join(' ')}`);
    return (
      pSubj.includes(subjNorm) ||
      pSubj.includes('tronc commun') ||
      pSubj.includes('toutes matieres') ||
      subjNorm.split(/[,\s/]+/).some((w) => w.length >= 4 && pSubj.includes(w))
    );
  });

  if (matched) {
    matched.usageCount = (matched.usageCount || 0) + 1;
    void persistPackToStore(matched).catch(() => undefined);
    return {
      pack: matched,
      cacheHit: true,
      generatedByAi: false,
      creditsChargedToUser: 0,
    };
  }

  // 2) First-Comer Lazy Generation (0 credits charged to user, stored permanently for next 10,000 users)
  let generatedPayload: Omit<SharedKnowledgePack, 'id' | 'usageCount' | 'createdAt' | 'updatedAt'> | null =
    null;
  let usedAi = false;

  if (input.allowAiGeneration !== false) {
    try {
      const prompt = [
        `Tu construis un PACK DE PROGRAMME / RÉFÉRENTIEL OFFICIEL MUTUALISÉ réutilisable par des milliers d'utilisateurs.`,
        `Famille métier : ${family}`,
        `Pays : ${countryName} (${cc})`,
        `Classe / Niveau / Secteur : ${level}`,
        subject ? `Matière / Spécialité : ${subject}` : '',
        `Langue : ${lang}`,
        `Réponds STRICTEMENT en JSON valide au format :`,
        `{"title":"...","summary":"...","chapters":["Chapitre 1 : ...","Chapitre 2 : ..."],"keyReferences":["Référence officielle 1"]}`,
        `Donne entre 6 et 14 chapitres/compétences précis, fidèles au programme officiel ou aux normes réelles du pays ${countryName}.`,
      ]
        .filter(Boolean)
        .join('\n');

      const aiRes = await generateUnifiedAiTextOrJson({
        organizationId: input.organizationId,
        prompt,
        jsonMode: true,
        includeOrgMemory: false,
        bypassCache: true,
        recordLedger: false, // Mutualized platform pack — never billed to user credits
        operationLabel: `shared_rag_seed:${cc}:${level}`,
      });

      const parsed = parseJsonSafely<{
        title?: string;
        summary?: string;
        chapters?: string[];
        keyReferences?: string[];
      }>(aiRes.text, {});

      if (Array.isArray(parsed.chapters) && parsed.chapters.length >= 3) {
        usedAi = true;
        generatedPayload = {
          roleFamily: family,
          countryCode: cc,
          levelOrSector: level,
          subject: subject || null,
          language: lang,
          title: (parsed.title || `Programme ${countryName} · ${level}`).trim().slice(0, 140),
          summary: (parsed.summary || `Référentiel structuré pour ${level} (${countryName}).`).trim(),
          chapters: parsed.chapters.map((c) => String(c).trim()).filter(Boolean).slice(0, 18),
          keyReferences: Array.isArray(parsed.keyReferences)
            ? parsed.keyReferences.map((r) => String(r).trim()).filter(Boolean).slice(0, 6)
            : [`Référentiel officiel ${countryName}`],
          sourceType: 'ai_first_comer',
          status: 'active',
        };
      }
    } catch {
      // Graceful fallback if no AI key configured or transient AI failure
    }
  }

  const finalBase =
    generatedPayload ||
    buildDeterministicSharedPack({
      roleFamily: family,
      countryCode: cc,
      countryName,
      levelOrSector: level,
      subject,
      language: lang,
    });

  const slugHash = crypto
    .createHash('sha1')
    .update(`${family}:${cc}:${levelNorm}:${subjNorm}:${lang}`)
    .digest('hex')
    .slice(0, 10);

  const now = new Date().toISOString();
  const createdPack: SharedKnowledgePack = {
    id: `pack-${cc.toLowerCase()}-${family.slice(0, 8)}-${slugHash}`,
    ...finalBase,
    usageCount: 1,
    contributedByOrgId: null,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await persistPackToStore(createdPack);
  return {
    pack: saved,
    cacheHit: false,
    generatedByAi: usedAi,
    creditsChargedToUser: 0,
  };
}

function parseTocHeuristically(rawText: string, fallbackTitle: string): string[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && l.length <= 180);

  const headingPattern =
    /^(chapitre|le[cç]on|module|unit[eé]|partie|s[eé]quence|th[eè]me|titre|section|sa\s*\d+|u\d+|\d+[\.\)\-:]|[ivxlcdm]+[\.\)\-]|[-•*])\s+/i;

  const picked: string[] = [];
  for (const line of lines) {
    if (headingPattern.test(line) || (lines.length <= 24 && line.length >= 6)) {
      const cleaned = line.replace(/^[-•*]\s+/, '').trim();
      if (cleaned && !picked.includes(cleaned)) {
        picked.push(cleaned);
      }
    }
    if (picked.length >= 25) break;
  }

  if (picked.length > 0) return picked;
  if (lines.length > 0) return lines.slice(0, 16);
  return [`Sommaire complet : ${fallbackTitle}`];
}

export async function extractSyllabusTocAndSave(input: {
  organizationId: string;
  agentId?: string;
  title: string;
  subject?: string;
  roleFamily?: string;
  countryCode?: string;
  levelOrSector?: string;
  rawText?: string;
  fileBuffer?: Buffer;
  mimeType?: string;
  filename?: string;
  shareToPublicCatalog?: boolean;
}): Promise<{
  tocRecord: TocSyllabusRecord;
  extractedByAi: boolean;
  sharedContribution?: SharedKnowledgePack | null;
}> {
  const safeTitle = input.title.trim() || input.filename || 'Sommaire de cours / manuel';
  const safeSubject = (input.subject || '').trim();
  const isImage = Boolean(input.mimeType && input.mimeType.startsWith('image/'));

  let textSource = (input.rawText || '').trim();
  if (!textSource && input.fileBuffer && !isImage) {
    textSource = extractReadableTextFromBuffer(
      input.fileBuffer,
      input.mimeType || 'text/plain',
      input.filename || 'sommaire.txt',
    ).trim();
  }

  let chapters: string[] = [];
  let extractedByAi = false;

  if (textSource || (isImage && input.fileBuffer)) {
    try {
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (isImage && input.fileBuffer && input.mimeType) {
        parts.push({
          inlineData: {
            mimeType: input.mimeType,
            data: input.fileBuffer.toString('base64'),
          },
        });
      }
      parts.push({
        text: [
          `Extrais UNIQUEMENT la table des matières / liste structurée des chapitres et leçons de ce document (« ${safeTitle} »${safeSubject ? `, matière/domaine : ${safeSubject}` : ''}).`,
          textSource ? `Contenu fourni :\n${textSource.slice(0, 12000)}` : '',
          `Réponds STRICTEMENT en JSON valide : {"chapters":["Chapitre 1 : ...","Chapitre 2 : ..."]}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
      });

      const aiRes = await generateUnifiedAiTextOrJson({
        organizationId: input.organizationId,
        prompt: `Extraction sommaire : ${safeTitle}`,
        contentsParts: parts,
        jsonMode: true,
        bypassCache: true,
        recordLedger: false,
      });
      const parsed = parseJsonSafely<{ chapters?: string[] }>(aiRes.text, {});
      if (Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
        chapters = parsed.chapters.map((c) => String(c).trim()).filter(Boolean).slice(0, 30);
        extractedByAi = true;
      }
    } catch {
      // Fallback to deterministic parser when no AI key is available or image OCR unavailable offline
    }
  }

  if (chapters.length === 0) {
    if (textSource) {
      chapters = parseTocHeuristically(textSource, safeTitle);
    } else if (isImage) {
      chapters = [
        `Document photographié indexé (${input.filename || safeTitle}) — aucune IA OCR active actuellement : collez le texte du sommaire ci-dessous ou configurez une clé IA pour l’extraction automatique.`,
      ];
    } else {
      chapters = [`Référence sommaire : ${safeTitle}`];
    }
  }

  const now = new Date().toISOString();
  const tocRecord: TocSyllabusRecord = {
    id: `toc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: safeTitle,
    subject: safeSubject || undefined,
    chapters,
    createdAt: now,
  };

  // Persist privately into organization's Grand RAG (Tier 2/3)
  await createEnterpriseClause({
    organizationId: input.organizationId,
    title: `Sommaire / Programme : ${safeTitle}${safeSubject ? ` (${safeSubject})` : ''}`,
    category: 'process_metier',
    content: [
      `Document indexé : ${safeTitle}`,
      safeSubject ? `Matière / Domaine : ${safeSubject}` : '',
      `Chapitres & Thèmes à maîtriser :\n${chapters.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,
    ]
      .filter(Boolean)
      .join('\n'),
    priority: 1,
    appliesToAllAgents: !input.agentId,
    assignedAgentIds: input.agentId ? [input.agentId] : [],
    isStrictEnforcement: false,
  }).catch(() => undefined);

  let sharedContribution: SharedKnowledgePack | null = null;
  if (input.shareToPublicCatalog && chapters.length >= 2) {
    const cc = (input.countryCode || 'FR').toUpperCase();
    const fam = (input.roleFamily || 'pedagogy_tutor') as RoleFamily;
    const lvl = (input.levelOrSector || 'Général').trim();
    const contribPack: SharedKnowledgePack = {
      id: `pack-contrib-${cc.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}`,
      roleFamily: fam,
      countryCode: cc,
      levelOrSector: lvl,
      subject: safeSubject || null,
      language: 'fr',
      title: `${safeTitle} (${cc} · ${lvl})`,
      summary: `Contribution communautaire proposée depuis un sommaire indexé.`,
      chapters,
      keyReferences: [safeTitle],
      sourceType: 'community_pending',
      status: 'pending_review',
      usageCount: 0,
      contributedByOrgId: input.organizationId,
      createdAt: now,
      updatedAt: now,
    };
    sharedContribution = await persistPackToStore(contribPack);
  }

  return { tocRecord, extractedByAi, sharedContribution };
}

export async function reviewSharedKnowledgePack(
  packId: string,
  decision: 'approve' | 'reject',
): Promise<SharedKnowledgePack> {
  const all = await listSharedKnowledgePacks({ includePending: true });
  const target = all.find((p) => p.id === packId);
  if (!target) {
    throw new Error('Pack partagé introuvable.');
  }
  const updated: SharedKnowledgePack = {
    ...target,
    status: decision === 'approve' ? 'active' : 'rejected',
    sourceType:
      decision === 'approve' && target.sourceType === 'community_pending'
        ? 'community_approved'
        : target.sourceType,
    updatedAt: new Date().toISOString(),
  };
  return persistPackToStore(updated);
}
