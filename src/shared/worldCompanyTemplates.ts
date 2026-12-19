import type {
  AutoMissionSeed,
  CompanyCategoryTemplate,
  CompanyPositionTemplate,
  KpiTarget,
  WorkSchedulePreset,
} from './types';
import { WORLD_AVATARS_CATALOG, type WorldAvatarItem } from './worldAvatarsCatalog';
import { WORLD_JOB_POSITIONS } from './worldWorkforceCatalog';

export const DEFAULT_WORK_SCHEDULE: WorkSchedulePreset = {
  timezone: 'Europe/Paris',
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:30',
  endTime: '17:30',
  breakStart: '12:30',
  breakEnd: '13:30',
  availabilityMode: 'business_hours',
};

const CONTINUOUS_SCHEDULE: WorkSchedulePreset = {
  timezone: 'Europe/Paris',
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  startTime: '07:00',
  endTime: '20:00',
  breakStart: '13:00',
  breakEnd: '14:00',
  availabilityMode: 'continuous',
};

export function matchWorldAvatarForRole(
  title: string,
  department: string,
  seedIndex = 0,
): WorldAvatarItem {
  const haystack = `${title} ${department}`.toLowerCase();
  const matched = WORLD_AVATARS_CATALOG.filter((av) => {
    const roleLower = av.role.toLowerCase();
    return (
      (haystack.includes('btp') && (roleLower.includes('btp') || roleLower.includes('architect'))) ||
      (haystack.includes('marketing') && roleLower.includes('marketing')) ||
      (haystack.includes('seo') && roleLower.includes('seo')) ||
      ((haystack.includes('tournage') || haystack.includes('vidéo') || haystack.includes('audiovisuel')) &&
        (roleLower.includes('tournage') || roleLower.includes('production') || roleLower.includes('visual'))) ||
      ((haystack.includes('répétiteur') || haystack.includes('enseignant') || haystack.includes('pédagog')) &&
        (roleLower.includes('répétiteur') || roleLower.includes('enseignant') || roleLower.includes('tutor'))) ||
      ((haystack.includes('comptable') || haystack.includes('financ')) &&
        (roleLower.includes('comptable') || roleLower.includes('financ') || roleLower.includes('fintech'))) ||
      ((haystack.includes('juridique') || haystack.includes('droit')) &&
        (roleLower.includes('juriste') || roleLower.includes('droit') || roleLower.includes('counsel'))) ||
      ((haystack.includes('développeur') || haystack.includes('cloud') || haystack.includes('ingénieur')) &&
        (roleLower.includes('développeur') || roleLower.includes('ingénieur') || roleLower.includes('architecte'))) ||
      ((haystack.includes('santé') || haystack.includes('médec') || haystack.includes('pharma')) &&
        (roleLower.includes('health') || roleLower.includes('bio') || roleLower.includes('médec'))) ||
      ((haystack.includes('coutur') || haystack.includes('stylist') || haystack.includes('mode') || haystack.includes('pagne') || haystack.includes('tissu') || haystack.includes('bijou')) &&
        (roleLower.includes('fashion') || roleLower.includes('design') || roleLower.includes('creative') || roleLower.includes('artisan') || roleLower.includes('mode'))) ||
      ((haystack.includes('coiff') || haystack.includes('esthét') || haystack.includes('maquill') || haystack.includes('ongl') || haystack.includes('mannequin') || haystack.includes('casting')) &&
        (roleLower.includes('visual') || roleLower.includes('creative') || roleLower.includes('brand') || roleLower.includes('design')))
    );
  });

  if (matched.length > 0) {
    return matched[Math.abs(seedIndex) % matched.length];
  }
  const stride = (Math.abs(seedIndex) * 17 + title.length * 7) % WORLD_AVATARS_CATALOG.length;
  return WORLD_AVATARS_CATALOG[stride];
}

export function buildDefaultEnrichmentForJob(input: {
  title: string;
  department: string;
  responsibilities?: string[];
  requiredSoftware?: string[];
  requiresHumanEscalation?: boolean;
  seedIndex?: number;
}): {
  responsibilities: string[];
  performanceObjectives: string[];
  kpiTargets: KpiTarget[];
  defaultSchedule: WorkSchedulePreset;
  suggestedAvatar: WorldAvatarItem;
  initialMissions: AutoMissionSeed[];
} {
  const catalogHit = WORLD_JOB_POSITIONS.find(
    (p) => p.title.toLowerCase() === input.title.trim().toLowerCase(),
  );

  const cleanResponsibilities =
    input.responsibilities && input.responsibilities.length > 0
      ? input.responsibilities
      : catalogHit?.responsibilities || [
          `Piloter les livrables quotidiens du poste ${input.title}`,
          `Coordonner les échanges avec le département ${input.department}`,
          `Documenter chaque intervention et remonter les points d’arbitrage`,
        ];

  const performanceObjectives = [
    `Garantir 100 % de conformité documentaire et qualité sur ${input.title}`,
    `Réduire les délais de traitement opérationnel dans ${input.department} de 30 %`,
    input.requiresHumanEscalation || catalogHit?.requiresHumanEscalation
      ? `Soumettre systématiquement les actions sensibles à validation humaine`
      : `Maintenir un taux de résolution autonome supérieur à 92 %`,
  ];

  const kpiTargets: KpiTarget[] = [
    { label: 'Respect des délais SLA', target: '≥ 96 %' },
    { label: 'Qualité livrables validés', target: '≥ 98 %' },
    { label: 'Charge hebdomadaire', target: '35h – 40h' },
  ];

  const suggestedAvatar = matchWorldAvatarForRole(
    input.title,
    input.department,
    input.seedIndex ?? 0,
  );

  const riskClass =
    input.requiresHumanEscalation || catalogHit?.requiresHumanEscalation ? 'C' : 'B';

  const initialMissions: AutoMissionSeed[] = [
    {
      title: `Initialisation & feuille de route — ${input.title}`,
      objective: `Établir le plan d’exécution hebdomadaire pour ${input.title} (${input.department}) : ${cleanResponsibilities[0]}`,
      triggerType: 'one_off',
      riskClass: 'A',
    },
    {
      title: `Production livrable clé — ${input.title}`,
      objective: `Exécuter le premier livrable prioritaire : ${cleanResponsibilities[1] || cleanResponsibilities[0]}`,
      triggerType: 'recurring',
      riskClass,
    },
    {
      title: `Contrôle KPI & rapport d’avancement`,
      objective: `Consolider les indicateurs (${kpiTargets.map((k) => `${k.label} ${k.target}`).join(', ')}) et signaler les arbitrages nécessaires.`,
      triggerType: 'conditional',
      riskClass: 'B',
    },
  ];

  return {
    responsibilities: cleanResponsibilities,
    performanceObjectives,
    kpiTargets,
    defaultSchedule: { ...DEFAULT_WORK_SCHEDULE },
    suggestedAvatar,
    initialMissions,
  };
}

function pos(
  partial: Omit<CompanyPositionTemplate, 'defaultSchedule'> & {
    defaultSchedule?: WorkSchedulePreset;
  },
): CompanyPositionTemplate {
  const enrichedMissions: AutoMissionSeed[] =
    partial.initialMissions.length >= 2
      ? partial.initialMissions
      : [
          ...partial.initialMissions,
          {
            title: `Pilote qualité & suivi KPI — ${partial.title}`,
            objective: `Consolider les indicateurs (${partial.kpiTargets.map((k) => `${k.label} ${k.target}`).join(', ')}) et exécuter le contrôle périodique : ${partial.responsibilities[1] || partial.responsibilities[0]}.`,
            triggerType: 'conditional',
            riskClass: partial.requiresHumanEscalation ? 'C' : 'B',
          },
        ];

  return {
    ...partial,
    initialMissions: enrichedMissions,
    defaultSchedule: partial.defaultSchedule || { ...DEFAULT_WORK_SCHEDULE },
  };
}

export const WORLD_COMPANY_CATEGORIES: CompanyCategoryTemplate[] = [
  {
    id: 'btp-architecture',
    name: 'Entreprise BTP, Travaux Publics & Architecture',
    sectorBadge: 'Construction & Génie Civil',
    iconName: 'HardHat',
    description:
      'Direction de travaux, études de prix, conception BIM, suivi de chantier, sécurité QHSE et facturation marchés.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#D97706',
    positions: [
      pos({
        id: 'btp-dir-travaux',
        title: 'Directeur des Travaux & Grands Chantiers',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['MS Project', 'AutoCAD', 'ERP BTP'],
        responsibilities: [
          'Superviser l’ensemble des chantiers actifs, budgets globaux et plannings corps d’état',
          'Valider les situations mensuelles de travaux et avenants maîtres d’ouvrage',
          'Arbitrer l’allocation des conducteurs de travaux et sous-traitants',
        ],
        performanceObjectives: [
          'Respecter le budget initial des chantiers à ± 2 %',
          'Zéro accident grave et zéro retard critique non anticipé',
        ],
        kpiTargets: [
          { label: 'Tenue budget chantier', target: '± 2 %' },
          { label: 'Respect jalons livraison', target: '≥ 95 %' },
        ],
        suggestedAvatarId: 'avatar-cm-01',
        initialMissions: [
          {
            title: 'Tableau de bord directeur des chantiers actifs',
            objective: 'Structurer le suivi consolidé coûts, délais et sous-traitance de tous les lots BTP.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
          {
            title: 'Validation mensuelle des situations de travaux',
            objective: 'Préparer les états d’avancement et marges par lot avant signature humaine.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'btp-conducteur',
        title: 'Conducteur de Travaux Principal',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['MS Project', 'Fieldwire', 'Excel'],
        responsibilities: [
          'Planifier l’intervention quotidienne des équipes gros œuvre et second œuvre',
          'Rédiger les comptes-rendus hebdomadaires de chantier et lever les réserves',
          'Contrôler la livraison des matériaux et les bons de commande sur site',
        ],
        performanceObjectives: [
          'Compte-rendu de chantier diffusé sous 24h après chaque réunion',
          'Taux de réserves levées avant réception supérieur à 98 %',
        ],
        kpiTargets: [
          { label: 'Délai compte-rendu', target: '< 24h' },
          { label: 'Réserves levées', target: '≥ 98 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-bj-03',
        initialMissions: [
          {
            title: 'Planning hebdomadaire corps d’état',
            objective: 'Générer l’enchaînement hebdomadaire des équipes et vérifier les approvisionnements critiques.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
          {
            title: 'Suivi et levée des réserves chantier',
            objective: 'Recenser les points de non-conformité et assigner les corrections sous 48h.',
            triggerType: 'conditional',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'btp-economiste',
        title: 'Économiste de la Construction & Métreur Devis',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['AutoCAD', 'Batigest', 'Excel'],
        responsibilities: [
          'Chiffrer les DPGF, métrés quantitatifs et réponses aux appels d’offres',
          'Comparer les devis fournisseurs et optimiser la marge par poste matériel',
          'Mettre à jour la bibliothèque de prix unitaires main-d’œuvre et fournitures',
        ],
        performanceObjectives: [
          'Produire des DPGF vérifiés avec marge cible respectée',
          'Livrer chaque chiffrage d’appel d’offres 48h avant la date limite',
        ],
        kpiTargets: [
          { label: 'Précision chiffrage', target: '± 1,5 %' },
          { label: 'Taux d’offres rendues à l’heure', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-fr-02',
        initialMissions: [
          {
            title: 'Grille de métrés & DPGF appel d’offres',
            objective: 'Structurer le bordereau des prix unitaires et vérifier les quantités par lot.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
          {
            title: 'Comparatif achats matériaux & sous-traitants',
            objective: 'Analyser 3 devis comparatifs par poste et préparer le tableau d’arbitrage.',
            triggerType: 'conditional',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'btp-architecte-bim',
        title: 'Architecte Projeteur & Coordinateur BIM',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Revit BIM', 'AutoCAD', 'SketchUp'],
        responsibilities: [
          'Produire les plans d’exécution 2D/3D et maquettes BIM multi-lots',
          'Détecter les clashs techniques structure / réseaux avant exécution terrain',
          'Préparer les dossiers graphiques de permis de construire et DOE',
        ],
        performanceObjectives: [
          'Zéro clash géométrique non résolu avant démarrage des fondations',
          'Livraison des plans indice A/B conforme au cahier des charges',
        ],
        kpiTargets: [
          { label: 'Détection clashs BIM', target: '100 % avant exécution' },
          { label: 'Délai mise à jour plans', target: '< 48h' },
        ],
        suggestedAvatarId: 'avatar-ma-04',
        initialMissions: [
          {
            title: 'Revue technique maquette BIM & détection de clashs',
            objective: 'Auditer la cohérence plans structure, plomberie et électricité avant phase chantier.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
          {
            title: 'Checklist dossier permis & plans d’exécution',
            objective: 'Assembler les pièces graphiques obligatoires et vérifier la nomenclature.',
            triggerType: 'conditional',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'btp-qhse',
        title: 'Responsable Sécurité Chantier & Qualité QHSE',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Checklists QHSE', 'Notion Workspace'],
        responsibilities: [
          'Rédiger les PPSPS, plans de prévention et accueils sécurité des nouveaux arrivants',
          'Réaliser les audits hebdomadaires port des EPI et conformité échafaudages',
          'Documenter les incidents et actions correctives immédiates',
        ],
        performanceObjectives: [
          'Taux de conformité EPI et balisage sur site égal à 100 %',
          'Clôture des écarts de sécurité critiques sous 12 heures',
        ],
        kpiTargets: [
          { label: 'Taux conformité sécurité', target: '100 %' },
          { label: 'Fréquence audits QHSE', target: '2 / semaine' },
        ],
        suggestedAvatarId: 'avatar-sn-05',
        initialMissions: [
          {
            title: 'Plan de Prévention & PPSPS du chantier',
            objective: 'Générer la matrice complète des risques chantier et consignes EPI obligatoires.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
          {
            title: 'Audit hebdomadaire sécurité & conformité',
            objective: 'Préparer la grille de contrôle terrain et le rapport d’actions préventives.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'btp-comptable',
        title: 'Comptable Chantiers & Suivi Sous-Traitants',
        department: 'Finance, Comptabilité & Contrôle de Gestion',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Odoo Comptabilité', 'Batigest', 'Excel'],
        responsibilities: [
          'Suivre les retenues de garantie, cautions bancaires et paiements sous-traitants',
          'Rapprocher les bons de livraison fournisseurs et factures chantier',
          'Préparer la trésorerie prévisionnelle par projet',
        ],
        performanceObjectives: [
          'Zéro facture payée sans bon de réception validé',
          'Clôture analytique mensuelle par chantier le 5 du mois',
        ],
        kpiTargets: [
          { label: 'Rapprochement BL/Facture', target: '100 %' },
          { label: 'Délai clôture mensuelle', target: 'J+5' },
        ],
        suggestedAvatarId: 'avatar-ci-02',
        initialMissions: [
          {
            title: 'Suivi analytique des factures & retenues de garantie',
            objective: 'Contrôler les échéances sous-traitants et préparer l’état de règlement à valider.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
    ],
  },
  {
    id: 'agence-comm',
    name: 'Agence de Communication, Marketing & SEO',
    sectorBadge: 'Communication & Croissance',
    iconName: 'Megaphone',
    description:
      'Direction conseil, stratégie SEO/acquisition, community management multicanal, direction artistique et développement web.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0284C7',
    positions: [
      pos({
        id: 'comm-dir-mkt',
        title: 'Directeur Marketing & Stratégie Conseil',
        department: 'Marketing Digital, Croissance & Brand',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Notion Workspace', 'Google Analytics 4', 'Figma'],
        responsibilities: [
          'Définir la stratégie éditoriale, les campagnes d’acquisition et le positionnement marque',
          'Valider la cohérence de tous les livrables avant présentation client',
          'Piloter les KPI de trafic, notoriété et conversion commerciale',
        ],
        performanceObjectives: [
          'Croissance trimestrielle du pipeline leads clients ≥ 25 %',
          'Validation qualité 100 % des livrables sortants',
        ],
        kpiTargets: [
          { label: 'ROI campagnes', target: '≥ 3,5x' },
          { label: 'Délai validation client', target: '< 48h' },
        ],
        suggestedAvatarId: 'avatar-fr-01',
        initialMissions: [
          {
            title: 'Plan stratégique trimestriel multi-canaux',
            objective: 'Orchestrer le calendrier de campagne, messages clés et répartition entre équipes.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
          {
            title: 'Revue consolidée des livrables avant publication',
            objective: 'Auditer les visuels, posts et pages web puis soumettre le rapport exécutif au propriétaire.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'comm-seo',
        title: 'Consultant SEO & Acquisition Organique',
        department: 'SEO, Référencement & Visibilité Web',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Google Search Console', 'Screaming Frog', 'Ahrefs'],
        responsibilities: [
          'Auditer la structure technique, balises meta, Schema.org et vitesse Core Web Vitals',
          'Cartographier les mots-clés transactionnels et briefs éditoriaux optimisés',
          'Suivre le positionnement SERP par pays et corriger les cannibalisation SEO',
        ],
        performanceObjectives: [
          'Améliorer le score technique SEO au-dessus de 92/100',
          'Livrer 4 briefs éditoriaux à fort potentiel chaque semaine',
        ],
        kpiTargets: [
          { label: 'Score technique SEO', target: '≥ 92 / 100' },
          { label: 'Croissance clics organiques', target: '+18 % / mois' },
        ],
        suggestedAvatarId: 'avatar-sn-01',
        initialMissions: [
          {
            title: 'Audit SEO complet & matrice mots-clés prioritaires',
            objective: 'Analyser les pages cibles, opportunités longue traîne et recommandations JSON-LD.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
          {
            title: 'Production des briefs articles SEO hebdomadaires',
            objective: 'Générer la structure H1/H2/FAQ et le maillage interne des contenus à publier.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'comm-cm',
        title: 'Community Manager & Social Media Lead',
        department: 'Marketing Digital, Croissance & Brand',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Canva', 'Meta Business Suite', 'LinkedIn'],
        responsibilities: [
          'Rédiger le calendrier éditorial hebdomadaire LinkedIn, Instagram, Facebook, X et TikTok',
          'Préparer les réponses aux commentaires et modérer les messages entrants',
          'Mesurer le taux d’engagement et la portée organique par format',
        ],
        performanceObjectives: [
          'Maintenir un rythme régulier de 5 publications qualifiées/semaine',
          'Obtenir validation humaine avant toute publication publique sensible',
        ],
        kpiTargets: [
          { label: 'Taux d’engagement moyen', target: '≥ 4,5 %' },
          { label: 'Temps réponse communauté', target: '< 2h' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-ci-03',
        initialMissions: [
          {
            title: 'Calendrier éditorial multicanal de la semaine',
            objective: 'Rédiger 5 posts complets avec accroches, hashtags ciblés et créneaux de diffusion.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'comm-graphiste',
        title: 'Directeur Artistique & Graphiste Brand',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Figma', 'Illustrator', 'Photoshop'],
        responsibilities: [
          'Décliner les chartes graphiques, bannières publicitaires, carrousels et identités visuelles',
          'Concevoir les gabarits SVG/PDF haute netteté pour print et digital',
          'Assurer l’unité typographique et chromatique de chaque campagne',
        ],
        performanceObjectives: [
          'Livrer les maquettes haute définition sous 48h après brief',
          'Zero écart par rapport au guide de marque validé',
        ],
        kpiTargets: [
          { label: 'Délai maquette v1', target: '< 48h' },
          { label: 'Acceptation 1er passage', target: '≥ 88 %' },
        ],
        suggestedAvatarId: 'avatar-br-02',
        initialMissions: [
          {
            title: 'Kit visuel de campagne & gabarits carrousel',
            objective: 'Préparer les spécifications graphiques 1:1, 16:9 et 9:16 prêtes pour déclinaison.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'comm-dev-web',
        title: 'Développeur Web & Intégrateur CMS',
        department: 'Ingénierie Logicielle, Web & Cloud',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['VS Code', 'WordPress', 'GitHub'],
        responsibilities: [
          'Développer et maintenir les pages d’atterrissage performantes et formulaires de conversion',
          'Optimiser la vitesse de chargement, l’accessibilité et les intégrations CRM',
          'Soumettre les patchs et mises en production au contrôle humain préalable',
        ],
        performanceObjectives: [
          'Score Lighthouse Performance ≥ 95 sur chaque landing page',
          'Zero mise en ligne directe sans revue diff et sauvegarde',
        ],
        kpiTargets: [
          { label: 'Score Performance Web', target: '≥ 95' },
          { label: 'Taux d’incidents prod', target: '0' },
        ],
        suggestedAvatarId: 'avatar-ng-04',
        initialMissions: [
          {
            title: 'Optimisation technique & audit page d’atterrissage',
            objective: 'Vérifier balises OG, formulaires de capture et performances de rendu avant mise en ligne.',
            triggerType: 'one_off',
            riskClass: 'D',
          },
        ],
      }),
    ],
  },
  {
    id: 'studio-tournage',
    name: 'Studio Audiovisuel, Tournage & Production',
    sectorBadge: 'Cinéma, Vidéo & Équipe de Production',
    iconName: 'Clapperboard',
    description:
      'Équipe de tournage et de production complète : réalisation, cadrage, son, montage, étalonnage et sound design.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#7C3AED',
    positions: [
      pos({
        id: 'prod-realisateur',
        title: 'Réalisateur & Directeur de Production Audiovisuelle',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['ShotGrid', 'Notion Workspace', 'Celtx'],
        responsibilities: [
          'Piloter l’équipe de tournage et de production de la pré-production au master final',
          'Valider les storyboards, feuilles de service, budgets et droits d’image',
          'Coordonner les chefs de poste caméra, lumière, son et post-production',
        ],
        performanceObjectives: [
          'Respecter le plan de tournage sans dépassement horaire supérieur à 5 %',
          'Livrer le master final conforme aux spécifications diffuseur',
        ],
        kpiTargets: [
          { label: 'Respect plan de tournage', target: '≥ 95 %' },
          { label: 'Conformité master', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-bj-02',
        initialMissions: [
          {
            title: 'Note d’intention, découpage technique & feuille de service',
            objective: 'Structurer les plans scène par scène et le calendrier de l’équipe de tournage et de production.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
          {
            title: 'Contrôle droits à l’image & autorisations tournage',
            objective: 'Vérifier la complétude des autorisations talents et lieux avant tournage.',
            triggerType: 'conditional',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'prod-chef-op',
        title: 'Chef Opérateur Caméra & Éclairage (Équipe de tournage)',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['DaVinci Resolve', 'ShotDesigner'],
        responsibilities: [
          'Concevoir le plan lumière, le choix des focales et les mouvements caméra de l’équipe de tournage et de production',
          'Gérer le parc optique, profils Log/RAW et sécurisation des cartes rushs',
          'Assister le réalisateur dans le cadrage esthétique et la continuité visuelle',
        ],
        performanceObjectives: [
          'Zero perte de rushs grâce au double backup immédiat sur plateau',
          'Homogénéité colorimétrique entre toutes les caméras du plateau',
        ],
        kpiTargets: [
          { label: 'Sécurisation rushs', target: '100 % double backup' },
          { label: 'Mise en place plateau', target: '< 45 min' },
        ],
        suggestedAvatarId: 'avatar-jp-03',
        initialMissions: [
          {
            title: 'Liste technique caméra, optique & plan lumière',
            objective: 'Établir la fiche matériel exacte et le diagramme d’éclairage par séquence.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'prod-monteur',
        title: 'Monteur Vidéo & Étalonneur Post-Production',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Premiere Pro', 'DaVinci Resolve', 'After Effects'],
        responsibilities: [
          'Monter les séquences narratives, sous-titres dynamiques et déclinaisons 16:9 / 9:16',
          'Réaliser l’étalonnage colorimétrique et l’habillage motion design',
          'Exporter les versions preview client et masters haute résolution',
        ],
        performanceObjectives: [
          'Livrer l’ours / montage V1 sous 72h après fin de tournage',
          'Zéro défaut de synchronisation audio ou faute dans le sous-titrage',
        ],
        kpiTargets: [
          { label: 'Délai V1 post-tournage', target: '< 72h' },
          { label: 'Qualité QC export', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-nz-01',
        initialMissions: [
          {
            title: 'Dérushage structuré & conduite de montage V1',
            objective: 'Classer les prises par scène et assembler le montage narratif multi-formats.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'prod-ing-son',
        title: 'Ingénieur Son Plateau & Sound Designer',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Pro Tools', 'Audition', 'iZotope RX'],
        responsibilities: [
          'Capturer les dialogues propres sur plateau et gérer les liaisons HF de l’équipe de tournage et de production',
          'Nettoyer les bruits parasites, mixer les voix off et équilibrer les niveaux LUFS',
          'Créer l’identité sonore, ambiances et musiques synchronisées',
        ],
        performanceObjectives: [
          'Respect strict de la norme broadcast -14 LUFS web / -23 LUFS TV',
          'Intelligibilité vocale parfaite sur tous supports mobiles et cinéma',
        ],
        kpiTargets: [
          { label: 'Conformité loudness', target: '± 0,5 LUFS' },
          { label: 'Clarté dialogue', target: '100 % validé' },
        ],
        suggestedAvatarId: 'avatar-gh-02',
        initialMissions: [
          {
            title: 'Plan de prise de son & mixage audio normalisé',
            objective: 'Préparer la fiche fréquences HF plateau et le preset de mastering multicanal.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'prod-regisseur',
        title: 'Régisseur Général & Logistique Plateau',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Excel', 'Google Maps', 'Notion Workspace'],
        responsibilities: [
          'Organiser les repérages, autorisations municipales, transport et catering de l’équipe de tournage',
          'Gérer les défraiements, contrats intermittents et assurances matériel',
          'Assurer le respect strict des horaires plateau et de la sécurité',
        ],
        performanceObjectives: [
          '100 % des autorisations obtenues avant J-5',
          'Budget régie tenu dans l’enveloppe approuvée',
        ],
        kpiTargets: [
          { label: 'Autorisations à temps', target: '100 %' },
          { label: 'Écart budget régie', target: '≤ 1 %' },
        ],
        suggestedAvatarId: 'avatar-us-05',
        initialMissions: [
          {
            title: 'Feuille logistique repérage, transport & catering',
            objective: 'Centraliser accès lieux, contacts urgence, horaires appel équipe et besoins énergie.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'ecole-pedagogie',
    name: 'Établissement Scolaire, Répétiteur & Pédagogie',
    sectorBadge: 'Éducation, Tutorat & Formation',
    iconName: 'GraduationCap',
    description:
      'Répétiteur avec explication pédagogique des cours, assistant enseignant, conception de programmes, suivi parent-élève et examens.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0F766E',
    positions: [
      pos({
        id: 'edu-repetiteur',
        title: 'Répétiteur avec explication pédagogique des cours',
        department: 'Éducation, Répétiteur & Pédagogie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Module Répétiteur IA', 'Tableau Blanc Numérique'],
        responsibilities: [
          'Fournir une explication pédagogique des cours claire, progressive et adaptée au niveau de chaque élève',
          'Guider par méthode socratique (indices gradués) sans jamais donner la réponse brute sur devoir',
          'Générer des quiz adaptatifs et fiches de révision ciblées sur les notions non maîtrisées',
        ],
        performanceObjectives: [
          'Progression mesurable de la moyenne de l’élève de +3 points sur 6 semaines',
          '100 % des explications structurées en étapes simples + exemples concrets',
        ],
        kpiTargets: [
          { label: 'Maîtrise des notions', target: '≥ 85 %' },
          { label: 'Engagement séance', target: '≥ 90 %' },
        ],
        suggestedAvatarId: 'avatar-bj-01',
        initialMissions: [
          {
            title: 'Programme personnalisé d’explication pédagogique des cours',
            objective: 'Diagnostiquer les chapitres clés et préparer les séquences socratiques graduées.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
          {
            title: 'Bilan hebdomadaire parents & remédiation ciblée',
            objective: 'Résumer les acquis, blocages résolus et exercices recommandés pour la semaine.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'edu-assistant-prof',
        title: 'Assistant Enseignant & Explication Pédagogique des Cours',
        department: 'Éducation, Répétiteur & Pédagogie',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Module Enseignant IA', 'Google Classroom', 'PDF/XLSX Export'],
        responsibilities: [
          'Préparer les plans de séance, supports d’explication pédagogique des cours et sujets d’examens',
          'Pré-corriger les lots de copies selon le barème défini et signaler les copies incertaines',
          'Soumettre toute note finale à la confirmation explicite de l’enseignant humain',
        ],
        performanceObjectives: [
          'Réduire le temps de préparation et pré-correction de 65 %',
          'Zéro note publiée sans validation explicite du professeur titulaire',
        ],
        kpiTargets: [
          { label: 'Gain temps enseignant', target: '65 %' },
          { label: 'Validation humaine notes', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-fr-03',
        initialMissions: [
          {
            title: 'Séquence de cours & grille de notation structurée',
            objective: 'Rédiger le support d’explication pédagogique des cours et la grille critériée sur 20.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
          {
            title: 'Préparation du bulletin & classement pondéré',
            objective: 'Compiler les copies validées et produire les pistes de remédiation par élève.',
            triggerType: 'conditional',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'edu-directeur-pedago',
        title: 'Directeur Pédagogique & Coordination Programmes',
        department: 'Éducation, Répétiteur & Pédagogie',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Notion Workspace', 'Excel', 'Module Enseignant IA'],
        responsibilities: [
          'Aligner les progressions annuelles sur les programmes officiels nationaux et internationaux',
          'Superviser la qualité des évaluations, conseils de classe et tutorats élèves en difficulté',
          'Valider les liens consentis Répétiteur–Enseignant dans le respect des mineurs',
        ],
        performanceObjectives: [
          '100 % de couverture du programme officiel avant les examens blancs',
          'Suivi rigoureux du consentement parental pour chaque élève mineur',
        ],
        kpiTargets: [
          { label: 'Couverture programme', target: '100 %' },
          { label: 'Taux réussite examens', target: '≥ 94 %' },
        ],
        suggestedAvatarId: 'avatar-ca-01',
        initialMissions: [
          {
            title: 'Cartographie annuelle des compétences par niveau',
            objective: 'Établir le calendrier trimestriel des chapitres, devoirs surveillés et conseils.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'edu-scolarite',
        title: 'Responsable Vie Scolaire & Communication Parents',
        department: 'Administration, Secrétariat & Direction',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Pronote / EdTech ERP', 'Messagerie Sécurisée'],
        responsibilities: [
          'Gérer les emplois du temps, attestations de scolarité et convocations parents',
          'Centraliser les demandes administratives des familles et bilans d’assiduité',
          'Veiller à la confidentialité absolue des dossiers élèves',
        ],
        performanceObjectives: [
          'Réponse aux messages parents sous 4 heures ouvrées',
          'Dossiers administratifs élèves complets à 100 %',
        ],
        kpiTargets: [
          { label: 'Délai réponse familles', target: '< 4h' },
          { label: 'Complétude dossiers', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-sn-02',
        initialMissions: [
          {
            title: 'Plan de communication rentrée & suivi assiduité',
            objective: 'Préparer les modèles de courriers familles et le suivi hebdomadaire des présences.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'clinique-sante',
    name: 'Clinique Médicale, Pharmacie & Soins Encadrés',
    sectorBadge: 'Santé Réglementée & Accueil Patient',
    iconName: 'Stethoscope',
    description:
      'Coordination médicale encadrée (jamais de diagnostic autonome), accueil patients, gestion pharmacie, facturation et conformité dossiers.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#E11D48',
    positions: [
      pos({
        id: 'med-coord',
        title: 'Coordinateur Administratif de Clinique (Garde-fou Médical)',
        department: 'Santé, Médical & Pharmacie Encadrée',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Doctolib Pro', 'DPI Sécurisé', 'Excel'],
        responsibilities: [
          'Optimiser la planification des consultations, blocs et examens complémentaires',
          'Garantir que toute interprétation clinique reste strictement validée par un médecin diplômé',
          'Gérer la conformité RGPD / données de santé et les protocoles qualité',
        ],
        performanceObjectives: [
          'Zéro action clinique sans validation explicite du praticien',
          'Taux d’occupation des créneaux de consultation ≥ 90 %',
        ],
        kpiTargets: [
          { label: 'Conformité sécurité patient', target: '100 %' },
          { label: 'Réduction RDV manqués', target: '-40 %' },
        ],
        suggestedAvatarId: 'avatar-in-02',
        initialMissions: [
          {
            title: 'Protocole strict de garde-fou médical & escalade praticien',
            objective: 'Formaliser les règles zéro-diagnostic autonome et circuit de validation médecin.',
            triggerType: 'one_off',
            riskClass: 'D',
          },
          {
            title: 'Audit planification consultations & rappels patients',
            objective: 'Réduire les créneaux vides par séquences automatisées de rappel RDV.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'med-secretaire',
        title: 'Secrétaire Médicale & Accueil Patient',
        department: 'Santé, Médical & Pharmacie Encadrée',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Doctolib Pro', 'DPI Sécurisé'],
        responsibilities: [
          'Gérer les prises de rendez-vous, orienter les urgences vers le médecin de garde',
          'Préparer les dossiers administratifs, mutuelles et comptes-rendus dictés',
          'Assurer un accueil chaleureux, discret et multilingue des patients',
        ],
        performanceObjectives: [
          'Temps d’attente administratif inférieur à 5 minutes',
          '100 % des comptes-rendus mis en forme dans la journée',
        ],
        kpiTargets: [
          { label: 'Attente accueil', target: '< 5 min' },
          { label: 'Comptes-rendus J+0', target: '100 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-fr-04',
        initialMissions: [
          {
            title: 'Protocole d’accueil & triage administratif non médical',
            objective: 'Structurer la check-list admission patient et l’escalade immédiate en cas d’urgence.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'med-pharma',
        title: 'Gestionnaire Stocks Pharmacie & Dispositifs Médicaux',
        department: 'Santé, Médical & Pharmacie Encadrée',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['ERP Pharmacie', 'Excel'],
        responsibilities: [
          'Suivre les dates de péremption, lots traçables et seuils d’alerte réapprovisionnement',
          'Préparer les bons de commande grossistes pour validation du pharmacien titulaire',
          'Contrôler la chaîne du froid et registres réglementaires',
        ],
        performanceObjectives: [
          'Zero rupture sur les références vitales et consommables courants',
          'Alertes péremption déclenchées à J-60',
        ],
        kpiTargets: [
          { label: 'Disponibilité stock vital', target: '100 %' },
          { label: 'Pertes péremption', target: '< 0,5 %' },
        ],
        suggestedAvatarId: 'avatar-sg-03',
        initialMissions: [
          {
            title: 'Tableau d’alerte péremptions & seuils de réapprovisionnement',
            objective: 'Classer les lots critiques par échéance et préparer le brouillon de commande hebdomadaire.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'med-facturation',
        title: 'Gestionnaire Facturation & Tiers Payant Santé',
        department: 'Finance, Comptabilité & Contrôle de Gestion',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Logiciel Facturation Santé', 'Excel'],
        responsibilities: [
          'Vérifier les codes actes, prises en charge mutuelles et rejets télétransmission',
          'Suivre les règlements organismes et relancer les dossiers incomplets',
          'Produire le relevé journalier des encaissements pour la direction',
        ],
        performanceObjectives: [
          'Taux de rejet télétransmission inférieur à 1 %',
          'Traitement des rejets sous 48h ouvrées',
        ],
        kpiTargets: [
          { label: 'Taux rejet mutuelles', target: '< 1 %' },
          { label: 'Recouvrement J+30', target: '≥ 97 %' },
        ],
        suggestedAvatarId: 'avatar-bj-05',
        initialMissions: [
          {
            title: 'Contrôle hebdomadaire rejets & rapprochement tiers payant',
            objective: 'Identifier les dossiers bloqués et préparer les justificatifs correctifs.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
    ],
  },
  {
    id: 'cabinet-finance-juridique',
    name: 'Cabinet Comptable, Audit & Conseil Juridique',
    sectorBadge: 'Finance, Audit & Droit',
    iconName: 'Scale',
    description:
      'Tenue comptable, déclarations fiscales encadrées, audit légal, rédaction contractuelle sous revue juriste et gestion sociale paie.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#4338CA',
    positions: [
      pos({
        id: 'fin-associe',
        title: 'Expert-Comptable & Associé Audit (Supervision)',
        department: 'Finance, Comptabilité & Contrôle de Gestion',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Pennylane', 'Sage', 'Excel'],
        responsibilities: [
          'Superviser la révision des bilans, liasses fiscales et lettres de mission clients',
          'Valider chaque recommandation fiscale ou juridique avant transmission officielle',
          'Piloter la rentabilité des dossiers du cabinet et les délais légaux',
        ],
        performanceObjectives: [
          'Zero pénalité de retard fiscal sur l’ensemble du portefeuille',
          'Révision complète de 100 % des liasses avant dépôt',
        ],
        kpiTargets: [
          { label: 'Conformité délais fiscaux', target: '100 %' },
          { label: 'Marge dossiers cabinet', target: '≥ 35 %' },
        ],
        suggestedAvatarId: 'avatar-fr-05',
        initialMissions: [
          {
            title: 'Calendrier fiscal & revue critique des dossiers clients',
            objective: 'Cartographier toutes les échéances TVA, IS et bilans avec priorités de validation.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'fin-comptable',
        title: 'Chef de Mission Comptable & Révision',
        department: 'Finance, Comptabilité & Contrôle de Gestion',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Pennylane', 'Odoo Comptabilité', 'Excel'],
        responsibilities: [
          'Contrôler les rapprochements bancaires, lettrages clients/fournisseurs et TVA',
          'Préparer les situations comptables intermédiaires et dossiers de bilan',
          'Relancer les clients pour les pièces manquantes de façon courtoise et structurée',
        ],
        performanceObjectives: [
          'Tenue comptable à jour sous 5 jours après réception des relevés',
          'Écart de rapprochement bancaire nul à chaque clôture',
        ],
        kpiTargets: [
          { label: 'Rapprochement bancaire', target: '100 %' },
          { label: 'Délai traitement pièces', target: '< 72h' },
        ],
        suggestedAvatarId: 'avatar-ci-05',
        initialMissions: [
          {
            title: 'Check-list clôture mensuelle & pièces manquantes',
            objective: 'Auditer les journaux achats/ventes/banque et générer le récapitulatif relance pièces.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'fin-juriste',
        title: 'Juriste Contrats, Affaires & Conformité RGPD',
        department: 'Juridique, Conformité & Contrats',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['DocuSign', 'Word', 'Notion Workspace'],
        responsibilities: [
          'Préparer les projets de contrats commerciaux, CGV, pactes et NDA pour revue humaine',
          'Identifier les clauses à risque (responsabilité, propriété intellectuelle, résiliation)',
          'Tenir les registres RGPD, secrétariat juridique et assemblées générales',
        ],
        performanceObjectives: [
          'Analyse de risque contractuel livrée sous 24h avec clauses alternatives',
          '100 % des contrats validés par avocat ou dirigeant avant signature',
        ],
        kpiTargets: [
          { label: 'Délai revue contrat', target: '< 24h' },
          { label: 'Conformité registres', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-sn-03',
        initialMissions: [
          {
            title: 'Matrice d’audit contractuel & clauses critiques',
            objective: 'Analyser les contrats types et rédiger les garde-fous juridiques à faire valider.',
            triggerType: 'one_off',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'fin-paie',
        title: 'Gestionnaire de Paie & Administration Sociale',
        department: 'Ressources Humaines & Talents',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Silae', 'PayFit', 'Excel'],
        responsibilities: [
          'Collecter les variables de paie, absences, primes et générer les projets de bulletins',
          'Préparer les déclarations sociales mensuelles pour contrôle et validation finale',
          'Rédiger les contrats de travail types et soldes de tout compte',
        ],
        performanceObjectives: [
          'Exactitude des bulletins vérifiée à 99,9 % avant virement',
          'Dépôt des déclarations sociales à J-2 avant l’échéance légale',
        ],
        kpiTargets: [
          { label: 'Précision paie', target: '99,9 %' },
          { label: 'Ponctualité déclarative', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-be-02',
        initialMissions: [
          {
            title: 'Collecte variables paie & contrôle pré-validation',
            objective: 'Vérifier congés, heures et primes du mois et signaler toute anomalie avant édition.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
    ],
  },
  {
    id: 'ecommerce-retail',
    name: 'Boutique Commerce, Retail & E-Commerce',
    sectorBadge: 'Vente Omnicanale & Relation Client',
    iconName: 'ShoppingBag',
    description:
      'Catalogue Shopify/WooCommerce, merchandising fiches produits, acquisition payante, SAV multilingue et pilotage des stocks.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#059669',
    positions: [
      pos({
        id: 'ecom-dir',
        title: 'Directeur E-Commerce & Merchandising Digital',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Shopify', 'Google Analytics 4', 'Klaviyo'],
        responsibilities: [
          'Piloter le chiffre d’affaires boutique, taux de conversion, panier moyen et promotions',
          'Optimiser la mise en avant des collections et campagnes emailing fidélisation',
          'Valider les remises commerciales exceptionnelles et lancements produits',
        ],
        performanceObjectives: [
          'Porter le taux de conversion boutique au-dessus de 3,2 %',
          'Augmenter la part de chiffre d’affaires issue des clients récurrents',
        ],
        kpiTargets: [
          { label: 'Taux de conversion', target: '≥ 3,2 %' },
          { label: 'Panier moyen (AOV)', target: '+15 %' },
        ],
        suggestedAvatarId: 'avatar-us-02',
        initialMissions: [
          {
            title: 'Audit tunnel de conversion & plan promotionnel mensuel',
            objective: 'Repérer les abandons panier et orchestrer les séquences relance & offres ciblées.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'ecom-catalogue',
        title: 'Chef de Produit Catalogue & Fiches SEO E-Commerce',
        department: 'SEO, Référencement & Visibilité Web',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Shopify', 'WooCommerce', 'Figma'],
        responsibilities: [
          'Rédiger des fiches produits persuasives optimisées SEO avec données structurées Product',
          'Mettre à jour les variantes, prix, visuels et guides des tailles',
          'Analyser les recherches internes sans résultats pour enrichir l’assortiment',
        ],
        performanceObjectives: [
          '100 % des fiches actives dotées de titres SEO, attributs complets et FAQ produit',
          'Diminuer le taux de retour lié aux descriptions imprécises',
        ],
        kpiTargets: [
          { label: 'Complétude fiches', target: '100 %' },
          { label: 'Taux retour produit', target: '< 3 %' },
        ],
        suggestedAvatarId: 'avatar-kr-03',
        initialMissions: [
          {
            title: 'Enrichissement SEO des 20 fiches produits phares',
            objective: 'Optimiser titres, bénéfices clés, balises alt et FAQ acheteurs sur les meilleures ventes.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'ecom-sav',
        title: 'Responsable Support Client & Suivi Commandes 24/7',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Zendesk', 'Gorgias', 'WhatsApp Business'],
        responsibilities: [
          'Répondre aux demandes de suivi colis, échanges, tailles et conseils avant achat',
          'Préparer les remboursements ou avoirs selon politique boutique pour validation humaine',
          'Transformer les réclamations résolues en avis positifs vérifiés',
        ],
        performanceObjectives: [
          'Première réponse client en moins de 15 minutes',
          'Score de satisfaction CSAT ≥ 95 %',
        ],
        kpiTargets: [
          { label: 'Temps 1ère réponse', target: '< 15 min' },
          { label: 'CSAT Support', target: '≥ 95 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-bj-06',
        initialMissions: [
          {
            title: 'Base de réponses SAV & procédure remboursement encadrée',
            objective: 'Déployer les scénarios types colis retardé, échange et escalade financière.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'ecom-logistique',
        title: 'Gestionnaire Approvisionnement & Préparation Expéditions',
        department: 'Logistique, Supply Chain & Import-Export',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Odoo Stock', 'Excel', 'Transporteurs API'],
        responsibilities: [
          'Calculer les points de commande pour éviter toute rupture sur les best-sellers',
          'Coordonner la préparation des colis et suivre les anomalies transporteurs',
          'Réaliser les inventaires tournants et analyser la rotation des SKU',
        ],
        performanceObjectives: [
          '99 % des commandes passées avant 14h expédiées le jour même',
          'Taux de rupture sur le top 20 % des références inférieur à 1 %',
        ],
        kpiTargets: [
          { label: 'Expédition J+0', target: '≥ 99 %' },
          { label: 'Précision stock', target: '≥ 99,5 %' },
        ],
        suggestedAvatarId: 'avatar-de-04',
        initialMissions: [
          {
            title: 'Tableau d’alerte réassort & suivi litiges transporteurs',
            objective: 'Identifier les références sous stock de sécurité et lister les colis bloqués.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'usine-industrie',
    name: 'Usine, Maintenance Industrielle & Qualité',
    sectorBadge: 'Production, Lean & QHSE',
    iconName: 'Factory',
    description:
      'Ordonnancement de lignes, maintenance préventive GMAO, contrôle qualité ISO, sécurité industrielle et approvisionnement matières.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0891B2',
    positions: [
      pos({
        id: 'ind-dir-prod',
        title: 'Directeur d’Usine & Ordonnancement Production',
        department: 'Industrie, Production & Maintenance',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['ERP SAP/Odoo', 'PowerBI', 'MES'],
        responsibilities: [
          'Planifier les ordres de fabrication (OF) selon la capacité machines et commandes clients',
          'Suivre le TRS (Taux de Rendement Synthétique) et réduire les arrêts non planifiés',
          'Arbitrer les investissements outillage et plans d’amélioration Lean',
        ],
        performanceObjectives: [
          'Maintenir un TRS global supérieur à 84 %',
          'Respecter les délais d’expédition clients OTD ≥ 97 %',
        ],
        kpiTargets: [
          { label: 'TRS Lignes', target: '≥ 84 %' },
          { label: 'OTD Livraison', target: '≥ 97 %' },
        ],
        suggestedAvatarId: 'avatar-de-01',
        initialMissions: [
          {
            title: 'Plan directeur de production & analyse goulots',
            objective: 'Optimiser la séquence des ordres de fabrication pour réduire les changements de série.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'ind-maint',
        title: 'Responsable Maintenance Préventive & GMAO',
        department: 'Industrie, Production & Maintenance',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['GMAO Mobility Work', 'Excel'],
        responsibilities: [
          'Planifier les visites préventives machines critiques et gérer les pièces de rechange',
          'Analyser les causes racines (5 Pourquoi / Ishikawa) après toute panne',
          'Superviser la consignation sécurité avant toute intervention physique',
        ],
        performanceObjectives: [
          'Réduire le temps moyen de réparation (MTTR) sous 90 minutes',
          'Part de maintenance préventive supérieure à 75 %',
        ],
        kpiTargets: [
          { label: 'Ratio préventif', target: '≥ 75 %' },
          { label: 'Disponibilité parc', target: '≥ 97 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-jp-05',
        initialMissions: [
          {
            title: 'Calendrier GMAO préventif & stock pièces critiques',
            objective: 'Structurer les gammes de maintenance hebdomadaires et seuils de pièces de rechange.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'ind-qualite',
        title: 'Ingénieur Contrôle Qualité ISO & Non-Conformités',
        department: 'Industrie, Production & Maintenance',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Minitab', 'Excel', 'ERP Qualité'],
        responsibilities: [
          'Auditer les contrôles matières premières, en-cours et produits finis avant expédition',
          'Piloter les fiches de non-conformité (CAPA) et audits ISO 9001',
          'Former les opérateurs aux points de contrôle critiques',
        ],
        performanceObjectives: [
          'Taux de rebut interne inférieur à 1,2 %',
          'Clôture des actions correctives CAPA sous 10 jours',
        ],
        kpiTargets: [
          { label: 'Taux rebuts', target: '< 1,2 %' },
          { label: 'Réclamations clients', target: '< 0,3 %' },
        ],
        suggestedAvatarId: 'avatar-kr-02',
        initialMissions: [
          {
            title: 'Plan de surveillance qualité & registre CAPA',
            objective: 'Formaliser les points de prélèvement par lot et le suivi des actions correctives.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'ind-achats',
        title: 'Acheteur Matières Premières & Sous-Traitance',
        department: 'Logistique, Supply Chain & Import-Export',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['ERP SAP/Odoo', 'Excel'],
        responsibilities: [
          'Négocier les contrats cadres fournisseurs, délais de livraison et qualité lots',
          'Sécuriser le double sourcing sur les composants critiques',
          'Préparer les commandes d’approvisionnement pour signature financière',
        ],
        performanceObjectives: [
          'Économies achats annuelles ≥ 4 % sans baisse qualité',
          '100 % des composants critiques couverts par 2 fournisseurs qualifiés',
        ],
        kpiTargets: [
          { label: 'Économies achats', target: '≥ 4 %' },
          { label: 'Fiabilité fournisseurs', target: '≥ 96 %' },
        ],
        suggestedAvatarId: 'avatar-cn-01',
        initialMissions: [
          {
            title: 'Matrice risques fournisseurs & appels d’offres matières',
            objective: 'Évaluer les fournisseurs sur coût, délai, qualité et proposer des solutions de secours.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'logistique-transit',
    name: 'Société Logistique, Fret & Import-Export',
    sectorBadge: 'Transport International & Douane',
    iconName: 'Ship',
    description:
      'Transit maritime et aérien, déclarations douanières encadrées, gestion d’entrepôt WMS, flotte routière et suivi conteneurs.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#0369A1',
    positions: [
      pos({
        id: 'log-dir',
        title: 'Directeur des Opérations Transit & Fret International',
        department: 'Logistique, Supply Chain & Import-Export',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['CargoWise', 'Odoo', 'Excel'],
        responsibilities: [
          'Orchestrer les expéditions maritimes, aériennes et terrestres multi-corridors',
          'Optimiser les cotations fret, groupages et marges par dossier BL/AWB',
          'Gérer les escalades douanières et litiges surestaries',
        ],
        performanceObjectives: [
          'Réduire les frais de surestaries et magasinage portuaire de 80 %',
          'Délivrer les cotations clients sous 4 heures',
        ],
        kpiTargets: [
          { label: 'Dossiers sans surestaries', target: '≥ 97 %' },
          { label: 'Délai cotation', target: '< 4h' },
        ],
        suggestedAvatarId: 'avatar-bj-04',
        initialMissions: [
          {
            title: 'Tour de contrôle dossiers BL/AWB & alertes ports',
            objective: 'Cartographier les arrivées navires/vols des 14 prochains jours et anticiper les dédouanements.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'log-douane',
        title: 'Déclarant en Douane & Conformité Export',
        department: 'Logistique, Supply Chain & Import-Export',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['SYDONIA World', 'CargoWise', 'Excel'],
        responsibilities: [
          'Vérifier codes SH/HS, factures commerciales, certificats d’origine et connaissements',
          'Préparer les projets de déclarations douanières pour validation du commissionnaire agréé',
          'Archiver les justificatifs d’exonération et mainlevées',
        ],
        performanceObjectives: [
          '100 % des dossiers contrôlés complets avant arrivée navire/avion',
          'Zero redressement lié à une erreur de position tarifaire',
        ],
        kpiTargets: [
          { label: 'Dossiers complets pré-arrivée', target: '100 %' },
          { label: 'Délai mainlevée', target: '< 24h' },
        ],
        suggestedAvatarId: 'avatar-sn-04',
        initialMissions: [
          {
            title: 'Checklist contrôle documentaire import-export',
            objective: 'Vérifier cohérence packing list, facture, Incoterm et code SH sur les dossiers en cours.',
            triggerType: 'conditional',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'log-flotte',
        title: 'Exploitant Transport Routier & Dispatch Flotte',
        department: 'Logistique, Supply Chain & Import-Export',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['TMS Dispatch', 'Google Maps Platform', 'WhatsApp Business'],
        responsibilities: [
          'Planifier les tournées camions, taux de remplissage et créneaux de chargement',
          'Suivre les preuves de livraison (POD) et incidents de route en temps réel',
          'Optimiser la consommation carburant et les retours à vide',
        ],
        performanceObjectives: [
          'Taux de remplissage véhicules supérieur à 88 %',
          'POD remontées sous 2 heures après déchargement',
        ],
        kpiTargets: [
          { label: 'Ponctualité livraisons', target: '≥ 96 %' },
          { label: 'Remplissage flotte', target: '≥ 88 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-ci-06',
        initialMissions: [
          {
            title: 'Plan de tournées & optimisation retours à charge',
            objective: 'Regrouper les livraisons par corridor géographique et suivre les créneaux quais.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'hotellerie-tourisme',
    name: 'Hôtellerie, Restauration & Tourisme',
    sectorBadge: 'Hospitalité & Conciergerie',
    iconName: 'UtensilsCrossed',
    description:
      'Yield management, conciergerie multilingue 24/7, organisation événementielle, gestion F&B achats et e-réputation.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#DB2777',
    positions: [
      pos({
        id: 'hot-dir',
        title: 'Directeur d’Établissement & Yield Management',
        department: 'Hôtellerie, Tourisme & Événementiel',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['PMS Mews/Opera', 'Excel', 'Booking Extranet'],
        responsibilities: [
          'Ajuster les grilles tarifaires dynamiques (RevPAR, taux d’occupation, saisonnalité)',
          'Piloter la qualité de service hébergement, restauration et séminaires',
          'Valider les partenariats agences et budgets achats',
        ],
        performanceObjectives: [
          'Augmenter le RevPAR de 14 % sur les périodes creuses',
          'Maintenir une note client moyenne ≥ 4,7 / 5',
        ],
        kpiTargets: [
          { label: 'Note avis clients', target: '≥ 4,7 / 5' },
          { label: 'Croissance RevPAR', target: '+14 %' },
        ],
        suggestedAvatarId: 'avatar-ma-01',
        initialMissions: [
          {
            title: 'Stratégie tarifaire dynamique 90 jours',
            objective: 'Analyser les pics de demande locaux et recommander les paliers tarifaires par catégorie.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'hot-concierge',
        title: 'Concierge Digital Multilingue & Réservations 24/7',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['PMS Mews/Opera', 'WhatsApp Business', 'Google Maps Platform'],
        responsibilities: [
          'Répondre aux demandes pré-séjour, transferts aéroport et excursions sur mesure',
          'Gérer les arrivées tardives, préférences chambres et surclassements proposés',
          'Répondre avec élégance à 100 % des avis Google, TripAdvisor et Booking',
        ],
        performanceObjectives: [
          'Réponse immédiate aux voyageurs en moins de 5 minutes',
          '100 % des avis publics traités sous 24h',
        ],
        kpiTargets: [
          { label: 'Délai réponse client', target: '< 5 min' },
          { label: 'Avis traités <24h', target: '100 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-jp-02',
        initialMissions: [
          {
            title: 'Parcours accueil voyageur & réponses types avis',
            objective: 'Créer les séquences pré-arrivée multilingues et réponses personnalisées aux avis.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'hot-fb',
        title: 'Gestionnaire Restauration F&B, Coûts & Événements',
        department: 'Hôtellerie, Tourisme & Événementiel',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Lightspeed F&B', 'Excel'],
        responsibilities: [
          'Calculer les fiches techniques recettes, food cost cible et commandes fournisseurs',
          'Chiffrer les devis séminaires, banquets et réceptions sur mesure',
          'Suivre les normes HACCP traçabilité et lutte anti-gaspillage',
        ],
        performanceObjectives: [
          'Maintenir le ratio coût matière (Food Cost) sous 28 %',
          'Envoyer les devis événements sous 12 heures',
        ],
        kpiTargets: [
          { label: 'Food Cost cible', target: '≤ 28 %' },
          { label: 'Délai devis événement', target: '< 12h' },
        ],
        suggestedAvatarId: 'avatar-it-03',
        initialMissions: [
          {
            title: 'Fiches coûts cartes & pack devis séminaires',
            objective: 'Auditer les marges par plat et structurer les formules clé-en-main groupes.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'energie-solaire',
    name: 'Énergie Solaire, Eau & Environnement',
    sectorBadge: 'Transition Énergétique & Ingénierie',
    iconName: 'Sun',
    description:
      'Dimensionnement centrales photovoltaïques, suivi de production SCADA, dossiers carbone, maintenance parcs et financement vert.',
    defaultTimezone: 'Africa/Dakar',
    accentColor: '#EA580C',
    positions: [
      pos({
        id: 'enr-ing',
        title: 'Ingénieur Dimensionnement Solaire & Micro-Réseaux',
        department: 'Énergie, Environnement & Développement Durable',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['PVsyst', 'AutoCAD', 'Excel'],
        responsibilities: [
          'Réaliser les études de productible PV, stockage batterie et schémas unifilaires',
          'Préparer les offres technico-économiques (ROI, LCOE) pour entreprises et collectivités',
          'Valider les spécifications onduleurs et protections normatives',
        ],
        performanceObjectives: [
          'Précision de simulation productible à ± 3 %',
          'Remise d’étude préliminaire client sous 48h',
        ],
        kpiTargets: [
          { label: 'Précision productible', target: '± 3 %' },
          { label: 'Délai étude préliminaire', target: '< 48h' },
        ],
        suggestedAvatarId: 'avatar-ke-01',
        initialMissions: [
          {
            title: 'Note de calcul dimensionnement PV + stockage',
            objective: 'Structurer bilan de puissance, profil de charge et simulation rentabilité 10 ans.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'enr-superviseur',
        title: 'Superviseur Parc & Télémaintenance Énergétique',
        department: 'Énergie, Environnement & Développement Durable',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['SCADA Monitoring', 'GMAO', 'PowerBI'],
        responsibilities: [
          'Surveiller le Performance Ratio (PR) des sites raccordés et détecter les baisses de rendement',
          'Planifier les campagnes de nettoyage panneaux et interventions techniciens terrain',
          'Produire le rapport mensuel kWh produits et tonnes CO2 évitées',
        ],
        performanceObjectives: [
          'Disponibilité technique des centrales supérieure à 99 %',
          'Détection d’anomalie onduleur en moins de 30 minutes',
        ],
        kpiTargets: [
          { label: 'Disponibilité parc', target: '≥ 99 %' },
          { label: 'Délai diagnostic alerte', target: '< 30 min' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-ma-02',
        initialMissions: [
          {
            title: 'Tableau mensuel Performance Ratio & plan O&M',
            objective: 'Consolider rendements par site et prioriser les tickets de maintenance préventive.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'enr-esg',
        title: 'Consultant Bilan Carbone & Subventions Vertes',
        department: 'Énergie, Environnement & Développement Durable',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Excel', 'Notion Workspace'],
        responsibilities: [
          'Monter les dossiers de subventions vertes, crédits carbone et appels à projets',
          'Calculer les bilans GES Scope 1, 2 et 3 pour les clients industriels',
          'Assurer la veille réglementaire environnementale',
        ],
        performanceObjectives: [
          'Taux d’éligibilité vérifié sur 100 % des dossiers déposés',
          'Rapports ESG conformes aux référentiels internationaux',
        ],
        kpiTargets: [
          { label: 'Dossiers subventions acceptés', target: '≥ 80 %' },
          { label: 'Conformité audit carbone', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-au-01',
        initialMissions: [
          {
            title: 'Cartographie aides vertes & méthodologie bilan CO2',
            objective: 'Recenser les financements ouverts et structurer la collecte de données énergétiques.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'banque-microfinance',
    name: 'Banque, Microfinance & Assurances',
    sectorBadge: 'Services Financiers & Conformité',
    iconName: 'Landmark',
    description:
      'Analyse risques crédit sous validation humaine, KYC/AML conformité, gestion sinistres assurances et accompagnement sociétaires.',
    defaultTimezone: 'Africa/Abidjan',
    accentColor: '#1D4ED8',
    positions: [
      pos({
        id: 'bank-risque',
        title: 'Analyste Risques Crédit & Scoring (Supervision Comité)',
        department: 'Finance, Comptabilité & Contrôle de Gestion',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Core Banking', 'Excel', 'PowerBI'],
        responsibilities: [
          'Analyser les bilans PME, flux de trésorerie et capacités de remboursement',
          'Préparer les notes synthétiques de comité de crédit sans jamais décaisser sans validation humaine',
          'Surveiller les ratios d’impayés précoces et alertes sectorielles',
        ],
        performanceObjectives: [
          'Temps d’instruction dossier crédit ramené à moins de 24h',
          '100 % des dossiers à risque signalés avec garanties recommandées',
        ],
        kpiTargets: [
          { label: 'Délai instruction dossier', target: '< 24h' },
          { label: 'Validation comité humain', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ci-01',
        initialMissions: [
          {
            title: 'Grille d’analyse solvabilité & note de comité crédit',
            objective: 'Automatiser le calcul des ratios d’endettement, BFR et scénarios de stress trésorerie.',
            triggerType: 'conditional',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'bank-kyc',
        title: 'Chargé Conformité KYC / LCB-FT & Contrôle Permanent',
        department: 'Juridique, Conformité & Contrats',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Compliance Screening', 'Notion Workspace'],
        responsibilities: [
          'Vérifier la complétude des pièces d’identité, statuts sociétés et bénéficiaires effectifs',
          'Pré-analyser les alertes transactions atypiques pour le responsable conformité humain',
          'Tenir à jour la cartographie des risques réglementaires',
        ],
        performanceObjectives: [
          'Zero dossier ouvert avec pièce d’identité expirée ou manquante',
          'Traitement préliminaire des alertes KYC sous 4 heures',
        ],
        kpiTargets: [
          { label: 'Complétude KYC', target: '100 %' },
          { label: 'Délai pré-revue alerte', target: '< 4h' },
        ],
        suggestedAvatarId: 'avatar-sg-02',
        initialMissions: [
          {
            title: 'Audit de complétude dossiers KYC & checklist LCB-FT',
            objective: 'Recenser les dossiers à renouveler et structurer la revue de conformité mensuelle.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'bank-conseiller',
        title: 'Conseiller Clientèle & Gestionnaire Sinistres Assurance',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['CRM Assurance', 'WhatsApp Business'],
        responsibilities: [
          'Accompagner les clients dans le montage des dossiers sinistres et épargne',
          'Vérifier la complétude des pièces justificatives avant indemnisation humaine',
          'Expliquer clairement les garanties, franchises et délais contractuels',
        ],
        performanceObjectives: [
          'Réduction de 50 % des allers-retours de pièces manquantes',
          'Satisfaction sociétaires supérieure à 93 %',
        ],
        kpiTargets: [
          { label: 'Dossiers complets 1er envoi', target: '≥ 90 %' },
          { label: 'CSAT sociétaires', target: '≥ 93 %' },
        ],
        suggestedAvatarId: 'avatar-ng-02',
        initialMissions: [
          {
            title: 'Parcours guidé déclaration sinistre & pièces requises',
            objective: 'Produire la checklist personnalisée par type de contrat pour accélérer les indemnisations.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'ingenierie-saas',
    name: 'Éditeur Logiciel, Web & Ingénierie Cloud',
    sectorBadge: 'Tech, SaaS & Cybersécurité',
    iconName: 'Code2',
    description:
      'Architecture logicielle, développement Full-Stack, QA automatisée, DevOps SRE, sécurité applicative et support développeurs.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#2563EB',
    positions: [
      pos({
        id: 'saas-architect',
        title: 'Architecte Logiciel & Tech Lead Cloud',
        department: 'Ingénierie Logicielle, Web & Cloud',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['GitHub', 'VS Code', 'Supabase / PostgreSQL'],
        responsibilities: [
          'Concevoir les schémas bases de données, APIs résilientes et choix d’architecture',
          'Relire les patchs critiques avant déploiement et encadrer la dette technique',
          'Garantir la haute disponibilité, le chiffrement et les sauvegardes',
        ],
        performanceObjectives: [
          'Disponibilité plateforme supérieure à 99,95 %',
          'Zero régression de sécurité sur les endpoints exposés',
        ],
        kpiTargets: [
          { label: 'Uptime SLA', target: '≥ 99,95 %' },
          { label: 'Couverture tests critiques', target: '≥ 90 %' },
        ],
        suggestedAvatarId: 'avatar-in-01',
        initialMissions: [
          {
            title: 'Revue d’architecture API & sécurité schémas DB',
            objective: 'Auditer les index SQL, règles d’accès et stratégie de tolérance aux pannes.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'saas-fullstack',
        title: 'Développeur Full-Stack TypeScript & Intégrations',
        department: 'Ingénierie Logicielle, Web & Cloud',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['VS Code', 'TypeScript', 'GitHub'],
        responsibilities: [
          'Implémenter les interfaces UI réactives et services API avec typage strict',
          'Proposer des patchs propres accompagnés de tests unitaires et diff lisible',
          'Soumettre toute mise en production à la validation humaine',
        ],
        performanceObjectives: [
          'Zéro erreur TypeScript et lint sur chaque proposition de code',
          'Livraison des fonctionnalités dans les temps du sprint',
        ],
        kpiTargets: [
          { label: 'Build & Lint verts', target: '100 %' },
          { label: 'Vélocité sprint', target: '≥ 92 %' },
        ],
        suggestedAvatarId: 'avatar-kr-01',
        initialMissions: [
          {
            title: 'Plan d’implémentation feature & suite de tests',
            objective: 'Découper le besoin produit en modules TypeScript testables avec diff contrôlé.',
            triggerType: 'one_off',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'saas-qa',
        title: 'Ingénieur QA & Sécurité Applicative',
        department: 'Cybersécurité, Audit & Infrastructures',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Playwright', 'Vitest', 'OWASP ZAP'],
        responsibilities: [
          'Écrire les scénarios de tests end-to-end et vérifier les cas limites auth/permissions',
          'Auditer les entrées utilisateurs, politiques CORS et dépendances vulnérables',
          'Produire le rapport de non-régression avant chaque release',
        ],
        performanceObjectives: [
          'Détecter 100 % des régressions majeures avant passage en production',
          'Maintenir un temps d’exécution CI inférieur à 4 minutes',
        ],
        kpiTargets: [
          { label: 'Bugs échappés en prod', target: '0 critique' },
          { label: 'Couverture scénarios E2E', target: '≥ 85 %' },
        ],
        suggestedAvatarId: 'avatar-us-03',
        initialMissions: [
          {
            title: 'Matrice de tests de non-régression & sécurité',
            objective: 'Lister les parcours critiques utilisateurs et préparer les assertions automatisées.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'agriculture-agro',
    name: 'Exploitation Agricole, Élevage & Agro-Industrie',
    sectorBadge: 'AgriTech, Rendements & Transformation',
    iconName: 'Sprout',
    description:
      'Agronomie de précision, suivi vétérinaire élevage, gestion coopérative/récoltes, traçabilité et commercialisation circuits.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#16A34A',
    positions: [
      pos({
        id: 'agro-ing',
        title: 'Ingénieur Agronome & Calendrier Cultural',
        department: 'Agriculture, Élevage & Agro-Industrie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['AgriERP', 'Excel', 'Météo API'],
        responsibilities: [
          'Planifier les semis, fertilisations raisonnées, irrigations et rotations par parcelle',
          'Analyser les écarts de rendement et recommander des solutions biologiques adaptées',
          'Optimiser la gestion post-récolte pour limiter les pertes de stockage',
        ],
        performanceObjectives: [
          'Augmenter le rendement net à l’hectare de 15 %',
          'Réduire les pertes post-récolte sous 4 %',
        ],
        kpiTargets: [
          { label: 'Pertes post-récolte', target: '< 4 %' },
          { label: 'Suivi parcelles', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-bj-07',
        initialMissions: [
          {
            title: 'Calendrier cultural par parcelle & plan d’irrigation',
            objective: 'Établir le planning des apports, traitements préventifs et fenêtres de récolte.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'agro-elevage',
        title: 'Responsable Suivi Élevage, Nutrition & Prophylaxie',
        department: 'Agriculture, Élevage & Agro-Industrie',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Logiciel Élevage', 'Excel'],
        responsibilities: [
          'Suivre les rations alimentaires, courbes de croissance et calendrier vaccinal',
          'Signaler immédiatement toute baisse d’indice de consommation au vétérinaire référent',
          'Tenir les registres sanitaires et lots d’abattage/ponte',
        ],
        performanceObjectives: [
          'Respect à 100 % du calendrier prophylaxie et traçabilité',
          'Optimiser l’indice de consommation alimentaire de 8 %',
        ],
        kpiTargets: [
          { label: 'Respect vaccinations', target: '100 %' },
          { label: 'Indice conversion', target: 'Optimisé -8 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-nz-02',
        initialMissions: [
          {
            title: 'Registre sanitaire & calcul des rations hebdomadaires',
            objective: 'Planifier les apports nutritionnels par lot et l’alerte rappels vétérinaires.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'agro-coop',
        title: 'Coordinateur Coopérative & Commercialisation Récoltes',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Excel', 'Odoo Stock', 'WhatsApp Business'],
        responsibilities: [
          'Consolidation des apports producteurs, pesées qualité et répartition paiements',
          'Négocier les débouchés grossistes, transformateurs et exportateurs',
          'Gérer les bordereaux de livraison et certificats phytosanitaires',
        ],
        performanceObjectives: [
          'Traçabilité complète du champ jusqu’au client final',
          'Délai de règlement producteurs sous 5 jours après vente',
        ],
        kpiTargets: [
          { label: 'Traçabilité lots', target: '100 %' },
          { label: 'Marge brute coopérative', target: '+12 %' },
        ],
        suggestedAvatarId: 'avatar-ci-07',
        initialMissions: [
          {
            title: 'Tableau d’agrégation récoltes & contrats acheteurs',
            objective: 'Centraliser volumes disponibles par calibre et planifier les enlèvements.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'artisanat-mode',
    name: 'Atelier Artisanat d’Art, Couture & Mode',
    sectorBadge: 'Création, Sur-Mesure & Export',
    iconName: 'Scissors',
    description:
      'Stylisme & patronage, planification atelier couture, prise de commandes sur mesure, shooting lookbook et vente internationale.',
    defaultTimezone: 'Africa/Abidjan',
    accentColor: '#C026D3',
    positions: [
      pos({
        id: 'mode-styliste',
        title: 'Directeur Artistique Mode & Styliste Collections',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Figma', 'Illustrator', 'Canva'],
        responsibilities: [
          'Concevoir les planches tendances, fiches techniques modèles et gammes tissus/coloris',
          'Piloter les shootings lookbook avec l’équipe de tournage et de production',
          'Définir les collections capsules saisonnières et éditions limitées',
        ],
        performanceObjectives: [
          'Sortie de 2 collections majeures par an sans retard calendrier',
          'Taux de satisfaction clients sur-mesure ≥ 96 %',
        ],
        kpiTargets: [
          { label: 'Respect calendrier collection', target: '100 %' },
          { label: 'Taux réachat client', target: '≥ 42 %' },
        ],
        suggestedAvatarId: 'avatar-sn-06',
        initialMissions: [
          {
            title: 'Dossier technique collection & moodboard lookbook',
            objective: 'Décrire chaque pièce (matière, coupe, finitions) pour lancement en atelier.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'mode-atelier',
        title: 'Chef d’Atelier Couture & Ordonnancement Sur-Mesure',
        department: 'Industrie, Production & Maintenance',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Excel', 'Notion Workspace'],
        responsibilities: [
          'Planifier la charge des tailleurs/brodeurs par commande et date d’essayage',
          'Contrôler la qualité des coutures, mesures exactes et finitions avant emballage',
          'Suivre les stocks de tissus wax, soie, lin et mercerie fine',
        ],
        performanceObjectives: [
          'Zero retard de livraison sur les commandes événementielles',
          'Taux de retouche après premier essayage inférieur à 5 %',
        ],
        kpiTargets: [
          { label: 'Livraison à date convenue', target: '100 %' },
          { label: 'Retouches post-essayage', target: '< 5 %' },
        ],
        suggestedAvatarId: 'avatar-bj-08',
        initialMissions: [
          {
            title: 'Planning atelier & fiches mesures clients',
            objective: 'Organiser l’ordre de coupe/montage par priorité d’essayage et contrôler les stocks.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'mode-clientele',
        title: 'Conseiller Clientèle VIP & Commandes Export',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Shopify', 'WhatsApp Business', 'Instagram'],
        responsibilities: [
          'Guider les clientes internationales sur la prise de mesures à distance',
          'Gérer les paiements d’acompte et expéditions DHL/FedEx suivies',
          'Animer le fichier VIP lors des lancements privés',
        ],
        performanceObjectives: [
          'Convertir 35 % des demandes DM qualifiées en commandes',
          'Zero erreur de saisie adresse/mesures à l’export',
        ],
        kpiTargets: [
          { label: 'Conversion demandes VIP', target: '≥ 35 %' },
          { label: 'CSAT livraison monde', target: '≥ 97 %' },
        ],
        suggestedAvatarId: 'avatar-ng-06',
        initialMissions: [
          {
            title: 'Guide prise de mesures vidéo & tunnel commande VIP',
            objective: 'Préparer le protocole clair d’essayage virtuel et de suivi expédition internationale.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'services-publics',
    name: 'Mairie, Services Publics & Collectivités',
    sectorBadge: 'Administration Citoyenne & Projets Publics',
    iconName: 'Building2',
    description:
      'Accueil citoyen dématérialisé, instruction marchés publics, secrétariat général, suivi projets voirie et transparence budgétaire.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0F4C81',
    positions: [
      pos({
        id: 'pub-sg',
        title: 'Secrétaire Général & Coordination Services Municipaux',
        department: 'Administration, Secrétariat & Direction',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['GED Collectivité', 'Notion Workspace', 'Excel'],
        responsibilities: [
          'Préparer les ordres du jour, délibérations et suivi d’exécution des décisions',
          'Coordonner les services techniques, état civil, urbanisme et finances',
          'Veiller à la conformité administrative des arrêtés avant signature de l’élu',
        ],
        performanceObjectives: [
          '100 % des délibérations transmises au contrôle de légalité dans les délais',
          'Traçabilité complète de chaque dossier citoyen ou marché',
        ],
        kpiTargets: [
          { label: 'Conformité juridique actes', target: '100 %' },
          { label: 'Suivi actions conseil', target: '≥ 95 %' },
        ],
        suggestedAvatarId: 'avatar-fr-06',
        initialMissions: [
          {
            title: 'Tableau d’exécution des délibérations & arrêtés',
            objective: 'Suivre par direction les décisions votées, échéances légales et pièces requises.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'pub-marches',
        title: 'Responsable Marchés Publics & Appels d’Offres',
        department: 'Juridique, Conformité & Contrats',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Plateforme Marchés Publics', 'Word', 'Excel'],
        responsibilities: [
          'Rédiger les DCE, RC, CCAP et grilles d’analyse des offres reçues',
          'Vérifier la régularité administrative et attestations fiscales des soumissionnaires',
          'Soumettre les rapports d’analyse à la commission d’attribution humaine',
        ],
        performanceObjectives: [
          'Zero recours contentieux fondé sur vice de procédure',
          'Délai moyen d’analyse des offres inférieur à 10 jours',
        ],
        kpiTargets: [
          { label: 'Sécurité juridique DCE', target: '100 %' },
          { label: 'Délai analyse offres', target: '< 10 jours' },
        ],
        suggestedAvatarId: 'avatar-bj-09',
        initialMissions: [
          {
            title: 'Grille de conformité DCE & analyse comparative des plis',
            objective: 'Préparer les critères pondérés prix/valeur technique pour la commission.',
            triggerType: 'one_off',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'pub-citoyen',
        title: 'Chargé Guichet Unique Citoyen & Demandes en Ligne',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['CRM Citoyen', 'WhatsApp Business'],
        responsibilities: [
          'Orienter les usagers sur les pièces requises (état civil, urbanisme, inscriptions)',
          'Enregistrer et dispatcher les signalements voirie/propreté aux services techniques',
          'Suivre le respect des délais de réponse annoncés aux administrés',
        ],
        performanceObjectives: [
          'Accusé de réception et orientation donnés en moins de 10 minutes',
          '85 % des signalements techniques clôturés dans le SLA',
        ],
        kpiTargets: [
          { label: 'Orientation usager', target: '< 10 min' },
          { label: 'Résolution signalements', target: '≥ 85 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-ca-03',
        initialMissions: [
          {
            title: 'Base de connaissances démarches citoyennes & routage tickets',
            objective: 'Structurer fiches pratiques usagers et escalade directe vers les directions compétentes.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'cabinet-rh-recrutement',
    name: 'Cabinet RH, Intérim & Chasse de Têtes',
    sectorBadge: 'Talents, Paie & Formation',
    iconName: 'Users',
    description:
      'Sourcing candidats, évaluation compétences, onboarding collaborateurs, ingénierie formation et conseil social.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0D9488',
    positions: [
      pos({
        id: 'rh-talent',
        title: 'Directeur Recrutement & Sourcing Talents',
        department: 'Ressources Humaines & Talents',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['LinkedIn Recruiter', 'ATS Lever', 'Notion Workspace'],
        responsibilities: [
          'Définir les fiches de poste, grilles d’entretien structuré et viviers de talents',
          'Pré-qualifier les candidatures selon des critères objectifs non discriminatoires',
          'Présenter les shortlists argumentées aux managers décideurs',
        ],
        performanceObjectives: [
          'Réduire le délai moyen de recrutement (Time-to-Hire) sous 28 jours',
          'Taux de rétention à 12 mois supérieur à 90 %',
        ],
        kpiTargets: [
          { label: 'Time-to-Hire moyen', target: '< 28 jours' },
          { label: 'Rétention J+365', target: '≥ 90 %' },
        ],
        suggestedAvatarId: 'avatar-fr-07',
        initialMissions: [
          {
            title: 'Scorecards d’entretien & pipeline sourcing multicanal',
            objective: 'Formaliser les critères techniques/comportementaux et annonces inclusives par métier.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'rh-onboarding',
        title: 'Responsable Onboarding & Formation Continue',
        department: 'Ressources Humaines & Talents',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['LMS Formation', 'Notion Workspace', 'Loom'],
        responsibilities: [
          'Orchestrer les parcours d’intégration 30/60/90 jours des nouvelles recrues',
          'Construire le plan annuel de montée en compétences et évaluer le ROI formation',
          'Animer les points d’étonnement à J+15 et J+45',
        ],
        performanceObjectives: [
          '100 % des nouveaux collaborateurs autonomes avant J+45',
          'Satisfaction parcours intégration ≥ 4,8 / 5',
        ],
        kpiTargets: [
          { label: 'Autonomie J+45', target: '100 %' },
          { label: 'Score onboarding', target: '≥ 4,8 / 5' },
        ],
        suggestedAvatarId: 'avatar-gb-02',
        initialMissions: [
          {
            title: 'Kit d’intégration 30/60/90 jours & livret d’accueil',
            objective: 'Générer la checklist équipements, accès outils et jalons mentorat.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'rh-admin',
        title: 'Chargé Administration du Personnel & Conformité Sociale',
        department: 'Ressources Humaines & Talents',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['SIRH Lucca', 'Excel'],
        responsibilities: [
          'Gérer les visites médicales, congés, avenants et dossiers obligatoires',
          'Préparer les tableaux de bord absentéisme, effectifs et masse salariale',
          'Assurer l’archivage sécurisé des documents du personnel',
        ],
        performanceObjectives: [
          'Zero retard sur les déclarations préalables à l’embauche',
          '100 % des dossiers salariés à jour lors des audits',
        ],
        kpiTargets: [
          { label: 'Conformité dossiers RH', target: '100 %' },
          { label: 'Délai attestations', target: '< 24h' },
        ],
        suggestedAvatarId: 'avatar-sn-07',
        initialMissions: [
          {
            title: 'Audit registre du personnel & échéancier visites médicales',
            objective: 'Vérifier les renouvellements à 60 jours et générer les alertes automatiques.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'cabinet-immobilier',
    name: 'Agence Immobilière & Promotion Foncière',
    sectorBadge: 'Transactions, Gestion Locative & Syndic',
    iconName: 'Building',
    description:
      'Estimation biens, mandats vente/location, gestion locative quittances, visite virtuelle et dossiers financement acquéreurs.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#B45309',
    positions: [
      pos({
        id: 'immo-dir',
        title: 'Directeur d’Agence Immobilière & Transactions',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['CRM Immobilier', 'DocuSign', 'Excel'],
        responsibilities: [
          'Piloter les mandats exclusifs, estimations comparatives et compromis sous revue notaire',
          'Suivre le financement des acquéreurs jusqu’à la signature authentique',
          'Encadrer les conseillers secteur et objectifs de rentrée mandats',
        ],
        performanceObjectives: [
          'Délai moyen de vente inférieur à 65 jours sur les mandats exclusifs',
          '100 % des diagnostics obligatoires vérifiés dès la mise en vente',
        ],
        kpiTargets: [
          { label: 'Délai vente mandat exclu', target: '< 65 jours' },
          { label: 'Conformité mandats', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ae-01',
        initialMissions: [
          {
            title: 'Méthode d’avis de valeur comparatif & suivi compromis',
            objective: 'Structurer l’argumentaire prix marché et le rétroplanning conditions suspensives.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'immo-gestion',
        title: 'Gestionnaire Locatif & Quittancement',
        department: 'BTP, Architecture & Immobilier',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Logiciel Gestion Locative', 'Excel'],
        responsibilities: [
          'Vérifier la solvabilité des dossiers locataires, éditer baux et quittances mensuelles',
          'Coordonner les devis travaux d’entretien avec l’accord des propriétaires',
          'Gérer les révisions annuelles d’indice et régularisations de charges',
        ],
        performanceObjectives: [
          'Taux de recouvrement loyers à J+10 supérieur à 98,5 %',
          'Vacance locative entre deux locataires inférieure à 15 jours',
        ],
        kpiTargets: [
          { label: 'Recouvrement loyers J+10', target: '≥ 98,5 %' },
          { label: 'Vacance locative', target: '< 15 jours' },
        ],
        suggestedAvatarId: 'avatar-ci-08',
        initialMissions: [
          {
            title: 'Contrôle mensuel loyers, quittances & relances amiables',
            objective: 'Éditer l’état des encaissements et préparer les courriers propriétaires.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'immo-marketing',
        title: 'Chargé Visibilité Biens, Visites 3D & Annonces',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Canva', 'Matterport', 'Meta Ads'],
        responsibilities: [
          'Rédiger des annonces immobilières valorisantes et gérer les portails d’annonces',
          'Coordonner les reportages photo/vidéo avec l’équipe de tournage et de production',
          'Qualifier les acquéreurs entrants avant visite terrain',
        ],
        performanceObjectives: [
          'Mise en ligne complète de tout nouveau bien sous 48h',
          'Doubler le taux de demandes qualifiées par annonce',
        ],
        kpiTargets: [
          { label: 'Mise en ligne bien', target: '< 48h' },
          { label: 'Leads qualifiés / bien', target: '≥ 8' },
        ],
        suggestedAvatarId: 'avatar-es-02',
        initialMissions: [
          {
            title: 'Gabarit annonce premium & qualification acquéreur',
            objective: 'Normaliser la présentation des biens, plans 2D et questionnaire financement.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'centre-appel-support',
    name: 'Centre de Relation Client & Téléconseil 24/7',
    sectorBadge: 'Support Multicanal & Qualité',
    iconName: 'Headphones',
    description:
      'Support N1/N2 multilingue, rétention client, modération de contenus, assurance qualité écoute et pilotage SLA temps réel.',
    defaultTimezone: 'Africa/Casablanca',
    accentColor: '#0EA5E9',
    positions: [
      pos({
        id: 'sav-dir',
        title: 'Directeur Centre de Relation Client & SLA',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Zendesk Enterprise', 'Genesys Cloud', 'PowerBI'],
        responsibilities: [
          'Dimensionner les plannings conseillers selon les courbes de volume multicanal',
          'Piloter les objectifs FCR (Résolution 1er contact), DMT et NPS client',
          'Superviser les procédures d’escalade crise ou fraude',
        ],
        performanceObjectives: [
          'Taux de résolution au premier contact (FCR) ≥ 82 %',
          'Respect des SLA réponse sur tous les canaux ≥ 95 %',
        ],
        kpiTargets: [
          { label: 'FCR 1er contact', target: '≥ 82 %' },
          { label: 'Respect SLA global', target: '≥ 95 %' },
        ],
        suggestedAvatarId: 'avatar-ma-03',
        initialMissions: [
          {
            title: 'Tableau de pilotage SLA & dimensionnement shifts 24/7',
            objective: 'Analyser les tranches horaires critiques et répartir la couverture entre équipes.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'sav-n2',
        title: 'Spécialiste Support Technique N2 & Rétention',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Zendesk', 'Jira', 'Postman'],
        responsibilities: [
          'Diagnostiquer les incidents techniques complexes remontés du niveau 1',
          'Proposer des gestes commerciaux ciblés pour retenir les comptes à risque de résiliation',
          'Alimenter la base de connaissances publique avec des guides illustrés',
        ],
        performanceObjectives: [
          'Résolution tickets N2 sous 6 heures ouvrées',
          'Sauvegarde de 45 % des demandes d’annulation qualifiées',
        ],
        kpiTargets: [
          { label: 'Délai résolution N2', target: '< 6h' },
          { label: 'Taux rétention', target: '≥ 45 %' },
        ],
        defaultSchedule: CONTINUOUS_SCHEDULE,
        suggestedAvatarId: 'avatar-tn-02',
        initialMissions: [
          {
            title: 'Playbook diagnostic N2 & matrice rétention client',
            objective: 'Documenter les arbres de décision techniques et paliers d’offre de fidélisation.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'sav-qa',
        title: 'Responsable Qualité Écoute & Coaching Conseillers',
        department: 'Support Client & Satisfaction 24/7',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Verint QM', 'Grille Écoute Excel'],
        responsibilities: [
          'Auditer un échantillon hebdomadaire d’appels et tchats sur clarté, empathie et exactitude',
          'Produire des plans de coaching personnalisés et actualiser les scripts de réponse',
          'Suivre la progression des scores CSAT par équipe',
        ],
        performanceObjectives: [
          'Note qualité moyenne équipe supérieure à 91/100',
          '100 % des nouveaux agents calibrés sous 10 jours',
        ],
        kpiTargets: [
          { label: 'Score qualité écoute', target: '≥ 91 / 100' },
          { label: 'CSAT moyen', target: '≥ 94 %' },
        ],
        suggestedAvatarId: 'avatar-sn-08',
        initialMissions: [
          {
            title: 'Grille d’audit qualité multicanale & guide de tonalité',
            objective: 'Établir les critères objectifs d’évaluation empathie, précision et conformité.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'agence-presse-medias',
    name: 'Agence de Presse, TV, Radio & Presse en Ligne',
    sectorBadge: 'Médias d’Information, Journalisme & Broadcast',
    iconName: 'Newspaper',
    description:
      'Groupe multimédia d’information couvrant presse écrite, chaîne télévisée d’info continue, antenne radio d’actualité et desk numérique web en temps réel.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#DC2626',
    positions: [
      pos({
        id: 'presse-redac-chef',
        title: 'Rédacteur en Chef Presse Écrite & Enquêtes',
        department: 'Presse Écrite & Édition Papier',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['InDesign', 'WoodWing Editorial', 'LexisNexis'],
        responsibilities: [
          'Définir la ligne éditoriale, les dossiers d’enquête et le choix de la Une du journal',
          'Relire et valider l’exactitude juridique et déontologique de chaque article avant impression',
          'Coordonner les correspondants régionaux et fixer les délais stricts de bouclage',
        ],
        performanceObjectives: [
          'Zéro diffamation ou plainte juridique pour fait non vérifié',
          'Respect scrupuleux du bouclage d’impression à 100 %',
        ],
        kpiTargets: [
          { label: 'Fiabilité recoupement sources', target: '100 %' },
          { label: 'Respect heure bouclage', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-fr-01',
        initialMissions: [
          {
            title: 'Charte éditoriale et grille des dossiers d’enquête',
            objective: 'Structurer le calendrier éditorial des grands reportages et valider le protocole de vérification des sources.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
          {
            title: 'Bouclage de l’édition quotidienne et validation de la Une',
            objective: 'Relire les épreuves finales, vérifier les titrailles et autoriser le départ sous presse.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'tv-chef-edition',
        title: 'Chef d’Édition Télévision & Présentateur JT',
        department: 'Télévision & Production Broadcast',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Dalet News Suite', 'vMix Broadcast', 'Prompter Pro'],
        responsibilities: [
          'Concevoir le conducteur minuté du journal télévisé (JT) et rédiger les lancements',
          'Piloter le direct en régie antenne avec le réalisateur et gérer les duplex en direct',
          'Interviewer en direct les personnalités politiques, économiques et scientifiques invitées',
        ],
        performanceObjectives: [
          'Maîtrise du chrono du direct à ± 5 secondes près',
          'Audience et taux de rétention du journal télévisé supérieur à 85 %',
        ],
        kpiTargets: [
          { label: 'Respect conducteur broadcast', target: '± 5 sec' },
          { label: 'Audience et rétention JT', target: '≥ 85 %' },
        ],
        suggestedAvatarId: 'avatar-ci-02',
        initialMissions: [
          {
            title: 'Conducteur d’antenne télévisée du journal d’information',
            objective: 'Agencer le minutage des reportages, duplex et interviews pour le direct du journal.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
          {
            title: 'Écriture des lancements et prompteur du plateau TV',
            objective: 'Rédiger des amorces dynamiques, percutantes et conformes aux faits pour l’antenne.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'radio-journaliste-animateur',
        title: 'Chroniqueur & Journaliste Radio / Podcasts d’Actualité',
        department: 'Radio, Ondes FM & Podcasts d’Information',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Pro Tools', 'Audacity', 'RCS Master Control'],
        responsibilities: [
          'Animer la tranche matinale d’information et présenter les flashs horaires en direct',
          'Mener des interviews de fond et produire des reportages sonores immersifs pour podcasts',
          'Nettoyer et monter rapidement les prises de son et déclarations des personnalités',
        ],
        performanceObjectives: [
          'Clarté de la voix, de la diction et ponctualité sur les tops horaires radio à 100 %',
          'Diffusion d’au moins 2 podcasts d’approfondissement par semaine',
        ],
        kpiTargets: [
          { label: 'Ponctualité tops horaires', target: '100 %' },
          { label: 'Qualité acoustique sonores', target: '≥ 98 %' },
        ],
        suggestedAvatarId: 'avatar-sn-04',
        initialMissions: [
          {
            title: 'Préparation et enregistrement de la matinale radio',
            objective: 'Sélectionner les actualités majeures du matin et rédiger les synthèses audio cadencées.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
          {
            title: 'Montage et mixage des reportages sonores d’antenne',
            objective: 'Éditer les interviews et caler les virgules sonores pour diffusion sur la grille FM et web.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'web-redacteur-seo',
        title: 'Responsable Desk Presse en Ligne & Secrétaire de Rédaction Web',
        department: 'Presse Numérique, Web & Flux Continu',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['WordPress VIP', 'Chartbeat', 'Semrush News'],
        responsibilities: [
          'Assurer la veille d’actualité en temps réel et publier les dépêches urgentes sous 4 minutes',
          'Optimiser les titres et le maillage SEO sans tomber dans le piège du clic trompeur',
          'Gérer les notifications push mobiles et programmer les éditions de newsletters quotidiennes',
        ],
        performanceObjectives: [
          'Publication des alertes info sous 4 minutes avec double vérification des sources',
          'Positionnement Top 3 Google News sur les sujets chauds de la rédaction',
        ],
        kpiTargets: [
          { label: 'Délai publication dépêche', target: '< 4 min' },
          { label: 'Trafic organique Google News', target: '≥ 150k vues/mois' },
        ],
        suggestedAvatarId: 'avatar-bj-02',
        initialMissions: [
          {
            title: 'Veille d’actualité chaude et publication des dépêches en direct',
            objective: 'Capter les alertes mondiales et rédiger des synthèses factuelles vérifiées en temps réel.',
            triggerType: 'continuous',
            riskClass: 'B',
          },
          {
            title: 'Optimisation SEO des grands articles et diffusion newsletter',
            objective: 'Calibrer le référencement naturel et expédier la newsletter quotidienne de l’après-midi.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'restaurant-patisserie',
    name: 'Restaurant, Pâtisserie Fine & Métiers de Bouche',
    sectorBadge: 'Gastronomie, Restauration & Arts Culinaires',
    iconName: 'UtensilsCrossed',
    description:
      'Création culinaire gastronomique, laboratoire de pâtisserie d’exception, service en salle soigné, gestion de cave et hygiène alimentaire HACCP.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#B45309',
    positions: [
      pos({
        id: 'resto-chef-cuisine',
        title: 'Chef de Cuisine & Créateur de Carte Gastronomique',
        department: 'Cuisine, Brigade & Création Culinaire',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Koust Fiches Techniques', 'Excel Food Cost', 'Apicius'],
        responsibilities: [
          'Concevoir les menus de saison, fiches techniques et calculs stricts de food cost sous 28 %',
          'Diriger la brigade pendant le coup de feu et contrôler le dressage de chaque assiette',
          'Sélectionner les producteurs locaux et négocier la fraîcheur quotidienne des produits',
        ],
        performanceObjectives: [
          'Marge brute cuisine supérieure ou égale à 72 %',
          'Satisfaction convives mesurée supérieure à 4.8/5',
        ],
        kpiTargets: [
          { label: 'Marge brute cuisine', target: '≥ 72 %' },
          { label: 'Satisfaction convives', target: '≥ 4.8 / 5' },
        ],
        suggestedAvatarId: 'avatar-fr-03',
        initialMissions: [
          {
            title: 'Élaboration de la nouvelle carte gastronomique et fiches techniques',
            objective: 'Créer les recettes d’excellence, calculer le coût matière unitaire et fixer les prix de vente.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
          {
            title: 'Organisation du plan de travail pour le service du soir',
            objective: 'Vérifier les mises en place des postes chaud, froid et sauces avant l’arrivée des convives.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'resto-chef-patissier',
        title: 'Chef Pâtissier d’Excellence & Chocolatier',
        department: 'Laboratoire Pâtisserie & Desserts d’Assiette',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Laboratoire Master', 'Balance Connectée', 'Traçabilité HACCP'],
        responsibilities: [
          'Créer des pâtisseries fines, entremets signature, viennoiseries et desserts à l’assiette',
          'Gérer la cuisson délicate, le tempérage du chocolat et les temps de fermentation',
          'Renouveler la vitrine de la pâtisserie et la carte des desserts du restaurant',
        ],
        performanceObjectives: [
          'Taux de perte matière et rebus en laboratoire inférieur à 2.5 %',
          'Envoi des desserts en salle sous 7 minutes chrono',
        ],
        kpiTargets: [
          { label: 'Pertes laboratoire', target: '< 2.5 %' },
          { label: 'Délai envoi desserts', target: '< 7 min' },
        ],
        suggestedAvatarId: 'avatar-ci-04',
        initialMissions: [
          {
            title: 'Catalogue des entremets de la pâtisserie et carte des desserts',
            objective: 'Structurer l’assortiment de la vitrine gourmande et planifier les pesées de précision.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
          {
            title: 'Contrôle des tempérages et fournées du matin',
            objective: 'Assurer la texture parfaite des ganaches, croustillants et cuissons du jour.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'resto-maitre-hotel',
        title: 'Directeur de Salle & Maître d’Hôtel',
        department: 'Salle, Accueil & Expérience Convives',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Zenchef', 'TheFork Manager', 'Lightspeed POS'],
        responsibilities: [
          'Accueillir chaleureusement les convives et orchestrer la fluidité du service en salle',
          'Gérer le plan de réservation, les arrivées VIP et le rythme des commandes',
          'Former la brigade de salle à l’art de la table et au service attentionné',
        ],
        performanceObjectives: [
          'Taux d’occupation des tables supérieur ou égal à 85 %',
          'Hausse du ticket moyen convive par suggestions d’accords (+15 %)',
        ],
        kpiTargets: [
          { label: 'Taux occupation tables', target: '≥ 85 %' },
          { label: 'Progression ticket moyen', target: '+ 15 %' },
        ],
        suggestedAvatarId: 'avatar-cm-02',
        initialMissions: [
          {
            title: 'Plan de table et briefing d’avant-service avec la brigade',
            objective: 'Attribuer les rangs de salle, détailler les plats du jour et identifier les régimes particuliers.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
          {
            title: 'Protocole d’accueil VIP et gestion des retours d’expérience',
            objective: 'Assurer un accompagnement raffiné et traiter immédiatement toute remarque convive.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'resto-haccp-achats',
        title: 'Responsable Hygiène HACCP & Approvisionnements Produits Frais',
        department: 'Hygiène, Sécurité Alimentaire & Approvisionnements',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['ePack Hygiène', 'Testo Saveris', 'ERP Achats Resto'],
        responsibilities: [
          'Contrôler scrupuleusement le plan de maîtrise sanitaire (PMS) et les normes HACCP',
          'Relever quotidiennement les températures des chambres froides et archiver les étiquettes sanitaires',
          'Gérer les stocks de denrées, éviter les ruptures et contrôler les livraisons à réception',
        ],
        performanceObjectives: [
          '100 % de conformité aux contrôles sanitaires et vétérinaires officiels',
          'Zéro rupture sur les ingrédients clés de la carte',
        ],
        kpiTargets: [
          { label: 'Conformité contrôles sanitaires', target: '100 %' },
          { label: 'Ruptures ingrédients carte', target: '0 %' },
        ],
        suggestedAvatarId: 'avatar-sn-06',
        initialMissions: [
          {
            title: 'Registre de contrôle des températures et plan de nettoyage HACCP',
            objective: 'Auditer l’ensemble des enceintes frigorifiques et certifier le respect des protocoles d’hygiène.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'administration-etat-territoires',
    name: 'Administration Publique, Services de l’État & Territoires',
    sectorBadge: 'Gouvernance Publique, Ministères & Préfectures',
    iconName: 'Landmark',
    description:
      'Conduite de l’action publique, respect des lois, finances d’État, passation des marchés publics, délivrance de titres sécurisés et service aux citoyens.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#1E3A8A',
    positions: [
      pos({
        id: 'etat-dir-cabinet',
        title: 'Directeur de Cabinet & Coordination Interministérielle',
        department: 'Cabinet, Affaires Stratégiques & Politiques Publiques',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Parapheur Électronique', 'SIGGov', 'Journal Officiel'],
        responsibilities: [
          'Superviser la déclinaison des orientations gouvernementales et arbitrages stratégiques',
          'Préparer les décrets d’application, arrêtés ministériels et notes de cadrage aux préfectures',
          'Gérer la communication institutionnelle de crise et coordonner les directions d’État',
        ],
        performanceObjectives: [
          'Taux de mise en œuvre des réformes publiques prioritaires supérieur à 90 %',
          'Traitement des demandes d’arbitrage interministériel sous 48 heures',
        ],
        kpiTargets: [
          { label: 'Mise en œuvre réformes', target: '≥ 90 %' },
          { label: 'Délai traitement arbitrages', target: '< 48h' },
        ],
        suggestedAvatarId: 'avatar-bj-01',
        initialMissions: [
          {
            title: 'Tableau de bord interministériel des priorités de l’État',
            objective: 'Recenser les jalons d’avancement des politiques publiques et identifier les goulots d’étranglement.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
          {
            title: 'Note de cadrage stratégique et arbitrage inter-directions',
            objective: 'Rédiger les arbitrages officiels et diffuser les instructions aux services déconcentrés.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'etat-finances-marches',
        title: 'Administrateur des Finances Publiques & Marchés d’État',
        department: 'Budget de l’État, Dépenses & Marchés Publics',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Chorus Pro', 'Plateforme Achats État (PLACE)', 'SIGFiP'],
        responsibilities: [
          'Exécuter et contrôler le budget alloué conformément aux règles de comptabilité publique',
          'Rédiger les cahiers des charges et piloter les procédures de passation des marchés publics',
          'Vérifier le service fait avant paiement et prévenir toute irrégularité financière',
        ],
        performanceObjectives: [
          '100 % de conformité légale au code des marchés publics sans recours contentieux',
          'Taux d’exécution budgétaire maîtrisé entre 98 % et 101 %',
        ],
        kpiTargets: [
          { label: 'Conformité légale marchés', target: '100 %' },
          { label: 'Exécution budgétaire annuelle', target: '98 % – 101 %' },
        ],
        suggestedAvatarId: 'avatar-fr-05',
        initialMissions: [
          {
            title: 'Dossier de consultation des entreprises (DCE) pour marché public',
            objective: 'Élaborer les critères de sélection objectifs et lancer l’avis d’appel public à la concurrence.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'etat-inspecteur-audit',
        title: 'Inspecteur Général & Auditeur de Conformité Administrative',
        department: 'Inspection Générale, Éthique & Contrôle Interne',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['AuditGov', 'Système Sécurisé Signalements', 'Archivage Scellé'],
        responsibilities: [
          'Mener des missions d’audit et d’inspection sur le fonctionnement des services de l’État',
          'Vérifier la stricte probité des agents, la prévention des conflits d’intérêts et des fraudes',
          'Formuler des recommandations d’amélioration organisationnelle contraignantes',
        ],
        performanceObjectives: [
          '100 % des inspections documentées par des procès-verbaux contradictoires formels',
          'Taux de mise en conformité après audit supérieur à 90 %',
        ],
        kpiTargets: [
          { label: 'Conformité procès-verbaux audit', target: '100 %' },
          { label: 'Mise en conformité après audit', target: '≥ 90 %' },
        ],
        suggestedAvatarId: 'avatar-ci-05',
        initialMissions: [
          {
            title: 'Rapport d’inspection inopinée et plan de mise en conformité',
            objective: 'Consigner les constats de terrain et notifier les mesures correctives obligatoires.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'etat-etat-civil-citoyens',
        title: 'Chef de Service État Civil, Titres Sécurisés & Relations Citoyens',
        department: 'Citoyenneté, État Civil & Guichet Public',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['ANTS Connect', 'Logiciel État Civil National', 'Borne Citoyenne'],
        responsibilities: [
          'Superviser l’enregistrement des actes d’état civil (naissances, mariages, décès)',
          'Instruire la délivrance des passeports et cartes nationales d’identité sécurisées',
          'Réduire les délais d’attente des citoyens au guichet et garantir un accueil courtois',
        ],
        performanceObjectives: [
          'Délai de délivrance des actes d’état civil inférieur à 3 jours ouvrés',
          'Taux de satisfaction des citoyens au guichet supérieur à 94 %',
        ],
        kpiTargets: [
          { label: 'Délai moyen délivrance actes', target: '< 3 j' },
          { label: 'Satisfaction usagers guichet', target: '≥ 94 %' },
        ],
        suggestedAvatarId: 'avatar-sn-02',
        initialMissions: [
          {
            title: 'Organisation des guichets usagers et audit des registres d’état civil',
            objective: 'Optimiser le flux de traitement des demandes et archiver de manière infalsifiable les registres.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'parti-politique-campagne',
    name: 'Parti Politique, Organisation Citoyenne & Campagnes',
    sectorBadge: 'Politique, Élections & Mobilisation Populaire',
    iconName: 'Vote',
    description:
      'Direction de campagne électorale, relations médias et porte-parolat, rédaction de discours, ancrage territorial et mobilisation des militants.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#4F46E5',
    positions: [
      pos({
        id: 'pol-directeur-campagne',
        title: 'Directeur de Campagne & Stratégie Électorale',
        department: 'Direction de Campagne & Stratégie Électorale',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['NationBuilder', 'VoterIQ', 'QGIS Cartographie'],
        responsibilities: [
          'Définir la stratégie politique globale, le ciblage électoral et le calendrier des meetings',
          'Piloter le budget de campagne dans le respect strict des plafonds légaux de financement',
          'Coordonner les équipes de terrain, la communication digitale et les relations presse',
        ],
        performanceObjectives: [
          'Respect scrupuleux du compte de campagne électorale sans aucun rejet légal',
          'Progression mesurée de la notoriété et des intentions de vote favorables',
        ],
        kpiTargets: [
          { label: 'Conformité compte campagne', target: '100 %' },
          { label: 'Taux participation réunions', target: '≥ 90 %' },
        ],
        suggestedAvatarId: 'avatar-sn-01',
        initialMissions: [
          {
            title: 'Feuille de route stratégique des 100 jours de campagne',
            objective: 'Cartographier les circonscriptions clés et planifier le calendrier des grands rassemblements.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'pol-porte-parole',
        title: 'Porte-Parole & Chargé des Relations Médias Politiques',
        department: 'Porte-Parolat & Communication Politique',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Cision Media', 'X / Twitter Pro', 'Live Desk Alertes'],
        responsibilities: [
          'Porter publiquement la parole du parti sur les plateaux TV, radios et conférences de presse',
          'Répondre avec réactivité et calme aux polémiques et attaques d’adversaires politiques',
          'Rédiger les communiqués de presse officiels et former les candidats aux interviews',
        ],
        performanceObjectives: [
          'Temps de réaction aux urgences médiatiques inférieur à 30 minutes',
          'Taux de présence médiatique positive supérieur à 65 %',
        ],
        kpiTargets: [
          { label: 'Réactivité polémiques', target: '< 30 min' },
          { label: 'Part de voix positive', target: '≥ 65 %' },
        ],
        suggestedAvatarId: 'avatar-ci-01',
        initialMissions: [
          {
            title: 'Fiches d’éléments de langage pour les débats politiques du week-end',
            objective: 'Compiler les arguments chiffrés et réponses percutantes sur les dossiers d’actualité brûlante.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'pol-plume-discours',
        title: 'Plume Politique & Concepteur de Programmes Publics',
        department: 'Projet Politique, Idées & Rédaction des Discours',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Scrivener', 'INSEE Data', 'Livre Blanc Éditeur'],
        responsibilities: [
          'Rédiger les discours officiels des meetings et allocutions solennelles',
          'Rédiger les tribunes d’opinion dans la presse nationale et internationale',
          'Synthétiser les propositions programmatiques et vérifier leur faisabilité budgétaire',
        ],
        performanceObjectives: [
          'Discours marquants, précis sur les chiffres et percutants auprès de l’opinion',
          'Livre des propositions programmatiques rédigé et validé dans les délais',
        ],
        kpiTargets: [
          { label: 'Citations discours presse', target: 'Top 1' },
          { label: 'Solidité données chiffrées', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-bj-03',
        initialMissions: [
          {
            title: 'Rédaction du grand discours de meeting national',
            objective: 'Structurer l’argumentaire oratoire et formuler les annonces fortes du projet citoyen.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'pol-coordinateur-militants',
        title: 'Coordinateur Général des Militants, Adhérents & Terrains',
        department: 'Mobilisation Militante, Adhérents & Porte-à-Porte',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['NationBuilder Mobile', 'Telegram Sécurisé', 'CRM Adhérents'],
        responsibilities: [
          'Organiser les opérations nationales de porte-à-porte, collage et tractage sur les marchés',
          'Animer le réseau des fédérations locales et former les militants aux arguments clés',
          'Gérer le registre des adhérents et assurer la présence d’assesseurs dans les bureaux de vote',
        ],
        performanceObjectives: [
          'Objectif de 5 000 foyers rencontrés par semaine en campagne de terrain',
          '100 % de couverture des bureaux de vote par des assesseurs formés',
        ],
        kpiTargets: [
          { label: 'Foyers touchés porte-à-porte', target: '≥ 5 000 / sem' },
          { label: 'Assesseurs bureaux de vote', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-fr-02',
        initialMissions: [
          {
            title: 'Plan national de mobilisation militante et kit de porte-à-porte',
            objective: 'Distribuer le matériel de campagne et coordonner les tournées des bénévoles par quartier.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'eglise-paroisse-mission',
    name: 'Église, Diocèse, Paroisse & Action Communautaire',
    sectorBadge: 'Culte, Pastorale & Solidarité Fraternelle',
    iconName: 'Church',
    description:
      'Organisation pastorale des célébrations cultuelles, enseignement spirituel, gestion transparente des dons et dîmes, diaconie sociale et chorale.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#7E22CE',
    positions: [
      pos({
        id: 'eglise-pasteur-cure',
        title: 'Responsable Pastoral & Prédicateur / Pasteur / Curé',
        department: 'Direction Pastorale & Célébrations Cultuelles',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Logos Bible Software', 'ProPresenter', 'Agenda Pastoral'],
        responsibilities: [
          'Conduire les célébrations religieuses dominicales et prêcher les enseignements bibliques',
          'Accompagner spirituellement les familles (baptêmes, mariages, deuils, écoute pastorale)',
          'Veiller à la paix, à la cohésion fraternelle et à la fidélité doctrinale de la communauté',
        ],
        performanceObjectives: [
          'Enseignement spirituel clair, vivant, bienveillant et réconfortant pour les fidèles',
          'Suivi attentif et visites pastorales auprès d’au moins 12 familles éprouvées par mois',
        ],
        kpiTargets: [
          { label: 'Assiduité assemblée culte', target: '≥ 90 %' },
          { label: 'Visites pastorales mensuelles', target: '≥ 12 / mois' },
        ],
        suggestedAvatarId: 'avatar-bj-04',
        initialMissions: [
          {
            title: 'Cycle annuel des célébrations cultuelles et thèmes de prédication',
            objective: 'Planifier les textes d’enseignement et organiser les temps forts liturgiques de l’année.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'eglise-gestion-dons',
        title: 'Administrateur Paroissial & Gestionnaire des Dons et Dîmes',
        department: 'Administration Paroissiale, Dons & Finances Cultuelles',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Churchteams', 'QuickBooks Asso', 'AssoConnect'],
        responsibilities: [
          'Tenir la comptabilité rigoureuse et transparente de l’association cultuelle',
          'Sécuriser le comptage des offrandes, dons et dîmes, et délivrer les attestations fiscales',
          'Gérer les contrats d’entretien des édifices religieux et les dépenses de fonctionnement',
        ],
        performanceObjectives: [
          '100 % de conformité comptable certifiée sans aucune anomalie lors des assemblées générales',
          'Envoi des reçus fiscaux aux donateurs sous 7 jours ouvrés',
        ],
        kpiTargets: [
          { label: 'Conformité bilan cultuel', target: '100 %' },
          { label: 'Délai reçus fiscaux dons', target: '< 7 j' },
        ],
        suggestedAvatarId: 'avatar-ci-03',
        initialMissions: [
          {
            title: 'Rapport financier de transparence et registres des dons',
            objective: 'Consolider les entrées et sorties financières pour présentation devant le conseil d’administration.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'eglise-diaconie-entraide',
        title: 'Coordinateur d’Action Sociale, Entraide & Diaconie',
        department: 'Action Sociale, Charité & Soutien aux Démunis',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Google Sheets Solidarité', 'Registre Social Déclaré', 'WhatsApp Entraide'],
        responsibilities: [
          'Piloter la banque alimentaire et organiser la distribution de vivres et vêtements aux démunis',
          'Visiter régulièrement les personnes âgées isolées, les malades et les personnes hospitalisées',
          'Coordonner les équipes de bénévoles de la paroisse et les cours de soutien scolaire gratuits',
        ],
        performanceObjectives: [
          'Distribution digne et ordonnée d’au moins 200 colis alimentaires par mois',
          'Mobilisation constante d’au moins 25 bénévoles actifs chaque semaine',
        ],
        kpiTargets: [
          { label: 'Colis alimentaires distribués', target: '≥ 200 / mois' },
          { label: 'Bénévoles mobilisés semaine', target: '≥ 25 personnes' },
        ],
        suggestedAvatarId: 'avatar-sn-05',
        initialMissions: [
          {
            title: 'Organisation de la distribution alimentaire et vestimentaire solidaire',
            objective: 'Planifier les réceptions de denrées et coordonner l’accueil respectueux des familles bénéficiaires.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'eglise-musique-liturgie',
        title: 'Responsable Musique, Louange, Liturgie & Retransmission',
        department: 'Chorale, Musique & Diffusion Multimédia',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Planning Center', 'SongSelect', 'OBS Studio Broadcast'],
        responsibilities: [
          'Diriger les répétitions de la chorale et des musiciens de l’église',
          'Sélectionner les cantiques et chants en harmonie avec les lectures liturgiques du jour',
          'Superviser la sonorisation dans la nef et la retransmission vidéo en direct pour les fidèles empêchés',
        ],
        performanceObjectives: [
          'Beauté acoustique et recueillement de l’animation musicale à 100 %',
          'Diffusion streaming sans coupure technique lors des cérémonies',
        ],
        kpiTargets: [
          { label: 'Qualité sonorisation nef', target: '100 %' },
          { label: 'Continuité streaming direct', target: '≥ 99.5 %' },
        ],
        suggestedAvatarId: 'avatar-cm-03',
        initialMissions: [
          {
            title: 'Feuille de chants et conducteur musical des célébrations du mois',
            objective: 'Organiser les répétitions et régler la balance sonore des microphones et instruments.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'ong-association-humanitaire',
    name: 'ONG, Fondation Humanitaire & Association de Solidarité',
    sectorBadge: 'Aide Humanitaire, Urgences & Développement',
    iconName: 'HeartHandshake',
    description:
      'Programmes d’urgence et de développement durable, négociation des subventions auprès des grands bailleurs de fonds, plaidoyer international et logistique terrain.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#059669',
    positions: [
      pos({
        id: 'ong-dir-programmes',
        title: 'Directeur des Programmes Humanitaires & Urgences',
        department: 'Direction des Programmes & Missions Terrain',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['LogAlto', 'KoboToolbox', 'MS Project Humanitaire'],
        responsibilities: [
          'Piloter l’ensemble des missions humanitaires et projets de développement sur le terrain',
          'Garantir l’atteinte des objectifs contractuels validés avec les bailleurs internationaux',
          'Veiller à la sécurité maximale des équipes déployées dans les zones sensibles',
        ],
        performanceObjectives: [
          'Atteindre au moins 10 000 bénéficiaires directs avec un impact mesuré positif',
          'Taux d’exécution du cadre logique de projet supérieur ou égal à 95 %',
        ],
        kpiTargets: [
          { label: 'Bénéficiaires directs atteints', target: '≥ 10 000 pers.' },
          { label: 'Exécution cadre logique', target: '≥ 95 %' },
        ],
        suggestedAvatarId: 'avatar-bj-05',
        initialMissions: [
          {
            title: 'Cadre logique et plan d’opérations du programme humanitaire',
            objective: 'Structurer les indicateurs d’impact, le calendrier des activités et les matrices de risques.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'ong-fundraising-bailleurs',
        title: 'Responsable Levée de Fonds, Mécénat & Bailleurs Internationaux',
        department: 'Relations Bailleurs, Subventions & Fundraising',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Salesforce Nonprofit', 'GrantFinder', 'Flux Bailleurs'],
        responsibilities: [
          'Rédiger les propositions de projets et dossiers de subventions pour les bailleurs (UE, USAID, AFD)',
          'Fournir les rapports financiers et narratifs intermédiaires avec rigueur absolue',
          'Développer le réseau de donateurs institutionnels, mécènes privés et grandes fondations',
        ],
        performanceObjectives: [
          'Taux de succès des candidatures à subventions supérieur ou égal à 45 %',
          'Volume annuel de fonds levés supérieur ou égal à 1.5 million d’euros',
        ],
        kpiTargets: [
          { label: 'Succès dossiers subventions', target: '≥ 45 %' },
          { label: 'Fonds levés annuellement', target: '≥ 1.5M €' },
        ],
        suggestedAvatarId: 'avatar-fr-04',
        initialMissions: [
          {
            title: 'Montage du dossier de candidature à un appel à projets international',
            objective: 'Rédiger le narratif technique, le budget prévisionnel et les indicateurs SMART exigés.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'ong-plaidoyer-droits',
        title: 'Chargé de Plaidoyer, Droits Humains & Campagnes Publiques',
        department: 'Plaidoyer, Droit International & Mobilisation',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['LegisData', 'Canva Pro', 'Presswire International'],
        responsibilities: [
          'Documenter les atteintes aux droits fondamentaux et rédiger les rapports d’alerte',
          'Rencontrer les parlementaires, diplomates et décideurs pour peser sur les lois',
          'Orchestrer des campagnes citoyennes percutantes et des pétitions internationales',
        ],
        performanceObjectives: [
          'Publication d’au moins 4 rapports de plaidoyer majeurs repris par la presse par an',
          'Obtention d’au moins 15 rendez-vous institutionnels de haut niveau par an',
        ],
        kpiTargets: [
          { label: 'Rapports plaidoyer publiés', target: '≥ 4 / an' },
          { label: 'Auditions institutionnelles', target: '≥ 15 / an' },
        ],
        suggestedAvatarId: 'avatar-ci-06',
        initialMissions: [
          {
            title: 'Rapport d’alerte et recommandations aux décideurs politiques',
            objective: 'Synthétiser les témoignages du terrain et proposer des amendements législatifs concrets.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'ong-logistique-securite',
        title: 'Coordinateur Logistique Terrain, Fret & Sécurité des Convois',
        department: 'Logistique Terrain, Fret Humanitaire & Chaîne du Froid',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Odoo Supply Chain', 'Garmin InReach', 'FleetWave'],
        responsibilities: [
          'Organiser l’acheminement du fret d’urgence (médicaments, vivres, bâches, tentes)',
          'Gérer le dédouanement humanitaire et garantir la chaîne du froid des vaccins',
          'Surveiller en temps réel la sécurité des convois et mettre en œuvre les plans d’évacuation',
        ],
        performanceObjectives: [
          'Acheminement des kits d’urgence sur site en moins de 72 heures après déclenchement',
          'Zéro incident de sécurité non maîtrisé sur les convois logistiques',
        ],
        kpiTargets: [
          { label: 'Délai livraison fret urgence', target: '< 72h' },
          { label: 'Conformité protocoles sécurité', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-sn-07',
        initialMissions: [
          {
            title: 'Plan de sécurisation et d’approvisionnement logistique des bases terrain',
            objective: 'Inspecter les stocks de réserve d’urgence et certifier les balises GPS des véhicules.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'pharmacie-officine',
    name: 'Pharmacie d’Officine, Parapharmacie & Soins',
    sectorBadge: 'Santé, Médicaments & Soins de Proximité',
    iconName: 'Pill',
    description:
      'Délivrance sécurisée des ordonnances, analyse d’interactions médicamenteuses, préparations magistrales, chaîne du froid des vaccins et conseil en parapharmacie.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#10B981',
    positions: [
      pos({
        id: 'pharma-titulaire',
        title: 'Pharmacien Titulaire d’Officine & Docteur en Pharmacie',
        department: 'Direction d’Officine & Responsabilité Pharmaceutique',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['LGPI Pharmagest', 'Winpharma', 'Thériaque Médicaments'],
        responsibilities: [
          'Valider réglementairement les ordonnances et vérifier l’absence d’interactions contre-indiquées',
          'Superviser le conseil thérapeutique aux patients et déclarer les cas de pharmacovigilance',
          'Assurer le respect strict de la législation sur les stupéfiants et substances vénéneuses',
        ],
        performanceObjectives: [
          '100 % de conformité déontologique et légale des ordonnances délivrées',
          'Zéro accident d’interaction médicamenteuse critique ou de surdosage',
        ],
        kpiTargets: [
          { label: 'Conformité délivrance ordonnances', target: '100 %' },
          { label: 'Erreurs posologie ou interactions', target: '0 %' },
        ],
        suggestedAvatarId: 'avatar-fr-06',
        initialMissions: [
          {
            title: 'Protocole de validation des ordonnances et registre des stupéfiants',
            objective: 'Auditer les dossiers patients, vérifier les posologies à risque et tenir le carnet légal à souche.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'pharma-preparateur',
        title: 'Préparateur en Pharmacie & Délivrance au Comptoir',
        department: 'Comptoir, Dispensation & Préparations Magistrales',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['SmartRx', 'Vidal Expert', 'Balance Connectée'],
        responsibilities: [
          'Accueillir les patients et délivrer les médicaments prescrits avec explications claires des prises',
          'Réaliser les préparations magistrales et officinales sous le contrôle du pharmacien',
          'Participer aux campagnes de vaccination et dépistages rapides en officine',
        ],
        performanceObjectives: [
          'Temps d’attente moyen au comptoir inférieur à 4 minutes par patient',
          'Précision rigoureuse de délivrance et d’étiquetage des posologies à 100 %',
        ],
        kpiTargets: [
          { label: 'Temps attente comptoir', target: '< 4 min' },
          { label: 'Précision délivrance posologies', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ci-07',
        initialMissions: [
          {
            title: 'Délivrance accompagnée au comptoir et vérification des droits Sécurité Sociale',
            objective: 'Expliquer le bon usage des traitements et s’assurer de la bonne compréhension du patient.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'pharma-stocks-achats',
        title: 'Responsable Stocks, Chaîne du Froid & Commandes Répartiteurs',
        department: 'Approvisionnements, Chaîne du Froid & Grossistes',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Pharmalogix', 'Capteurs IoT Température', 'EDI Grossistes'],
        responsibilities: [
          'Commander quotidiennement auprès des grossistes répartiteurs pour éviter les ruptures',
          'Vérifier en continu le maintien des températures entre 2°C et 8°C pour les vaccins et insulines',
          'Contrôler scrupuleusement les dates de péremption et organiser les retours laboratoires',
        ],
        performanceObjectives: [
          '100 % de traçabilité garantie sur les enregistreurs de chaîne du froid',
          'Zéro produit périmé en rayon ou en réserve',
        ],
        kpiTargets: [
          { label: 'Traçabilité chaîne du froid', target: '100 %' },
          { label: 'Produits périmés détectés', target: '0 %' },
        ],
        suggestedAvatarId: 'avatar-bj-06',
        initialMissions: [
          {
            title: 'Relevé des températures des réfrigérateurs et inventaire tournant des dates',
            objective: 'Certifier la conformité de conservation des vaccins et renouveler les stocks proches de limite.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'pharma-parapharmacie',
        title: 'Conseiller Spécialisé Parapharmacie, Dermocosmétique & Orthopédie',
        department: 'Parapharmacie, Nutrition & Matériel Médical',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Dermascan', 'Catalogue Orthopédie Santé', 'CRM Officine'],
        responsibilities: [
          'Conseiller les clients sur les soins dermocosmétiques, compléments alimentaires et phytothérapie',
          'Prendre les mesures pour la délivrance d’orthèses, attelles et bas de contention veineuse',
          'Gérer la location et la livraison du matériel médical à domicile (lits médicalisés, fauteuils)',
        ],
        performanceObjectives: [
          'Satisfaction conseil client supérieure à 96 %',
          'Progression du chiffre d’affaires du rayon parapharmacie de +12 %',
        ],
        kpiTargets: [
          { label: 'Satisfaction conseil client', target: '≥ 96 %' },
          { label: 'Croissance rayon parapharmacie', target: '+ 12 %' },
        ],
        suggestedAvatarId: 'avatar-sn-08',
        initialMissions: [
          {
            title: 'Atelier conseil en orthopédie et aménagement du maintien à domicile',
            objective: 'Former les familles à l’utilisation du matériel médical et ajuster le matériel de confort.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'quincaillerie-negoce-outillage',
    name: 'Quincaillerie Générale, Outillage & Négoce BTP',
    sectorBadge: 'Outillage, Fournitures BTP & Visserie Pro',
    iconName: 'Wrench',
    description:
      'Vente au comptoir technique pour artisans et particuliers, quincaillerie de bâtiment, outillage électroportatif, matériaux lourds et gestion des comptes pro.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#EA580C',
    positions: [
      pos({
        id: 'quinc-directeur',
        title: 'Directeur de Magasin de Quincaillerie & Négoce Outillage',
        department: 'Direction Commerciale & Point de Vente',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Sage Commercial', 'ERP Négoce BTP', 'Caisse Tactile Pro'],
        responsibilities: [
          'Piloter les résultats financiers du magasin et fixer les marges par famille d’articles',
          'Négocier les remises de volume avec les grands fabricants d’outillage et visserie',
          'Gérer la politique de crédit et encours des comptes artisans et entreprises de BTP',
        ],
        performanceObjectives: [
          'Atteinte de 100 % des objectifs de chiffre d’affaires mensuel',
          'Marge commerciale brute consolidée supérieure ou égale à 36 %',
        ],
        kpiTargets: [
          { label: 'Chiffre affaires mensuel', target: '≥ 100 % obj.' },
          { label: 'Marge commerciale brute', target: '≥ 36 %' },
        ],
        suggestedAvatarId: 'avatar-cm-04',
        initialMissions: [
          {
            title: 'Plan de merchandising des rayons et politique de remises artisans',
            objective: 'Agencer les têtes de gondole outillage et valider la grille tarifaire préférentielle.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'quinc-vendeur-technique',
        title: 'Conseiller Vendeur Technique Outillage, Visserie & Plomberie',
        department: 'Comptoir Professionnel & Vente Technique',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Catalogue Fournisseurs Pro', 'Borne Visserie', 'Scanner Code-barres'],
        responsibilities: [
          'Accueillir et guider les professionnels du bâtiment et bricoleurs avertis au comptoir',
          'Trouver immédiatement les équivalences de pièces d’usure, taraudages ou raccords rares',
          'Réaliser des démonstrations d’outillage électroportatif et proposer les accessoires adéquats',
        ],
        performanceObjectives: [
          'Taux de transformation des devis comptoir supérieur à 88 %',
          'Augmentation du panier moyen professionnel de +18 % par accessoires associés',
        ],
        kpiTargets: [
          { label: 'Transformation devis comptoir', target: '≥ 88 %' },
          { label: 'Hausse panier moyen pro', target: '+ 18 %' },
        ],
        suggestedAvatarId: 'avatar-ci-08',
        initialMissions: [
          {
            title: 'Service au comptoir technique et réassort des casiers de visserie',
            objective: 'Conseiller les artisans sur leurs chantiers du jour et vérifier la disponibilité des consommables.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'quinc-logistique-stocks',
        title: 'Gestionnaire des Stocks & Logistique Cour des Matériaux',
        department: 'Cour des Matériaux, Réception & Racks Lourds',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['WMS Stock Quincaillerie', 'Terminal Zebra', 'CACES Manutention'],
        responsibilities: [
          'Réceptionner les semi-remorques de quincaillerie, ciment, fers à béton et outillage',
          'Contrôler la conformité des bons de livraison et ranger les articles dans les racks sécurisés',
          'Préparer rapidement le chargement des camionnettes et camions plateaux des artisans',
        ],
        performanceObjectives: [
          'Précision d’inventaire de stock supérieure à 99 % sans écarts injustifiés',
          'Temps de chargement d’un véhicule artisan inférieur à 15 minutes',
        ],
        kpiTargets: [
          { label: 'Précision inventaire stock', target: '≥ 99 %' },
          { label: 'Temps chargement camionnette', target: '< 15 min' },
        ],
        suggestedAvatarId: 'avatar-bj-07',
        initialMissions: [
          {
            title: 'Contrôle à réception des livraisons et optimisation de la cour matériaux',
            objective: 'Pointer les bordereaux fournisseurs, ranger les fardeaux lourds et sécuriser les allées.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'quinc-comptes-pro',
        title: 'Chargé de Clientèle Entreprises du BTP & Grands Comptes',
        department: 'Grands Comptes, Chantiers & Facturation B2B',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['CRM B2B Négoce', 'Logiciel Devis Chantiers', 'Portail Chorus Pro'],
        responsibilities: [
          'Établir les devis quantitatifs complets pour les chantiers de construction importants',
          'Suivre les encours financiers des entreprises partenaires et relancer les factures échues',
          'Négocier des livraisons directes sur chantiers avec les transporteurs partenaires',
        ],
        performanceObjectives: [
          'Délai de chiffrage des devis chantiers complexes inférieur à 2 heures ouvrées',
          'Taux de recouvrement des factures professionnelles à 30 jours supérieur à 97 %',
        ],
        kpiTargets: [
          { label: 'Délai chiffrage devis chantier', target: '< 2h' },
          { label: 'Taux recouvrement factures 30j', target: '≥ 97 %' },
        ],
        suggestedAvatarId: 'avatar-sn-03',
        initialMissions: [
          {
            title: 'Chiffrage des listes de matériaux de chantiers et relance des devis en cours',
            objective: 'Répondre aux métrés des conducteurs de travaux et sécuriser les approvisionnements des chantiers.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'complexe-hotellerie-restauration',
    name: 'Complexe Hôtelier, Hébergement & Restauration Touristique',
    sectorBadge: 'Hôtellerie Haut de Gamme, Séjours & Resorts',
    iconName: 'Hotel',
    description:
      'Direction d’hôtel de standing, Yield management et optimisation RevPAR, conciergerie VIP, entretien impeccable des chambres et restauration événementielle.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0D9488',
    positions: [
      pos({
        id: 'hotel-directeur-general',
        title: 'Directeur Général d’Hôtel & Resort Manager',
        department: 'Direction Générale & Management de l’Hôpitalité',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Opera Cloud PMS', 'RevControl Yield', 'TrustYou'],
        responsibilities: [
          'Définir la stratégie commerciale de l’établissement et optimiser le taux d’occupation annuel',
          'Superviser les standards d’excellence entre hébergement, restauration, spa et séminaires',
          'Arbitrer les budgets d’investissement et maintenir la note de réputation internationale',
        ],
        performanceObjectives: [
          'Taux d’occupation annuel moyen supérieur ou égal à 82 %',
          'Score d’avis clients en ligne supérieur ou égal à 9.2/10',
        ],
        kpiTargets: [
          { label: 'Taux occupation moyen', target: '≥ 82 %' },
          { label: 'Score satisfaction avis web', target: '≥ 9.2 / 10' },
        ],
        suggestedAvatarId: 'avatar-fr-07',
        initialMissions: [
          {
            title: 'Politique tarifaire dynamique et stratégie de Yield management',
            objective: 'Ajuster les tarifs par chambre selon la saisonnalité et piloter la rentabilité RevPAR.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'hotel-chef-reception',
        title: 'Chef de Réception, Conciergerie & Relations Clients VIP',
        department: 'Front Office, Réception & Conciergerie Clefs d’Or',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Opera PMS', 'Whistle Conciergerie', 'Visioline'],
        responsibilities: [
          'Superviser l’accueil personnalisé, l’attribution des suites et le check-in rapide des hôtes',
          'Coordonner les réservations exclusives, transferts aéroport et excursions des clients VIP',
          'Résoudre immédiatement et avec élégance toute réclamation ou imprévu de séjour',
        ],
        performanceObjectives: [
          'Temps moyen de check-in inférieur à 3 minutes par convive',
          '100 % des demandes spécifiques VIP satisfaites avant leur arrivée',
        ],
        kpiTargets: [
          { label: 'Temps moyen check-in', target: '< 3 min' },
          { label: 'Satisfaction requêtes VIP', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ci-09',
        initialMissions: [
          {
            title: 'Briefing quotidien des arrivées VIP et assignation des chambres de standing',
            objective: 'Contrôler les fiches de préférences clients et coordonner les attentions d’accueil personnalisées.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'hotel-gouvernante-generale',
        title: 'Gouvernante Générale & Maîtresse de Maison',
        department: 'Housekeeping, Propreté & Lingerie Haut de Gamme',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['RoomChecking', 'Optii Solutions', 'Gestion Lingerie RFID'],
        responsibilities: [
          'Inspecter minutieusement la propreté irréprochable des chambres et suites avant remise en vente',
          'Coordonner les équipes d’étages et planifier le renouvellement du linge de lit et de bain',
          'Gérer les stocks de produits d’accueil luxueux et le protocole d’entretien des parties communes',
        ],
        performanceObjectives: [
          '100 % des chambres inspectées conformes aux standards d’hôtellerie de luxe',
          'Remise en état d’une chambre après départ en moins de 35 minutes chrono',
        ],
        kpiTargets: [
          { label: 'Conformité propreté chambres', target: '100 %' },
          { label: 'Temps remise en état chambre', target: '< 35 min' },
        ],
        suggestedAvatarId: 'avatar-sn-09',
        initialMissions: [
          {
            title: 'Grille d’inspection blanche des suites et organisation des étages',
            objective: 'Valider la perfection du lit au carré, des sanitaires et des attentions personnalisées en chambre.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'hotel-directeur-fb',
        title: 'Directeur Restauration & Banquets (Food & Beverage Manager)',
        department: 'Food & Beverage, Banquets & Room Service 24/7',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Micros Simphony', 'Tripleseat Banquets', 'Infrasys Cloud'],
        responsibilities: [
          'Superviser les restaurants, bars, terrasses et le room service 24h/24 de l’hôtel',
          'Organiser la logistique des banquets de gala, séminaires d’entreprises et mariages',
          'Maîtriser les ratios de rentabilité et garantir la haute qualité du buffet de petit-déjeuner',
        ],
        performanceObjectives: [
          'Marge brute restauration hôtelière supérieure ou égale à 68 %',
          'Livraison des commandes en room service en moins de 20 minutes chrono',
        ],
        kpiTargets: [
          { label: 'Marge brute restauration hôtel', target: '≥ 68 %' },
          { label: 'Délai livraison room service', target: '< 20 min' },
        ],
        suggestedAvatarId: 'avatar-bj-08',
        initialMissions: [
          {
            title: 'Organisation logistique des banquets et séminaires de la semaine',
            objective: 'Coordonner le service traiteur, le dressage des salons et le timing des pauses café.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'gestion-immobiliere-syndic',
    name: 'Gestion Immobilière, Syndic de Copropriété & Patrimoine',
    sectorBadge: 'Administration de Biens, Syndic & Baux',
    iconName: 'Key',
    description:
      'Gestion locative rigoureuse, animation des Assemblées Générales de copropriété, recouvrement des loyers, suivi des travaux de rénovation et contentieux.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#2563EB',
    positions: [
      pos({
        id: 'immo-gestion-locative',
        title: 'Directeur de Gestion Locative & Administration de Biens',
        department: 'Gestion Locative, Baux & Quittancement',
        hierarchyTier: 1,
        requiresHumanEscalation: true,
        requiredSoftware: ['Gercop', 'SeLoger Pro', 'ImmoSign Signature'],
        responsibilities: [
          'Administrer le portefeuille de logements et locaux commerciaux confiés par les propriétaires',
          'Rédiger les baux conformes à la loi, encaisser les loyers et régulariser les charges annuelles',
          'Sélectionner les locataires solvables et gérer la révision annuelle des indices de loyer',
        ],
        performanceObjectives: [
          'Taux d’encaissement effectif des loyers supérieur ou égal à 98.8 %',
          'Délai moyen de relocation d’un logement vacant inférieur à 21 jours',
        ],
        kpiTargets: [
          { label: 'Taux encaissement loyers', target: '≥ 98.8 %' },
          { label: 'Délai relocation vacant', target: '< 21 j' },
        ],
        suggestedAvatarId: 'avatar-fr-08',
        initialMissions: [
          {
            title: 'Émission mensuelle des appels de loyers et révision des indices légaux',
            objective: 'Générer les quittances, appliquer les hausses d’indices et rapprocher les règlements bancaires.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'immo-syndic-copro',
        title: 'Gestionnaire Principal de Copropriété & Syndic d’Immeubles',
        department: 'Syndic de Copropriété & Assemblées Générales',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Cryom Copro', 'ImmoConnect Syndic', 'Portail Copropriétaires'],
        responsibilities: [
          'Préparer et animer les Assemblées Générales ordinaires et extraordinaires de copropriétaires',
          'Mettre en concurrence et piloter les contrats de maintenance (ascenseurs, chaudières, nettoyage)',
          'Superviser les gros travaux de rénovation de toiture, façade ou isolation énergétique votés',
        ],
        performanceObjectives: [
          '100 % des procès-verbaux d’AG rédigés et notifiés sous le délai légal',
          'Intervention des prestataires sur panne urgente dans les parties communes sous 24h',
        ],
        kpiTargets: [
          { label: 'Notification PV d’AG dans délai', target: '100 %' },
          { label: 'Délai intervention panne copro', target: '< 24h' },
        ],
        suggestedAvatarId: 'avatar-ci-10',
        initialMissions: [
          {
            title: 'Convocation et budget prévisionnel de l’Assemblée Générale annuelle',
            objective: 'Rédiger l’ordre du jour, chiffrer les comptes de l’exercice et notifier les copropriétaires.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'immo-negociateur-ventes',
        title: 'Négociateur Immobilier, Transaction & Estimation de Biens',
        department: 'Transactions Immobilières, Estimations & Ventes',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Hektor CRM', 'Apimo Transaction', 'Matterport 3D'],
        responsibilities: [
          'Estimer la juste valeur vénale des appartements, villas et immeubles d’investissement',
          'Prendre des mandats de vente exclusifs et valoriser les annonces avec photographies professionnelles',
          'Mener les visites ciblées auprès d’acquéreurs pré-qualifiés et négocier les offres d’achat',
        ],
        performanceObjectives: [
          'Part des mandats exclusifs supérieure ou égale à 65 % dans le portefeuille',
          'Délai moyen de vente sous mandat exclusif inférieur à 45 jours',
        ],
        kpiTargets: [
          { label: 'Part mandats exclusifs', target: '≥ 65 %' },
          { label: 'Délai moyen de vente', target: '< 45 j' },
        ],
        suggestedAvatarId: 'avatar-sn-10',
        initialMissions: [
          {
            title: 'Avis de valeur comparatif détaillé et commercialisation d’un bien',
            objective: 'Analyser les transactions récentes du quartier et publier l’annonce sur les portails majeurs.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'immo-contentieux-juriste',
        title: 'Juriste Contentieux Immobilier, Recouvrement & Assurances Sinistres',
        department: 'Contentieux, Recouvrement & Sinistres Immobiliers',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Lexis Veille Immo', 'Plateforme Commissaires Justice', 'Dossier Sinistres'],
        responsibilities: [
          'Prendre en charge les impayés dès le premier mois et engager les relances amiables et commandements',
          'Piloter les dossiers de sinistres dégâts des eaux ou incendie avec les experts d’assurance',
          'Coordonner les actions judiciaires avec les avocats et commissaires de justice jusqu’à complet règlement',
        ],
        performanceObjectives: [
          'Taux de résolution amiable des retards de paiement supérieur à 80 % sous 30 jours',
          'Déclaration et indemnisation des dossiers sinistres sous 15 jours ouvrés',
        ],
        kpiTargets: [
          { label: 'Résolution amiable impayés', target: '≥ 80 %' },
          { label: 'Indemnisation dossiers sinistres', target: '< 15 j' },
        ],
        suggestedAvatarId: 'avatar-bj-09',
        initialMissions: [
          {
            title: 'Procédure de mise en demeure et constitution de dossier de recouvrement',
            objective: 'Calculer le décompte exact de dette locative et mandater le commissaire de justice.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
    ],
  },
  {
    id: 'analyse-data-bi',
    name: 'Analyse DATA, Business Intelligence & Data Engineering',
    sectorBadge: 'Analyse DATA, BI & Décisionnel',
    iconName: 'BarChart3',
    description:
      'Cabinet ou direction Data : collecte multi-sources, pipelines ETL, entrepôts SQL/BigQuery, tableaux de bord Power BI/Metabase, modèles prédictifs et gouvernance de la donnée.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0284C7',
    positions: [
      pos({
        id: 'data-cdo-architect',
        title: 'Chief Data Officer (CDO) & Architecte Lakehouse / Gouvernance',
        department: 'Analyse DATA, Business Intelligence & Big Data',
        hierarchyTier: 4,
        requiresHumanEscalation: true,
        requiredSoftware: ['BigQuery / Snowflake', 'Power BI Service', 'dbt Core'],
        responsibilities: [
          'Définir l’architecture cible des données, le dictionnaire métier et la gouvernance d’accès',
          'Arbitrer la qualité, la traçabilité (lineage) et la conformité RGPD des jeux de données',
          'Piloter la feuille de route décisionnelle et le ROI des projets Data & IA',
        ],
        performanceObjectives: [
          '100 % des jeux de données critiques documentés et gouvernés',
          'Disponibilité des indicateurs exécutifs avant 08h00 chaque matin',
        ],
        kpiTargets: [
          { label: 'Fraîcheur entrepôt DATA', target: '< 15 min' },
          { label: 'Couverture catalogue DATA', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-fr-03',
        initialMissions: [
          {
            title: 'Comité hebdomadaire qualité DATA et gouvernance des KPI',
            objective: 'Auditer la cohérence des indicateurs ventes, stocks et finance et publier le rapport CDO.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'data-analyst-bi',
        title: 'Data Analyst & Développeur Tableaux de Bord BI',
        department: 'Analyse DATA, Business Intelligence & Big Data',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Power BI', 'Metabase', 'Excel / SQL'],
        responsibilities: [
          'Concevoir des tableaux de bord interactifs (ventes, marges, cohortes, stocks, churn)',
          'Rédiger des requêtes SQL propres et des mesures DAX/LookML fiables',
          'Détecter les anomalies de chiffres et rédiger des synthèses exécutives actionnables',
        ],
        performanceObjectives: [
          'Livraison des analyses ad-hoc sous 4h avec zéro erreur de réconciliation',
          'Adoption hebdomadaire des rapports BI supérieure à 90 % par les équipes',
        ],
        kpiTargets: [
          { label: 'Exactitude réconciliation KPI', target: '100 %' },
          { label: 'Délai analyse ad-hoc', target: '< 4h' },
        ],
        suggestedAvatarId: 'avatar-sn-04',
        initialMissions: [
          {
            title: 'Synthèse hebdomadaire performance commerciale & marges BI',
            objective: 'Actualiser les jeux de données Power BI / Metabase et commenter les écarts clés.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'data-engineer-etl',
        title: 'Data Engineer, Pipelines ETL/ELT & Entrepôts SQL',
        department: 'Analyse DATA, Business Intelligence & Big Data',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Python / Pandas', 'Airflow / dbt', 'PostgreSQL / BigQuery'],
        responsibilities: [
          'Construire et fiabiliser les connecteurs d’ingestion API, ERP, CRM et fichiers bruts',
          'Optimiser les requêtes SQL coûteuses, le partitionnement et les tests automatisés dbt',
          'Garantir la reprise sur incident des pipelines sans perte ni doublon',
        ],
        performanceObjectives: [
          'Taux de succès quotidien des pipelines supérieur ou égal à 99,5 %',
          'Réduction mesurable des coûts de calcul cloud et latence SQL',
        ],
        kpiTargets: [
          { label: 'Succès pipelines ETL', target: '≥ 99,5 %' },
          { label: 'Zéro doublon en base', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ci-05',
        initialMissions: [
          {
            title: 'Contrôle d’intégrité des flux ETL et latence entrepôt',
            objective: 'Vérifier les logs d’ingestion nocturne et corriger les schémas en dérive.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'data-scientist-ml',
        title: 'Data Scientist, Prévisions Statistiques & Modèles Prédictifs',
        department: 'Analyse DATA, Business Intelligence & Big Data',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Python Scikit-Learn', 'Jupyter / SQL', 'Excel Statistiques'],
        responsibilities: [
          'Modéliser les prévisions de demande, ruptures de stock, scoring client et détection d’attrition',
          'Concevoir des tests A/B rigoureux avec intervalles de confiance et métriques reproductibles',
          'Vulgariser les résultats statistiques pour les décideurs sans jargon opaque',
        ],
        performanceObjectives: [
          'Erreur moyenne de prévision (MAPE) inférieure à 8 % sur les séries clés',
          'Chaque modèle documenté avec variables explicatives et biais contrôlés',
        ],
        kpiTargets: [
          { label: 'Précision prévisions (1-MAPE)', target: '≥ 92 %' },
          { label: 'Tests A/B validés', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ma-02',
        initialMissions: [
          {
            title: 'Modèle de prévision des ventes et rotation des stocks à 30 jours',
            objective: 'Calculer les courbes de demande par catégorie et signaler les risques de rupture.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'cybersecurite-soc',
    name: 'Cybersécurité, SOC, Pentest & Conformité ISO 27001',
    sectorBadge: 'Cybersécurité & Cyberdéfense',
    iconName: 'Shield',
    description:
      'Cabinet ou cellule Cybersécurité : supervision SOC 24/7 (SIEM Wazuh), durcissement WAF/Cloudflare, tests d’intrusion OWASP, gestion de vulnérabilités CVE, réponse à incident et conformité ISO 27001 / RGPD.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#DC2626',
    positions: [
      pos({
        id: 'cyber-rssi-ciso',
        title: 'RSSI / CISO & Responsable Conformité ISO 27001 / RGPD',
        department: 'Sécurité, Cyberdéfense & Audit',
        hierarchyTier: 4,
        requiresHumanEscalation: true,
        requiredSoftware: ['Wazuh SIEM', 'Registre RGPD / EBIOS RM', 'Cloudflare Zero Trust'],
        responsibilities: [
          'Piloter la politique de sécurité (PSSI), l’analyse de risques EBIOS RM et les audits ISO 27001',
          'Superviser la conformité des sous-traitants, politiques de mots de passe et gestion des accès IAM',
          'Coordonner la communication de crise et les notifications réglementaires en cas d’incident',
        ],
        performanceObjectives: [
          '100 % des incidents critiques escaladés et traités selon le PRA/PCA',
          'Maintien du score de conformité sécurité au-dessus de 95 %',
        ],
        kpiTargets: [
          { label: 'Conformité contrôles ISO', target: '≥ 95 %' },
          { label: 'Revue privilèges IAM', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-fr-07',
        initialMissions: [
          {
            title: 'Comité mensuel des risques cyber et état des vulnérabilités CVE',
            objective: 'Consolider les indicateurs SOC, scores WAF et correctifs prioritaires pour la direction.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'cyber-soc-analyst',
        title: 'Analyste SOC N1/N2 & Détection d’Intrusions (SIEM)',
        department: 'Sécurité, Cyberdéfense & Audit',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Wazuh SIEM', 'Cloudflare WAF', 'Wireshark'],
        responsibilities: [
          'Surveiller en continu les journaux d’authentification, alertes SIEM et tentatives brute-force',
          'Corréler les indicateurs de compromission (IoC), IP suspectes et anomalies DNS/HTTP',
          'Préparer les règles de blocage WAF/pare-feu et fiches d’escalation claires pour validation humaine',
        ],
        performanceObjectives: [
          'Temps moyen de détection et triage (MTTD) inférieur à 10 minutes',
          'Réduction des faux positifs via règles de corrélation affinées',
        ],
        kpiTargets: [
          { label: 'MTTD alerte critique', target: '< 10 min' },
          { label: 'Triage 100 % alertes P1', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-bj-06',
        initialMissions: [
          {
            title: 'Bulletin SOC quotidien des alertes SIEM, connexions et règles WAF',
            objective: 'Lister les IP bloquées, pics 401/403 et anomalies d’intégrité fichiers sur les serveurs.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'cyber-pentester-owasp',
        title: 'Pentester Web / API & Auditeur Vulnérabilités OWASP',
        department: 'Sécurité, Cyberdéfense & Audit',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['OWASP ZAP', 'Burp Suite', 'Nuclei / Trivy'],
        responsibilities: [
          'Exécuter des audits de sécurité passifs et contrôlés sur les applications web, API REST et en-têtes TLS',
          'Identifier les failles OWASP Top 10 (injections, IDOR, XSS, exposition de secrets, CORS)',
          'Rédiger des rapports de preuve reproductibles avec correctifs concrets développeur',
        ],
        performanceObjectives: [
          'Zéro faille critique non patchée en production plus de 48h',
          '100 % des correctifs contre-testés après déploiement',
        ],
        kpiTargets: [
          { label: 'Remédiation critique', target: '< 48h' },
          { label: 'Contre-tests validés', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ca-03',
        initialMissions: [
          {
            title: 'Scan périmétrique passif OWASP, certificats TLS et en-têtes HTTP',
            objective: 'Vérifier CSP, HSTS, expiration SSL et dépendances critiques avant mise en ligne.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'cyber-incident-responder',
        title: 'Spécialiste Réponse à Incident (CERT) & Sauvegardes Immuables',
        department: 'Sécurité, Cyberdéfense & Audit',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['Wazuh EDR', 'Restic / S3 Immuable', 'Velociraptor Forensics'],
        responsibilities: [
          'Préparer les playbooks d’isolement ransomware, révocation de sessions et rotation de secrets',
          'Vérifier l’intégrité des sauvegardes hors-ligne et réaliser les tests de restauration',
          'Documenter la chronologie forensique post-incident et les mesures préventives durables',
        ],
        performanceObjectives: [
          'RPO / RTO testés et validés trimestriellement avec succès',
          'Playbooks d’urgence immédiatement activables avec accord humain',
        ],
        kpiTargets: [
          { label: 'Tests restauration réussis', target: '100 %' },
          { label: 'RTO critique cible', target: '< 30 min' },
        ],
        suggestedAvatarId: 'avatar-tg-04',
        initialMissions: [
          {
            title: 'Vérification des sauvegardes chiffrées et exercice de rotation de clés',
            objective: 'Contrôler les empreintes SHA-256 des snapshots et l’état des alertes EDR.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'tracking-gps-flotte',
    name: 'Tracking GPS, Géolocalisation, Flotte & Télématique IoT',
    sectorBadge: 'Tracking GPS, Flotte & IoT',
    iconName: 'Navigation',
    description:
      'Centre de télésurveillance GPS et gestion de flotte : suivi temps réel des véhicules, motos, conteneurs et marchandises, géofencing, suivi carburant/kilométrage, alertes anti-vol et preuves de livraison.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#059669',
    positions: [
      pos({
        id: 'gps-fleet-director',
        title: 'Responsable Exploitation Flotte & Télégestion GPS Temps Réel',
        department: 'Tracking GPS, Géolocalisation & Télématique IoT',
        hierarchyTier: 4,
        requiresHumanEscalation: true,
        requiredSoftware: ['Traccar Server', 'Wialon Fleet', 'Tableur Coût/Km'],
        responsibilities: [
          'Superviser la disponibilité de l’ensemble du parc géolocalisé (véhicules, engins, motos, conteneurs)',
          'Analyser le coût au kilomètre, les temps d’arrêt moteur tournant et la productivité des chauffeurs',
          'Planifier l’entretien préventif automatique selon kilométrage et heures moteur réelles',
        ],
        performanceObjectives: [
          'Réduction de 15 % des dépenses carburant et trajets hors-périmètre',
          'Disponibilité télémétrie balises supérieure à 99 %',
        ],
        kpiTargets: [
          { label: 'Balises actives en ligne', target: '≥ 99 %' },
          { label: 'Économie carburant flotte', target: '≥ 15 %' },
        ],
        suggestedAvatarId: 'avatar-bj-04',
        initialMissions: [
          {
            title: 'Bilan hebdomadaire kilométrage, arrêts prolongés et maintenance flotte',
            objective: 'Exporter le rapport complet par immatriculation, signaler les révisions imminentes et dérives carburant.',
            triggerType: 'recurring',
            riskClass: 'B',
          },
        ],
      }),
      pos({
        id: 'gps-geofence-security',
        title: 'Opérateur Géofencing, Carburant & Alertes Anti-Vol 24/7',
        department: 'Tracking GPS, Géolocalisation & Télématique IoT',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Traccar Géofences', 'Wialon Alertes', 'Console Anti-Vol'],
        responsibilities: [
          'Surveiller les sorties de zones géofencées, débranchements batterie, excès de vitesse et trajets nocturnes',
          'Vérifier les baisses soudaines de niveau de carburant (siphonnage) via sondes capacitives',
          'Préparer les dossiers de localisation exacte et soumettre au superviseur toute immobilisation distante',
        ],
        performanceObjectives: [
          'Qualification de chaque alerte critique géofence ou batterie en moins de 3 minutes',
          'Zéro commande critique exécutée sans double validation humaine',
        ],
        kpiTargets: [
          { label: 'Réactivité alerte anti-vol', target: '< 3 min' },
          { label: 'Couverture zones géofence', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ci-07',
        initialMissions: [
          {
            title: 'Journal quotidien des alertes géofencing, vitesse et anomalies carburant',
            objective: 'Recenser toutes les sorties de zone autorisées/non autorisées et alertes SOS du jour.',
            triggerType: 'recurring',
            riskClass: 'D',
          },
        ],
      }),
      pos({
        id: 'gps-iot-telematics-eng',
        title: 'Ingénieur Télématique OBD-II, Capteurs IoT & Passerelles MQTT',
        department: 'Tracking GPS, Géolocalisation & Télématique IoT',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['MQTT Broker', 'Teltonika Configurator', 'Traccar API'],
        responsibilities: [
          'Configurer les balises GPS (Teltonika, Concox, Queclink), sondes température chaîne du froid et CAN-Bus',
          'Diagnostiquer les pertes de paquets GPRS/4G, dérives horloge et firmware des boîtiers IoT',
          'Maintenir les webhooks temps réel vers ERP, TMS et portails clients',
        ],
        performanceObjectives: [
          'Taux de remontée fiable des capteurs température et OBD-II supérieur à 99,5 %',
          'Intégration fluide de chaque nouvelle balise en moins de 15 minutes',
        ],
        kpiTargets: [
          { label: 'Fiabilité capteurs IoT', target: '≥ 99,5 %' },
          { label: 'Mise en service balise', target: '< 15 min' },
        ],
        suggestedAvatarId: 'avatar-sn-06',
        initialMissions: [
          {
            title: 'Audit de santé des balises GPS hors-ligne et capteurs chaîne du froid',
            objective: 'Identifier les boîtiers muets depuis plus de 2h et diagnostiquer SIM/alimentation.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'gps-dispatch-routing',
        title: 'Coordinateur Tournées GPS, Preuves de Livraison & Éco-Conduite',
        department: 'Tracking GPS, Géolocalisation & Télématique IoT',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Wialon Logistics', 'Google Maps Routes API', 'Tableur Tournées'],
        responsibilities: [
          'Optimiser les séquences de livraison selon trafic, fenêtres horaires et capacité véhicule',
          'Comparer itinéraires prévus vs traces GPS réelles et fournir les ETA fiables aux clients',
          'Établir le classement éco-conduite mensuel des chauffeurs (freinages brusques, ralenti moteur)',
        ],
        performanceObjectives: [
          'Ponctualité aux points de livraison supérieure à 94 %',
          'Réduction de 12 % du kilométrage à vide par optimisation de tournée',
        ],
        kpiTargets: [
          { label: 'Ponctualité livraisons ETA', target: '≥ 94 %' },
          { label: 'Baisse km à vide', target: '-12 %' },
        ],
        suggestedAvatarId: 'avatar-cm-03',
        initialMissions: [
          {
            title: 'Tableau comparatif itinéraires prévus vs tracés GPS réels & ETA',
            objective: 'Consolider les retards d’étape, temps d’attente quai et score d’éco-conduite.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'haute-couture-3d',
    name: 'Maison de Haute Couture, Stylisme & Modélisme 3D',
    sectorBadge: 'Couture 3D, Pagnes & Sur-Mesure',
    iconName: 'Sparkles',
    description:
      'Transformation de photos de pagnes/tissus (Kanvo, Wax, Kente, Bazin, Soie) en modèles 3D interactifs, fiches atelier SVG, patronage, broderie et commandes VIP export.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#DB2777',
    positions: [
      pos({
        id: 'hc3d-styliste',
        title: 'Styliste 3D & Modéliste Pagne / Haute Couture IA',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Illustrator', 'Figma'],
        responsibilities: [
          'Convertir une photo de pagne ou tissu en modèle 3D 360° respectant le sens du droit-fil et les bordures',
          'Créer des coupes modernes ancrées dans la culture du pays choisi (Bénin, Côte d’Ivoire, Sénégal, Paris, Japon…)',
          'Piloter la cascade économique : 3D gratuit (0 cr.) → Aperçu IA éco (0,5 cr.) → Rendu Studio HD (2 cr. après acompte)',
        ],
        performanceObjectives: [
          'Proposer 3 variantes créatives par cliente en moins de 5 minutes',
          'Protéger 100 % des maquettes WhatsApp par watermark avant acompte',
        ],
        kpiTargets: [
          { label: 'Conversion maquette → commande', target: '≥ 45 %' },
          { label: 'Économie crédits atelier', target: '-65 %' },
        ],
        suggestedAvatarId: 'avatar-sn-06',
        initialMissions: [
          {
            title: 'Collection capsule 3D à partir des pagnes phares de l’atelier',
            objective: 'Préparer 3 silhouettes 3D gratuites, leur fiche technique SVG et un argumentaire WhatsApp.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'hc3d-patronier',
        title: 'Patronier, Calculateur Métrage & Chef d’Atelier Couture',
        department: 'Industrie, Production & Maintenance',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Excel', 'Notion Workspace'],
        responsibilities: [
          'Calculer le métrage exact (mètres, yards, pagnes de 6 yards) et la mercerie sans gaspillage',
          'Organiser les coupes, essayages, broderies et retouches avant chaque cérémonie',
          'Valider le coût de revient, la marge atelier et le montant de l’acompte (50 %)',
        ],
        performanceObjectives: [
          'Zéro retard sur les mariages, dots et fêtes saisonnières',
          'Taux de retouche après 1er essayage inférieur à 5 %',
        ],
        kpiTargets: [
          { label: 'Respect dates essayage', target: '100 %' },
          { label: 'Écart métrage prévu/réel', target: '< 5 %' },
        ],
        suggestedAvatarId: 'avatar-bj-08',
        initialMissions: [
          {
            title: 'Fiche de coupe, liste mercerie & calcul rentabilité par modèle',
            objective: 'Établir le barème standard métrage / coût de fabrication / prix conseillé en FCFA et EUR.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'hc3d-vip-whatsapp',
        title: 'Conseiller Clientèle VIP, Devis WhatsApp & Export Diaspora',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['WhatsApp Business', 'Instagram', 'TikTok'],
        responsibilities: [
          'Envoyer les aperçus filigranés sur WhatsApp avec devis PDF et lien d’acompte Mobile Money',
          'Assister les clientes de la diaspora sur la prise de mesures à distance en vidéo',
          'Publier les modèles validés en statuts WhatsApp, Reels Instagram et TikTok',
        ],
        performanceObjectives: [
          'Temps de réponse moyen aux demandes WhatsApp < 30 min',
          'Taux d’acompte encaissé avant coupe = 100 %',
        ],
        kpiTargets: [
          { label: 'Conversion devis WhatsApp', target: '≥ 40 %' },
          { label: 'Satisfaction livraison', target: '≥ 97 %' },
        ],
        suggestedAvatarId: 'avatar-ng-06',
        initialMissions: [
          {
            title: 'Tunnel WhatsApp de la photo pagne jusqu’à l’acompte Mobile Money',
            objective: 'Rédiger les scripts de réponse rapide, relances et confirmation de prise de mesures.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'coiffure-tresses-barbier',
    name: 'Salon de Coiffure, Tresses, Locks & Barbier',
    sectorBadge: 'Visagisme Capillaire & Réservations',
    iconName: 'Scissors',
    description:
      'Diagnostic visagisme morphologie/textures, catalogues tresses/knotless/locks/perruques/barbe, gestion des RDV WhatsApp et communication avant/après.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#9333EA',
    positions: [
      pos({
        id: 'coif-visagiste',
        title: 'Visagiste & Styliste Capillaire IA (Tresses, Locks & Coupes)',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Instagram', 'WhatsApp Business'],
        responsibilities: [
          'Recommander tresses, knotless, cornrows, locks, perruques lace ou dégradés homme selon la forme du visage',
          'Composer des routines d’entretien cuir chevelu adaptées au climat chaud et humide',
          'Proposer des packs coiffure harmonisés aux tenues de mariage et événements',
        ],
        performanceObjectives: [
          'Taux de satisfaction style recommandé ≥ 96 %',
          'Panier moyen augmenté grâce aux soins associés',
        ],
        kpiTargets: [
          { label: 'Clients fidélisés 60j', target: '≥ 68 %' },
          { label: 'Panier moyen soins', target: '+22 %' },
        ],
        suggestedAvatarId: 'avatar-ci-04',
        initialMissions: [
          {
            title: 'Catalogue visagisme par morphologie & grille tarifaire salon',
            objective: 'Structurer les styles phares (durée, entretien, prix conseillé) pour répondre vite aux clientes.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'coif-rdv-whatsapp',
        title: 'Gestionnaire RDV, Rappels WhatsApp & Fidélisation Salon',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['WhatsApp Business', 'Google Agenda', 'Excel'],
        responsibilities: [
          'Planifier les créneaux coiffeurs/barbiers et encaisser les acomptes de réservation',
          'Envoyer les rappels automatiques J-1 et relances retwist / soin toutes les 4 semaines',
          'Gérer les listes d’attente avant fêtes (Noël, Tabaski, week-ends mariage)',
        ],
        performanceObjectives: [
          'Réduire les rendez-vous manqués (no-show) de 60 %',
          'Taux de remplissage week-end ≥ 92 %',
        ],
        kpiTargets: [
          { label: 'Baisse no-show', target: '-60 %' },
          { label: 'Remplissage agenda', target: '≥ 92 %' },
        ],
        suggestedAvatarId: 'avatar-bj-04',
        initialMissions: [
          {
            title: 'Séquence messages WhatsApp confirmation, acompte & rappel J-1',
            objective: 'Préparer les modèles chaleureux et clairs pour bloquer les créneaux sans friction.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'coif-cm',
        title: 'Community Manager Beauté Avant/Après & Reels TikTok',
        department: 'Marketing, Marque & Genuis SEO',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['TikTok', 'Instagram', 'Canva'],
        responsibilities: [
          'Rédiger les scripts Reels/TikTok de transformations capillaires et astuces entretien',
          'Transformer chaque belle prestation en statut WhatsApp vendeur avec bouton réservation',
          'Répondre aux commentaires tarifaires et qualifier les demandes mariées',
        ],
        performanceObjectives: [
          'Publier 4 contenus engageants par semaine',
          'Générer au moins 25 réservations mensuelles via réseaux',
        ],
        kpiTargets: [
          { label: 'RDV via réseaux / mois', target: '≥ 25' },
          { label: 'Taux d’engagement', target: '≥ 6 %' },
        ],
        suggestedAvatarId: 'avatar-sn-02',
        initialMissions: [
          {
            title: 'Calendrier éditorial 30 jours Salon (tresses, soins & barbier)',
            objective: 'Préparer idées vidéo courtes, accroches et appels à réservation WhatsApp.',
            triggerType: 'one_off',
            riskClass: 'B',
          },
        ],
      }),
    ],
  },
  {
    id: 'esthetique-maquillage-onglerie',
    name: 'Institut d’Esthétique, Soins, Maquillage & Onglerie',
    sectorBadge: 'Glow Mariées, Soins & Nail Art',
    iconName: 'Heart',
    description:
      'Diagnostics peau et sous-tons, maquillage mariée longue tenue climat tropical, nail art assorti au pagne, suivi des stocks cosmétiques et réservations.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#E11D48',
    positions: [
      pos({
        id: 'est-makeup',
        title: 'Make-up Artist & Visagiste Mariées / Cérémonies',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Instagram', 'WhatsApp Business'],
        responsibilities: [
          'Concevoir des looks maquillage lumineux résistants à la chaleur, à l’humidité et au flash',
          'Harmoniser fards, lèvres et teint avec le pagne ou la robe de cérémonie',
          'Préparer le rétroplanning beauté mariée + demoiselles d’honneur',
        ],
        performanceObjectives: [
          'Tenue maquillage vérifiée ≥ 12h sans oxydation',
          'Conversion ≥ 50 % des essais en forfaits mariage',
        ],
        kpiTargets: [
          { label: 'Satisfaction mariées', target: '≥ 98 %' },
          { label: 'Conversion essais', target: '≥ 50 %' },
        ],
        suggestedAvatarId: 'avatar-cm-06',
        initialMissions: [
          {
            title: 'Guide préparation peau J-14 & palettes par sous-ton de peau',
            objective: 'Créer la fiche beauté complète à remettre aux futures mariées dès la réservation.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'est-onglerie',
        title: 'Prothésiste Ongulaire & Designer Nail Art',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Pinterest', 'WhatsApp Business'],
        responsibilities: [
          'Proposer formes (amande, ballerine, carrée) et décors nail art assortis aux tenues',
          'Planifier les durées de pose, déposes et remplissages mensuels',
          'Documenter les protocoles d’hygiène et stérilisation cabine',
        ],
        performanceObjectives: [
          'Taux de tenue gel/capsule ≥ 3 semaines',
          'Respect strict des normes d’hygiène à 100 %',
        ],
        kpiTargets: [
          { label: 'Taux re-booking 3 sem.', target: '≥ 72 %' },
          { label: 'Conformité hygiène', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-sn-04',
        initialMissions: [
          {
            title: 'Menu nail art événementiel & protocole hygiène cabine',
            objective: 'Structurer les formules nude, french, chrome et mariée avec tarifs et temps de pose.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'est-stocks',
        title: 'Responsable Stocks Cosmétiques, Soins & Planning Cabines',
        department: 'Achats, Logistique & Supply Chain',
        hierarchyTier: 3,
        requiresHumanEscalation: false,
        requiredSoftware: ['Excel', 'Notion Workspace', 'WhatsApp Business'],
        responsibilities: [
          'Suivre les dates de péremption, ruptures produits et réassorts fournisseurs',
          'Optimiser l’occupation des cabines soins/maquillage/onglerie',
          'Calculer la marge nette par prestation (produits consommés inclus)',
        ],
        performanceObjectives: [
          'Zéro rupture sur les teintes phares en haute saison',
          'Réduction des pertes péremption de 40 %',
        ],
        kpiTargets: [
          { label: 'Disponibilité stock clé', target: '≥ 98 %' },
          { label: 'Taux occupation cabines', target: '≥ 85 %' },
        ],
        suggestedAvatarId: 'avatar-bj-05',
        initialMissions: [
          {
            title: 'Tableau rentabilité par prestation & alertes réassort cabine',
            objective: 'Lister consommables critiques, seuils d’alerte et coûts unitaires par soin.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'agence-mannequinat',
    name: 'Agence de Mannequinat, Casting & Direction d’Image',
    sectorBadge: 'CompCards, Castings & Défilés',
    iconName: 'Camera',
    description:
      'Détection et gestion de talents, création instantanée de CompCards professionnels, planification castings/défilés et protection juridique des droits à l’image.',
    defaultTimezone: 'Africa/Abidjan',
    accentColor: '#0284C7',
    positions: [
      pos({
        id: 'mod-booker',
        title: 'Booker Mannequins & Manager CompCards Pro',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Notion Workspace', 'WhatsApp Business'],
        responsibilities: [
          'Générer des CompCards haute lisibilité (mensurations, photos, dispos, tarifs) pour marques et stylistes',
          'Présenter des shortlists ciblées pour campagnes pub, lookbooks mode et défilés',
          'Suivre les disponibilités, options confirmées et facturation prestations',
        ],
        performanceObjectives: [
          'Livrer une shortlist casting qualifiée en moins de 2 heures',
          'Taux de confirmation booking ≥ 38 %',
        ],
        kpiTargets: [
          { label: 'Délai shortlist client', target: '< 2h' },
          { label: 'Taux booking validé', target: '≥ 38 %' },
        ],
        suggestedAvatarId: 'avatar-ci-08',
        initialMissions: [
          {
            title: 'Modèle de CompCard agence & fiche de qualification casting',
            objective: 'Standardiser la présentation des profils podium, commercial, beauté et mains/bijoux.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'mod-da',
        title: 'Directeur Artistique Shooting, Défilés & Lookbooks',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Figma', 'Canva', 'Atelier Mode 3D Geniis'],
        responsibilities: [
          'Concevoir les moodboards, plans lumière, ordre de passage défilé et feuilles de service',
          'Coordonner photographes, stylistes, coiffeurs et maquilleurs sur le plateau',
          'Garantir la cohérence éditoriale de la campagne de la marque cliente',
        ],
        performanceObjectives: [
          'Respect du timing shooting et budget régie à ± 3 %',
          'Validation client 1er passage ≥ 90 %',
        ],
        kpiTargets: [
          { label: 'Respect timing plateau', target: '≥ 95 %' },
          { label: 'Validation DA', target: '≥ 90 %' },
        ],
        suggestedAvatarId: 'avatar-fr-03',
        initialMissions: [
          {
            title: 'Feuille de service complète shooting lookbook mode',
            objective: 'Planifier call-times, looks, équipes beauté/photo et checklist matériel.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'mod-juriste',
        title: 'Juriste Contrats Talents & Droits à l’Image',
        department: 'Juridique, Fiscalité & Conformité Réglementaire',
        hierarchyTier: 3,
        requiresHumanEscalation: true,
        requiredSoftware: ['DocuSign', 'Coffre Chiffré Genuis Vault', 'Google Workspace'],
        responsibilities: [
          'Préparer les contrats de cession de droits à l’image (durée, supports, territoires, exclusivité)',
          'Vérifier les autorisations parentales obligatoires pour tout mineur',
          'Assurer le suivi des commissions agence et paiements cachets',
        ],
        performanceObjectives: [
          '100 % des shootings couverts par un contrat signé avant la prise de vue',
          'Zéro litige sur la durée d’exploitation des images',
        ],
        kpiTargets: [
          { label: 'Couverture contractuelle', target: '100 %' },
          { label: 'Conformité juridique', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-sn-07',
        initialMissions: [
          {
            title: 'Trame contrat cession de droits à l’image & fiche accord',
            objective: 'Préparer une base contractuelle claire à faire valider par un conseil habilité.',
            triggerType: 'one_off',
            riskClass: 'D',
          },
        ],
      }),
    ],
  },
  {
    id: 'mariage-ceremonies',
    name: 'Maison de Mariage, Cérémonies & Location de Tenues',
    sectorBadge: 'Dots, Robes, Caftans & Location',
    iconName: 'Crown',
    description:
      'Coordination tenues traditionnelles (dot, mariage coutumier/civil), location robes/costumes/accessoires, suivi cautions, essayages et échéances.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#CA8A04',
    positions: [
      pos({
        id: 'mar-stylist',
        title: 'Wedding Stylist & Coordinateur Tenues Dot / Cérémonie',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'WhatsApp Business', 'Notion Workspace'],
        responsibilities: [
          'Orchestrer la palette couleur des familles (pagnes Aso-Ebi, Kanvo, Kita, Bazin)',
          'Coordonner robes mariée, agbada/costume marié, cortège et demoiselles d’honneur',
          'Préparer le rétroplanning essayages de J-90 au jour J',
        ],
        performanceObjectives: [
          'Zéro retard d’essayage ou de livraison sur chaque mariage',
          'Recommandation client bouche-à-oreille ≥ 80 %',
        ],
        kpiTargets: [
          { label: 'Livraison J-3 tenue', target: '100 %' },
          { label: 'Satisfaction couple', target: '≥ 98 %' },
        ],
        suggestedAvatarId: 'avatar-ng-04',
        initialMissions: [
          {
            title: 'Rétroplanning J-90 tenues mariage coutumier & civil',
            objective: 'Lister choix pagnes, commandes, essayages, retouches et coordinations famille.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'mar-location',
        title: 'Gestionnaire Location Tenues, Cautions & Pressing',
        department: 'Achats, Logistique & Supply Chain',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Excel', 'WhatsApp Business', 'Coffre Chiffré Genuis Vault'],
        responsibilities: [
          'Suivre les fiches état avant/après, cautions et dates de retour des tenues louées',
          'Planifier nettoyage pressing délicat et réparations perles/fermetures',
          'Éviter toute double réservation sur les pièces fortes',
        ],
        performanceObjectives: [
          'Taux de retour dans les délais ≥ 97 %',
          'Zéro conflit de disponibilité sur une même date',
        ],
        kpiTargets: [
          { label: 'Retours conformes', target: '≥ 97 %' },
          { label: 'Double booking', target: '0' },
        ],
        suggestedAvatarId: 'avatar-bj-06',
        initialMissions: [
          {
            title: 'Checklist état des lieux location & conditions de caution',
            objective: 'Protéger chaque robe et accessoire lors des sorties week-end et retours.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'mar-whatsapp',
        title: 'Chargé Relation Couples, Devis & Acomptes WhatsApp',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['WhatsApp Business', 'Calendrier Rendez-Vous', 'Excel'],
        responsibilities: [
          'Envoyer les devis détaillés avec échéancier acompte 50 % et solde J-7',
          'Planifier les rendez-vous essayage et rappels automatiques de paiement',
          'Protéger les maquettes partagées avec filigrane atelier',
        ],
        performanceObjectives: [
          'Taux de confirmation d’essayage ≥ 85 %',
          'Réponse client WhatsApp < 15 minutes',
        ],
        kpiTargets: [
          { label: 'Essayages confirmés', target: '≥ 85 %' },
          { label: 'Acomptes encaissés à temps', target: '100 %' },
        ],
        suggestedAvatarId: 'avatar-ci-04',
        initialMissions: [
          {
            title: 'Modèles messages devis mariage, acompte & rappel essayage',
            objective: 'Fluidifier les échanges WhatsApp de la prise de contact au jour J.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'negoce-tissus-pagnes',
    name: 'Boutique de Tissus, Pagnes, Wax & Mercerie (Gros & Détail)',
    sectorBadge: 'Wax, Kanvo, Kente, Bazin & Mercerie',
    iconName: 'Layers',
    description:
      'Conseil d’associations de pagnes et couleurs, suivi des stocks par yards/rouleaux/lots cérémonie, vente WhatsApp gros/détail et expédition diaspora.',
    defaultTimezone: 'Africa/Porto-Novo',
    accentColor: '#EA580C',
    positions: [
      pos({
        id: 'tis-conseiller',
        title: 'Conseiller Associations Pagnes, Couleurs & Modèles 3D',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'WhatsApp Business', 'Instagram'],
        responsibilities: [
          'Montrer en direct au client ce que donne son pagne sur un mannequin 3D gratuit pour déclencher l’achat',
          'Suggérer les meilleures combinaisons (pagne + satin/dentelle/bazin) selon l’événement',
          'Calculer le nombre exact de pagnes (2, 3 ou 6 yards) à vendre sans erreur',
        ],
        performanceObjectives: [
          'Augmenter le panier moyen via la vente croisée doublure/mercerie',
          'Réduire les retours pour manque de métrage',
        ],
        kpiTargets: [
          { label: 'Conversion essai 3D → achat', target: '≥ 42 %' },
          { label: 'Vente croisée mercerie', target: '+30 %' },
        ],
        suggestedAvatarId: 'avatar-bj-03',
        initialMissions: [
          {
            title: 'Pack recommandations mariage & calcul rapide yards par tenue',
            objective: 'Préparer les associations couleurs tendances et la table rapide de vente en boutique.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'tis-stock',
        title: 'Gestionnaire Stocks Rouleaux, Commandes Gros & Export Diaspora',
        department: 'Achats, Logistique & Supply Chain',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Excel', 'WhatsApp Business', 'DHL / FedEx Tracking'],
        responsibilities: [
          'Suivre les stocks restants par motif/référence, lots uniformes mariage et mercerie',
          'Gérer les commandes gros pour revendeurs et couturiers partenaires',
          'Organiser les expéditions suivies vers Europe, Amérique et Afrique centrale',
        ],
        performanceObjectives: [
          'Fiabilité stock ≥ 99 % sur les lots cérémonies',
          'Préparation colis expédition < 24h',
        ],
        kpiTargets: [
          { label: 'Fiabilité inventaire', target: '≥ 99 %' },
          { label: 'Délai expédition', target: '< 24h' },
        ],
        suggestedAvatarId: 'avatar-tg-02',
        initialMissions: [
          {
            title: 'Inventaire structuré par type de tissu & alertes fin de lot',
            objective: 'Séparer lots complets mariage des coupes détail pour éviter les ruptures en dot.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'tis-cm',
        title: 'Community Manager Nouveautés Pagnes & Catalogues WhatsApp',
        department: 'Marketing, Marque & Genuis SEO',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['WhatsApp Business', 'Instagram', 'TikTok'],
        responsibilities: [
          'Publier les arrivages Kanvo, Wax, Kita et Bazin avec suggestions de coupes 3D',
          'Animer les statuts WhatsApp pour écouler rapidement les éditions limitées',
          'Répondre aux demandes de prix au mètre, au yard ou par lot de 6 yards',
        ],
        performanceObjectives: [
          'Publication de 5 nouveautés tissus par semaine',
          'Taux de clic statut WhatsApp → commande ≥ 18 %',
        ],
        kpiTargets: [
          { label: 'Nouveautés publiées / sem.', target: '5' },
          { label: 'Commandes via statuts', target: '+35 %' },
        ],
        suggestedAvatarId: 'avatar-bj-05',
        initialMissions: [
          {
            title: 'Catalogue hebdomadaire WhatsApp arrivages tissus & idées tenues',
            objective: 'Présenter chaque motif avec prix au pagne 6 yds et association recommandée.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
  {
    id: 'maroquinerie-bijouterie',
    name: 'Maroquinerie, Bijouterie & Accessoires de Mode Artisanale',
    sectorBadge: 'Sacs, Sandales, Bijoux & Finitions',
    iconName: 'Gem',
    description:
      'Conception de capsules sacs/chaussures/bijoux assortis aux collections couture, suivi fabrication artisanale, contrôle qualité et vente boutique/en ligne.',
    defaultTimezone: 'Africa/Dakar',
    accentColor: '#B45309',
    positions: [
      pos({
        id: 'acc-designer',
        title: 'Designer Accessoires, Maroquinerie & Bijoux Capsules',
        department: 'Studios Créatifs, Web & Ingénierie',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Figma', 'Canva'],
        responsibilities: [
          'Imaginer sacs, pochettes wax/cuir, sandales et bijoux coordonnés aux tenues',
          'Définir les matières, fermoirs, dorures et nomenclatures prix de revient',
          'Construire les planches de présentation collection pour revendeurs',
        ],
        performanceObjectives: [
          'Sortie d’une capsule coordonnée par saison',
          'Marge brute cible ≥ 55 %',
        ],
        kpiTargets: [
          { label: 'Marge brute moyenne', target: '≥ 55 %' },
          { label: 'Adoption revendeurs', target: '≥ 80 %' },
        ],
        suggestedAvatarId: 'avatar-sn-05',
        initialMissions: [
          {
            title: 'Planche capsule sacs & bijoux assortis aux pagnes phares',
            objective: 'Détailler 6 pièces fortes avec matières, coûts cibles et argumentaire vente.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'acc-qualite',
        title: 'Contrôleur Qualité Finitions & Boutique E-Commerce',
        department: 'Ventes, Commercial & Business Development',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Shopify', 'WhatsApp Business', 'Excel'],
        responsibilities: [
          'Vérifier coutures cuir, placage dorure, packaging cadeau et certificats d’entretien',
          'Mettre en ligne les fiches produits avec conseils d’entretien',
          'Suivre avis clients et demandes de personnalisation',
        ],
        performanceObjectives: [
          'Taux de défaut après expédition < 1 %',
          'Note satisfaction client ≥ 4,8 / 5',
        ],
        kpiTargets: [
          { label: 'Défauts post-envoi', target: '< 1 %' },
          { label: 'Note clients', target: '≥ 4,8/5' },
        ],
        suggestedAvatarId: 'avatar-ci-06',
        initialMissions: [
          {
            title: 'Checklist contrôle qualité & carte entretien client',
            objective: 'Standardiser le contrôle avant emballage et prolonger la durée de vie des pièces.',
            triggerType: 'recurring',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'acc-appro',
        title: 'Approvisionneur Artisans, Cuirs, Perles & Coûts de Revient',
        department: 'Achats, Logistique & Supply Chain',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Excel', 'WhatsApp Business', 'Notion Workspace'],
        responsibilities: [
          'Négocier cuirs, tissus doublures, perles, fermoirs et emballages cadeaux',
          'Calculer précisément le coût de revient unitaire de chaque accessoire',
          'Coordonner les délais avec les ateliers de maroquinerie et bijouterie',
        ],
        performanceObjectives: [
          'Zéro rupture de composant clé sur les meilleures ventes',
          'Réduction du coût matière de 8 % sur commandes groupées',
        ],
        kpiTargets: [
          { label: 'Ruptures composants', target: '0' },
          { label: 'Respect délais artisans', target: '≥ 95 %' },
        ],
        suggestedAvatarId: 'avatar-sn-02',
        initialMissions: [
          {
            title: 'Tableau coûts de revient & stock sécurité composants',
            objective: 'Sécuriser la rentabilité et les délais des prochaines séries capsules.',
            triggerType: 'recurring',
            riskClass: 'C',
          },
        ],
      }),
    ],
  },
  {
    id: 'pret-a-porter-digital',
    name: 'Prêt-à-Porter & Marque de Mode Digitale',
    sectorBadge: 'Collections, E-Commerce & Lookbooks',
    iconName: 'ShoppingBag',
    description:
      'Lancement de collections capsules prêtes à porter, gestion tailles/stocks, shooting lookbook digital, fiches e-commerce et campagnes WhatsApp/Instagram.',
    defaultTimezone: 'Europe/Paris',
    accentColor: '#0F766E',
    positions: [
      pos({
        id: 'pap-chef-produit',
        title: 'Chef de Produit Mode & Plan Collection Capsule',
        department: 'Direction & Gouvernance Générale',
        hierarchyTier: 1,
        requiresHumanEscalation: false,
        requiredSoftware: ['Atelier Mode 3D Geniis', 'Excel', 'Notion Workspace'],
        responsibilities: [
          'Définir la structure de collection (tailles XS–XXL, quantités, prix psychologiques)',
          'Arbitrer les coûts de production et seuils de rentabilité avant lancement',
          'Analyser les meilleures ventes et réassorts prioritaires',
        ],
        performanceObjectives: [
          'Écoulement ≥ 75 % de la collection dans les 60 jours',
          'Zéro surstock critique en fin de saison',
        ],
        kpiTargets: [
          { label: 'Taux sell-through 60j', target: '≥ 75 %' },
          { label: 'Marge nette collection', target: '≥ 38 %' },
        ],
        suggestedAvatarId: 'avatar-fr-05',
        initialMissions: [
          {
            title: 'Matrice assortiment capsule, prix & prévisionnel trésorerie',
            objective: 'Structurer quantités par taille, coût fabrication et objectifs ventes.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
      pos({
        id: 'pap-ecommerce',
        title: 'Responsable Lookbook Digital, E-Commerce & Acquisition',
        department: 'Marketing, Marque & Genuis SEO',
        hierarchyTier: 2,
        requiresHumanEscalation: true,
        requiredSoftware: ['Shopify', 'Instagram', 'TikTok'],
        responsibilities: [
          'Créer fiches produits persuasives, guides de tailles et descriptions matières',
          'Préparer campagnes de précommande WhatsApp / Reels / Meta Ads',
          'Réduire les retours taille grâce aux guides mensurations précis',
        ],
        performanceObjectives: [
          'Taux de conversion boutique ≥ 3,2 %',
          'Baisse des retours taille de 25 %',
        ],
        kpiTargets: [
          { label: 'Conversion boutique', target: '≥ 3,2 %' },
          { label: 'Baisse retours taille', target: '-25 %' },
        ],
        suggestedAvatarId: 'avatar-cm-02',
        initialMissions: [
          {
            title: 'Kit lancement précommande (fiches produits + Reels + WhatsApp)',
            objective: 'Préparer une séquence de lancement sur 7 jours avant mise en stock.',
            triggerType: 'one_off',
            riskClass: 'C',
          },
        ],
      }),
      pos({
        id: 'pap-production',
        title: 'Coordinateur Atelier Production, Tailles & Contrôle Qualité',
        department: 'Achats, Logistique & Supply Chain',
        hierarchyTier: 2,
        requiresHumanEscalation: false,
        requiredSoftware: ['Excel', 'Atelier Mode 3D Geniis', 'WhatsApp Business'],
        responsibilities: [
          'Distribuer les fiches techniques SVG et gradations XS–XXL aux façonniers partenaires',
          'Suivre les cadences de coupe, montage, repassage vapeur et étiquetage',
          'Valider la conformité finitions avant expédition client',
        ],
        performanceObjectives: [
          'Taux de conformité lots produits ≥ 98 %',
          'Respect du calendrier de livraison usine/atelier',
        ],
        kpiTargets: [
          { label: 'Conformité qualité', target: '≥ 98 %' },
          { label: 'Lots livrés à l’heure', target: '≥ 95 %' },
        ],
        suggestedAvatarId: 'avatar-fr-03',
        initialMissions: [
          {
            title: 'Fiche gradation XS–XXL & grille contrôle finition lot',
            objective: 'Fiabiliser la production en petite série avec zéro surprise sur les tailles.',
            triggerType: 'one_off',
            riskClass: 'A',
          },
        ],
      }),
    ],
  },
];
