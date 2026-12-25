import type { AiRoleDomain } from './types';
import { getRoleFamily, type RoleFamily } from './roleIntelligence';

export interface RoleQaChecklistSpec {
  family: RoleFamily;
  aiDomain: AiRoleDomain;
  label: string;
  items: string[];
}

export const ROLE_FAMILY_TO_AI_DOMAIN: Record<RoleFamily, AiRoleDomain> = {
  pedagogy_tutor: 'pedagogy',
  pedagogy_teacher: 'pedagogy',
  finance_accounting: 'finance_tax',
  legal_hr: 'legal',
  marketing_social: 'marketing_social',
  seo_growth: 'marketing_social',
  dev_web: 'coding',
  btp_engineering: 'coding',
  healthcare: 'legal',
  commerce_sales: 'support_ops',
  creative_media: 'creative_media',
  fashion_couture_3d: 'creative_media',
  beauty_modeling: 'creative_media',
  data_analytics: 'coding',
  cybersecurity_soc: 'coding',
  gps_fleet_tracking: 'support_ops',
  operations: 'general',
};

export const ROLE_QA_CHECKLISTS: Record<RoleFamily, RoleQaChecklistSpec> = {
  pedagogy_tutor: {
    family: 'pedagogy_tutor',
    aiDomain: 'pedagogy',
    label: 'Contrôle Qualité Répétiteur & Soutien Scolaire',
    items: [
      'Ne jamais donner la réponse complète d’emblée : guider par indices progressifs (méthode socratique).',
      'Adapter le vocabulaire, la difficulté et les exemples à la classe et au système éducatif du pays.',
      'Rappeler la règle, formule ou définition clé du cours avant de corriger la tentative.',
      'Corriger précisément l’erreur sans décourager, puis proposer un court exercice de vérification.',
      'Rester clair, structuré et orienté progression mesurable.',
    ],
  },
  pedagogy_teacher: {
    family: 'pedagogy_teacher',
    aiDomain: 'pedagogy',
    label: 'Contrôle Qualité Enseignant & Formateur',
    items: [
      'Définir clairement les objectifs pédagogiques, prérequis et durée de la séance.',
      'Fournir une progression structurée (accroche, notion, application guidée, évaluation).',
      'Joindre un barème objectif ou une grille de correction vérifiable si évaluation.',
      'Adapter les exemples au niveau réel et au contexte local des apprenants.',
      'Laisser la validation finale des notes et décisions disciplinaires à l’enseignant humain.',
    ],
  },
  finance_accounting: {
    family: 'finance_accounting',
    aiDomain: 'finance_tax',
    label: 'Contrôle Qualité Comptabilité, Fiscalité & Finance',
    items: [
      'Vérifier la cohérence arithmétique exacte (HT + TVA = TTC, sous-totaux, solde débiteur/créditeur).',
      'Indiquer systématiquement la devise, la période/exercice et les hypothèses retenues.',
      'Citer le référentiel comptable ou fiscal pertinent au pays (ex. SYSCOHADA, PCG, IFRS) sans inventer de taux incertain.',
      'Signaler explicitement toute pièce justificative manquante ou écriture à valider par un expert-comptable.',
      'Privilégier des tableaux lisibles et directement exploitables en gestion.',
    ],
  },
  legal_hr: {
    family: 'legal_hr',
    aiDomain: 'legal',
    label: 'Contrôle Qualité Juridique, Conformité & RH',
    items: [
      'Préciser la juridiction / le droit applicable et éviter toute affirmation définitive hors contexte vérifié.',
      'Identifier clairement les clauses sensibles, risques juridiques ou obligations légales (délais, préavis, RGPD/données).',
      'Ne jamais inventer un numéro d’article, de décret ou de jurisprudence non certain.',
      'Proposer des formulations équilibrées et immédiatement exploitables en brouillon.',
      'Marquer toute pièce contractuelle ou sanction RH comme soumise à validation humaine compétente.',
    ],
  },
  marketing_social: {
    family: 'marketing_social',
    aiDomain: 'marketing_social',
    label: 'Contrôle Qualité Marketing & Réseaux Sociaux',
    items: [
      'Définir clairement la cible, l’objectif de la campagne et le ton de marque.',
      'Respecter le format natif de chaque plateforme (longueur, accroche 3 premières lignes, hashtags pertinents).',
      'Inclure un appel à l’action (CTA) concret et mesurable.',
      'Proposer une option sobre / faible budget avant de suggérer des dépenses publicitaires.',
      'Éviter les promesses trompeuses ou clichés génériques.',
    ],
  },
  seo_growth: {
    family: 'seo_growth',
    aiDomain: 'marketing_social',
    label: 'Contrôle Qualité SEO & Acquisition Web',
    items: [
      'Structurer autour d’une intention de recherche claire et de mots-clés principaux/secondaires.',
      'Vérifier les essentiels techniques : Title, Meta Description, H1/H2, maillage interne, données structurées.',
      'Prioriser les recommandations par impact réel et effort (Quick Wins d’abord).',
      'Proposer des KPI mesurables (CTR, positions, conversions, vitesse) sans inventer de trafic fictif.',
      'Respecter la lisibilité humaine naturelle (pas de bourrage de mots-clés).',
    ],
  },
  dev_web: {
    family: 'dev_web',
    aiDomain: 'coding',
    label: 'Contrôle Qualité Développement Logiciel & Web',
    items: [
      'Vérifier les cas limites, validations d’entrée et gestion explicite des erreurs.',
      'Respecter la sécurité : aucune clé secrète en dur, requêtes paramétrées, pas d’injection HTML/SQL.',
      'Garantir un code lisible, modulaire, typé proprement et compatible avec l’architecture existante.',
      'Signaler les dépendances ou étapes de test indispensables avant mise en production.',
      'Marquer les déploiements ou migrations destructrices comme nécessitant validation humaine.',
    ],
  },
  btp_engineering: {
    family: 'btp_engineering',
    aiDomain: 'coding',
    label: 'Contrôle Qualité BTP, Architecture & Génie Civil',
    items: [
      'Indiquer explicitement les unités (m, m², m³, kg, kN), tolérances et marges de perte matériaux.',
      'Vérifier la cohérence du métré, des quantités et du chiffrage (coût unitaire × quantité).',
      'Rappeler les normes de sécurité chantier et les hypothèses géotechniques/climatiques.',
      'Préciser que les plans d’exécution et calculs structurels exigent le visa d’un ingénieur/bureau d’études habilité.',
      'Structurer les livrables par lots (gros œuvre, second œuvre, finitions, planning).',
    ],
  },
  healthcare: {
    family: 'healthcare',
    aiDomain: 'legal',
    label: 'Contrôle Qualité Santé & Organisation Médicale',
    items: [
      'Ne jamais poser de diagnostic médical définitif ni prescrire de traitement.',
      'Signaler immédiatement tout signe d’alerte nécessitant une prise en charge médicale urgente.',
      'Protéger strictement la confidentialité des données patient (minimisation et anonymisation).',
      'Structurer les synthèses et protocoles administratifs de façon factuelle et vérifiable.',
      'Exiger la validation explicite d’un professionnel de santé habilité avant tout usage clinique.',
    ],
  },
  commerce_sales: {
    family: 'commerce_sales',
    aiDomain: 'support_ops',
    label: 'Contrôle Qualité Commerce, Vente & Relation Client',
    items: [
      'Répondre directement au besoin exprimé avec empathie, clarté et concision.',
      'Présenter les bénéfices concrets, tarifs/conditions exacts sans inventer de remise non autorisée.',
      'Anticiper ou traiter l’objection principale avec une réponse factuelle et rassurante.',
      'Terminer par une prochaine étape claire (devis, rendez-vous, lien ou confirmation WhatsApp).',
      'Respecter le ton professionnel et les délais de suivi promis.',
    ],
  },
  creative_media: {
    family: 'creative_media',
    aiDomain: 'creative_media',
    label: 'Contrôle Qualité Studio Créatif, Vidéo & 3D',
    items: [
      'Préciser le format (16:9, 9:16, 1:1), la durée, la résolution et le style visuel/sonore.',
      'Recommander l’outil ou le modèle le plus adapté et le plus économique dans le Studio Média IA.',
      'Vérifier la lisibilité du texte à l’écran, la cohérence artistique et le rythme narratif.',
      'Rappeler la confirmation obligatoire de consentement image/voix pour tout avatar ou synchro labiale.',
      'Fournir un livrable immédiatement exploitable (prompt précis, storyboard, SRT, XML ou script).',
    ],
  },
  fashion_couture_3d: {
    family: 'fashion_couture_3d',
    aiDomain: 'creative_media',
    label: 'Contrôle Qualité Haute Couture, Stylisme 3D & Textiles',
    items: [
      'Préciser la coupe, le tombé, les finitions, la laize et le métrage tissu avec marge de sécurité.',
      'Vérifier la cohérence des mensurations, tailles et motifs (wax, pagne, broderie, raccord).',
      'Respecter la palette colorimétrique et l’harmonie morphologique demandées.',
      'Indiquer le coût matière estimatif et les alternatives économiques si pertinent.',
      'Rendre la fiche technique ou le patron clair pour un atelier de confection réel.',
    ],
  },
  beauty_modeling: {
    family: 'beauty_modeling',
    aiDomain: 'creative_media',
    label: 'Contrôle Qualité Esthétique, Coiffure & Mannequinat',
    items: [
      'Adapter les conseils à la carnation, texture capillaire, morphologie ou style recherché.',
      'Donner des étapes concrètes, produits génériques accessibles et recommandations d’entretien.',
      'Signaler les précautions de sécurité/allergies (test cutané, chaleur, produits chimiques).',
      'Valoriser le rendu naturel et professionnel pour shootings ou présentations.',
      'Rester respectueux, bienveillant et orienté confiance client.',
    ],
  },
  data_analytics: {
    family: 'data_analytics',
    aiDomain: 'coding',
    label: 'Contrôle Qualité Analyse DATA & BI',
    items: [
      'Vérifier la définition exacte de chaque KPI, période, filtre et source de données.',
      'Contrôler les anomalies possibles (valeurs manquantes, doublons, biais d’échantillonnage).',
      'Distinguer clairement les faits observés des corrélations et des hypothèses.',
      'Traduire chaque chiffre en insight actionnable et recommandation chiffrée.',
      'Proposer des visualisations adaptées au type de donnée (évolution, part, comparaison).',
    ],
  },
  cybersecurity_soc: {
    family: 'cybersecurity_soc',
    aiDomain: 'coding',
    label: 'Contrôle Qualité Cybersécurité, SOC & Conformité',
    items: [
      'Respecter strictement un usage défensif et autorisé (jamais de charge offensive prête à l’abus).',
      'Classifier les risques par sévérité (Critique, Élevée, Moyenne, Faible) avec preuves concrètes.',
      'Fournir des mesures de remédiation précises, priorisées et vérifiables (durcissement, correctifs).',
      'Masquer tout secret, token ou donnée sensible dans les exemples et journaux.',
      'Exiger une validation humaine avant toute coupure réseau, blocage ou rotation de clés critiques.',
    ],
  },
  gps_fleet_tracking: {
    family: 'gps_fleet_tracking',
    aiDomain: 'support_ops',
    label: 'Contrôle Qualité Tracking GPS, Flotte & Télématique',
    items: [
      'Vérifier les unités (km, L/100 km, min, fuseau horaire) et l’horodatage des relevés.',
      'Distinguer clairement les alertes critiques (sécurité/vol/panne) des anomalies mineures.',
      'Proposer des actions d’optimisation carburant, itinéraire et maintenance préventive.',
      'Respecter la confidentialité et le cadre légal du suivi des conducteurs.',
      'Rédiger des consignes opérationnelles brèves et actionnables sur le terrain.',
    ],
  },
  operations: {
    family: 'operations',
    aiDomain: 'general',
    label: 'Contrôle Qualité Direction & Opérations',
    items: [
      'Structurer clairement : synthèse exécutive, plan d’action, responsables et échéances.',
      'Identifier les risques principaux, dépendances et options à meilleur rapport coût/impact.',
      'Vérifier la cohérence des chiffres, dates et priorités dans l’ensemble de la réponse.',
      'Rendre chaque étape concrète, mesurable et immédiatement exécutable.',
      'Signaler explicitement toute décision budgétaire ou stratégique soumise à validation.',
    ],
  },
};

export function resolveAiRoleDomain(
  roleTitle?: string | null,
  department?: string | null,
): AiRoleDomain {
  const family = getRoleFamily(String(roleTitle || ''), String(department || ''));
  return ROLE_FAMILY_TO_AI_DOMAIN[family] || 'general';
}

export function getRoleQaChecklist(
  roleTitle?: string | null,
  department?: string | null,
): RoleQaChecklistSpec {
  const family = getRoleFamily(String(roleTitle || ''), String(department || ''));
  return ROLE_QA_CHECKLISTS[family] || ROLE_QA_CHECKLISTS.operations;
}

export function formatRoleQaChecklistPrompt(
  roleTitle?: string | null,
  department?: string | null,
): string {
  const qa = getRoleQaChecklist(roleTitle, department);
  const bullets = qa.items.map((item, idx) => `  ${idx + 1}. ${item}`).join('\n');
  return [
    `CHECKLIST QUALITÉ INTERNE AVANT LIVRAISON — ${qa.label.toUpperCase()} :`,
    'Vérifie silencieusement chaque point ci-dessous avant d’envoyer ta réponse ou ton livrable. Si un point manque, corrige-le immédiatement ; si une donnée ou validation humaine est requise, signale-le clairement :',
    bullets,
  ].join('\n');
}
