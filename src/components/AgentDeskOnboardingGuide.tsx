import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  HelpCircle,
  Scissors,
  Send,
  Sparkles,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import type { AgentRecord } from '../shared/types.ts';
import type { FashionAtelierTab } from './FashionAtelierStudioView';
import {
  resolveAgentWorkshops,
  type StudioDomainId,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';

interface AgentDeskOnboardingGuideProps {
  agent: AgentRecord;
  studioMatrix?: StudioPricingMatrix | null;
  organizationId?: string | null;
  planTier?: string | null;
  onTriggerQuickAction: (actionPrompt: string) => void;
  onOpenVaultUpload?: () => void;
  onOpenFashionAtelier?: (tab: FashionAtelierTab) => void;
  onOpenVerticalStudio?: (domain: Exclude<StudioDomainId, 'fashion'>) => void;
  onDismiss?: () => void;
  reopenSignal?: number;
}

interface ProfessionOnboardingBlueprint {
  domainLabel: string;
  isFashionOrBeauty: boolean;
  verticalStudioDomain?: Exclude<StudioDomainId, 'fashion'>;
  verticalStudioLabel?: string;
  recommendedDocuments: Array<{ label: string; desc: string }>;
  quickStarters: Array<{ title: string; prompt: string }>;
  bestPracticeTip: string;
}

const DISMISSED_STORAGE_PREFIX = 'geniis_agent_guide_dismissed_v2_';

export function isGuideDismissed(agentId: string): boolean {
  try {
    return window.localStorage.getItem(`${DISMISSED_STORAGE_PREFIX}${agentId}`) === '1';
  } catch {
    return false;
  }
}

export function setGuideDismissed(agentId: string, dismissed: boolean) {
  try {
    if (dismissed) {
      window.localStorage.setItem(`${DISMISSED_STORAGE_PREFIX}${agentId}`, '1');
    } else {
      window.localStorage.removeItem(`${DISMISSED_STORAGE_PREFIX}${agentId}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function resolveOnboardingBlueprint(
  agent: AgentRecord,
  studioMatrix?: StudioPricingMatrix | null,
  options?: { organizationId?: string | null; planTier?: string | null },
): ProfessionOnboardingBlueprint {
  const combined = `${agent.professionId || ''} ${agent.roleTitle || ''} ${agent.department || ''} ${agent.missionSummary || ''}`.toLowerCase();
  const resolvedWorkshops = resolveAgentWorkshops(agent, studioMatrix, options);
  const studioDomain = resolvedWorkshops.studioDomains[0] || null;

  // 0. Haute Couture, Mode 3D, Pagne, Beauté & Mannequinat
  if (studioDomain === 'fashion') {
    return {
      domainLabel: 'Mode 3D & Beauté',
      isFashionOrBeauty: true,
      recommendedDocuments: [
        { label: 'Photo de pagne ou tissu', desc: 'Le système nettoie les bordures et l’applique en 3D (0 crédit).' },
        { label: 'Mensurations ou taille cliente', desc: 'Pour générer le métrage exact et le patron SVG gratuit.' },
        { label: 'Référence modèle ou occasion', desc: 'Mariage coutumier, dot, gala, bureau ou fusion 2 cultures.' },
      ],
      quickStarters: [
        {
          title: 'Proposer une coupe avec mon pagne',
          prompt: 'Je vais t’envoyer la photo d’un pagne. Propose-moi 2 coupes modernes adaptées à une cérémonie, avec le métrage et un devis estimatif.',
        },
        {
          title: 'Calculer un devis & message WhatsApp',
          prompt: 'Prépare un devis clair (tissu, doublure, main-d’œuvre, acompte 50 %) et un message WhatsApp prêt à envoyer à ma cliente.',
        },
        {
          title: 'Conseil coiffure, maquillage ou CompCard',
          prompt: 'Aide-moi à définir une harmonie coiffure + maquillage assortie à la tenue et au teint de ma cliente.',
        },
      ],
      bestPracticeTip: 'Ouvrez « Atelier Mode 3D » depuis le menu « ⋮ Outils » : la 3D, le détourage, les 10 800+ modèles et le patron SVG restent gratuits à 0 crédit.',
    };
  }

  // 0b. BTP, Peinture, Carrelage & Déco
  if (studioDomain === 'btp_painting') {
    return {
      domainLabel: 'BTP & Peinture',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'btp_painting',
      verticalStudioLabel: 'Studio BTP & Peinture',
      recommendedDocuments: [
        { label: 'Photo du mur, pièce ou façade', desc: 'Pour simuler les couleurs et finitions avant travaux (0 cr.).' },
        { label: 'Dimensions & ouvertures', desc: 'Longueur, hauteur, portes/fenêtres pour le métrage exact.' },
      ],
      quickStarters: [
        {
          title: 'Calculer un devis peinture ou carrelage',
          prompt: 'Calcule un devis complet (surface nette, pots/cartons avec marge de perte, main-d’œuvre et acompte 40 %).',
        },
        {
          title: 'Proposer 2 palettes de couleurs',
          prompt: 'Propose 2 harmonies de teintes (finition mate/satinée) adaptées à un climat lumineux et humide.',
        },
        {
          title: 'Rédiger un message devis WhatsApp',
          prompt: 'Prépare un message clair et professionnel pour envoyer le devis chantier et le délai au client.',
        },
      ],
      bestPracticeTip: 'Ouvrez le Studio BTP & Peinture depuis « ⋮ Outils » : le simulateur mur, le métrage, le calepinage SVG et le suivi des chantiers sont à 0 crédit.',
    };
  }

  // 0c. Dépannage & Réparation (Auto, Moto, Froid/Clim, Électronique, Plomberie)
  if (studioDomain === 'repair_universal') {
    return {
      domainLabel: 'Dépannage & Diagnostic',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'repair_universal',
      verticalStudioLabel: 'Atelier Dépannage',
      recommendedDocuments: [
        { label: 'Marque, modèle, année ou n° série', desc: 'Pour un diagnostic ciblé (thermique, hybride, EV, Inverter).' },
        { label: 'Code erreur ou photo de la panne', desc: 'Recherche gratuite dans la base OBD / codes erreur.' },
      ],
      quickStarters: [
        {
          title: 'Identifier une panne par symptômes',
          prompt: 'Liste les 3 causes les plus probables, les tests simples au multimètre et les précautions de sécurité.',
        },
        {
          title: 'Dimensionner clim BTU / solaire / plomberie',
          prompt: 'Aide-moi à dimensionner précisément une installation (clim BTU, kit solaire ou diamètre plomberie).',
        },
        {
          title: 'Rédiger un devis + garantie client',
          prompt: 'Prépare une fiche d’intervention client claire (pièces, main-d’œuvre, garantie et date de révision).',
        },
      ],
      bestPracticeTip: 'Dans l’Atelier Dépannage (« ⋮ Outils »), les codes OBD/erreur, calculateurs BTU/solaire/plomberie et schémas SVG sont gratuits à 0 crédit.',
    };
  }

  // 0d. Médical, Santé, Cliniques & Pharmacies
  if (studioDomain === 'medical_health') {
    return {
      domainLabel: 'Cabinet Santé',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'medical_health',
      verticalStudioLabel: 'Cabinet Santé',
      recommendedDocuments: [
        { label: 'Note anonymisée ou planning RDV', desc: 'Toujours respecter le secret médical et la confidentialité.' },
        { label: 'Liste de stock / dates de péremption', desc: 'Pour suivre les seuils d’alerte pharmacie (60 jours).' },
      ],
      quickStarters: [
        {
          title: 'Préparer un mémo patient clair',
          prompt: 'Reformule ces consignes en langage simple et rassurant pour le patient (sans poser de diagnostic ni prescrire).',
        },
        {
          title: 'Organiser les rappels de RDV',
          prompt: 'Prépare un message SMS/WhatsApp courtois pour confirmer un rendez-vous au cabinet.',
        },
        {
          title: 'Structurer un compte-rendu administratif',
          prompt: 'Aide-moi à structurer un compte-rendu administratif clair à faire valider par le praticien.',
        },
      ],
      bestPracticeTip: 'Le Cabinet Santé (« ⋮ Outils ») offre Visualiseur 3D dentaire/optique/anatomie, IMC, jalons grossesse, planning ordonnance SVG et alertes stock pharmacie à 0 crédit. Il ne remplace jamais un professionnel diplômé.',
    };
  }

  // 0e. Menuiserie, Cuisiniste & Ferronnerie 3D
  if (studioDomain === 'carpentry_metal') {
    return {
      domainLabel: 'Menuiserie & Ferronnerie 3D',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'carpentry_metal',
      verticalStudioLabel: 'Studio Menuiserie 3D',
      recommendedDocuments: [
        { label: 'Dimensions L × H × P', desc: 'Cotes de l’armoire, cuisine en L ou portail acier/alu.' },
        { label: 'Essence bois ou profilé souhaité', desc: 'Pour générer le débit de panneaux et quincaillerie.' },
      ],
      quickStarters: [
        { title: 'Chiffrer un meuble ou une cuisine', prompt: 'Prépare le quantitatif panneaux, charnières, chants PVC et le devis client avec vue éclatée 3D.' },
        { title: 'Optimiser les chutes de découpe', prompt: 'Comment optimiser le débit de mes panneaux 244×122 cm pour réduire la perte matière ?' },
      ],
      bestPracticeTip: 'Ouvrez le Studio Menuiserie 3D depuis « ⋮ Outils » : ajustez L×H×P, explorez la vue éclatée et téléchargez la feuille de débit SVG à 0 crédit.',
    };
  }

  // 0f. Joaillerie, Bijouterie & Maroquinerie 3D
  if (studioDomain === 'jewelry_crafts') {
    return {
      domainLabel: 'Joaillerie & Maroquinerie 3D',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'jewelry_crafts',
      verticalStudioLabel: 'Établi Joaillerie 3D',
      recommendedDocuments: [
        { label: 'Alliage & pierre souhaités', desc: 'Or 18k, Argent 925, Platine, ou cuir grainé pour sacs.' },
        { label: 'Tour de doigt ou gabarit', desc: 'Pour estimer automatiquement le poids en grammes.' },
      ],
      quickStarters: [
        { title: 'Estimer le poids métal & devis bijou', prompt: 'Calcule le poids estimé en grammes (Or 18k / Argent 925) et rédige une proposition luxe pour le client.' },
        { title: 'Préparer une présentation 360°', prompt: 'Aide-moi à mettre en valeur cette création bijou/maroquinerie pour validation client avant fabrication.' },
      ],
      bestPracticeTip: 'Dans l’Établi Joaillerie 3D (« ⋮ Outils »), visualisez la bague, le collier ou le sac en PBR 360° et téléchargez la fiche poinçon à 0 crédit.',
    };
  }

  // 0g. Packaging 3D, Imprimerie & Enseignes
  if (studioDomain === 'packaging_print') {
    return {
      domainLabel: 'Packaging 3D & Print',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'packaging_print',
      verticalStudioLabel: 'Studio Packaging 3D',
      recommendedDocuments: [
        { label: 'Logo HD du client (PNG/JPEG)', desc: 'Plaquage direct sur la boîte, flacon ou enseigne 3D (0 cr.).' },
        { label: 'Dimensions L × H × P & tirage', desc: 'Pour calculer le coût unitaire et le gabarit dieline SVG.' },
      ],
      quickStarters: [
        { title: 'Préparer un gabarit dieline + devis', prompt: 'Calcule le développé carton/étiquette avec fond perdu 3 mm et donne un tarif par lot de 500 unités.' },
        { title: 'Adapter les finitions print', prompt: 'Conseille le meilleur grammage, pelliculage mat/brillant et dorure selon le produit.' },
      ],
      bestPracticeTip: 'Importez votre logo dans le Studio Packaging 3D (« ⋮ Outils ») pour prévisualiser la boîte/bouteille en 3D et télécharger le dieline SVG à 0 crédit.',
    };
  }

  // 0h. Paysage, Piscine & Home Staging 3D
  if (studioDomain === 'landscape_staging') {
    return {
      domainLabel: 'Paysage & Home Staging 3D',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'landscape_staging',
      verticalStudioLabel: 'Studio Paysage 3D',
      recommendedDocuments: [
        { label: 'Dimensions du terrain ou pièce', desc: 'Superficie jardin/piscine ou salon à meubler en Avant/Après.' },
        { label: 'Orientation solaire', desc: 'Pour simuler l’ombrage pergola et végétaux heure par heure.' },
      ],
      quickStarters: [
        { title: 'Chiffrer un aménagement jardin/piscine', prompt: 'Estime le volume du bassin, la surface de terrasse et les essences adaptées au climat local.' },
        { title: 'Proposer un Home Staging vendeur', prompt: 'Liste les modifications à moindre coût pour valoriser ce bien immobilier avant mise en vente.' },
      ],
      bestPracticeTip: 'Le Studio Paysage & Staging 3D (« ⋮ Outils ») permet de basculer entre pièce vide/meublée et de simuler l’ensoleillement à 0 crédit.',
    };
  }

  // 0i. Scénographie, Cinéma & Cake Design 3D
  if (studioDomain === 'cinema_events_pastry') {
    return {
      domainLabel: 'Scéno, Ciné & Cake Design 3D',
      isFashionOrBeauty: false,
      verticalStudioDomain: 'cinema_events_pastry',
      verticalStudioLabel: 'Studio Scéno & Cake 3D',
      recommendedDocuments: [
        { label: 'Nombre d’invités / étages ou scène', desc: 'Calcule parts, farine/pâte à sucre ou implantation truss/caméra.' },
        { label: 'Palette couleurs événement', desc: 'Pour harmoniser la 3D avant fabrication ou montage.' },
      ],
      quickStarters: [
        { title: 'Chiffrer un wedding cake multi-étages', prompt: 'Calcule le nombre d’étages, les parts exactes, les quantités d’ingrédients et le devis événementiel.' },
        { title: 'Préparer un plan de scène & lumière', prompt: 'Établis la fiche technique scène (ponts lumière, caméras, tables) et le budget prestation.' },
      ],
      bestPracticeTip: 'Ouvrez le Studio Scéno & Cake 3D (« ⋮ Outils ») pour modéliser un gâteau 1 à 5 étages ou un plateau de tournage complet à 0 crédit.',
    };
  }

  // 1. Comptabilité & Finance
  if (/(comptab|financ|tresorer|factur|fiscal|expert-compt)/i.test(combined)) {
    return {
      domainLabel: 'Comptabilité & Finance',
      isFashionOrBeauty: false,
      recommendedDocuments: [
        { label: 'Relevés bancaires (PDF/CSV)', desc: 'Pour le rapprochement et l’état de trésorerie.' },
        { label: 'Factures d’achats et reçus', desc: 'Glissez vos photos pour extraction de TVA.' },
        { label: 'Taux de TVA & régime fiscal', desc: 'Ex : 18 % UEMOA, 20 % France ou franchise.' },
      ],
      quickStarters: [
        {
          title: 'Analyser mes factures en attente',
          prompt: 'Bonjour, voici les factures de la semaine. Peux-tu analyser les montants, extraire la TVA et préparer le journal comptable ?',
        },
        {
          title: 'Établir l’état de trésorerie',
          prompt: 'Peux-tu établir un tableau récapitulatif de ma trésorerie actuelle et calculer le solde prévisionnel du mois ?',
        },
        {
          title: 'Préparer une relance client',
          prompt: 'Prépare-moi une relance de facture impayée courtoise et ferme, avec les détails légaux et un délai de 48h.',
        },
      ],
      bestPracticeTip: 'Glissez vos factures en photo ou PDF directement dans le chat : l’agent extrait automatiquement les montants et mentions.',
    };
  }

  // 2. Presse en ligne & Média
  if (/(presse|journalis|redact|redaction|media|actu|scoop|edito)/i.test(combined)) {
    return {
      domainLabel: 'Presse & Média',
      isFashionOrBeauty: false,
      recommendedDocuments: [
        { label: 'Ligne éditoriale & rubriques', desc: 'Politique, économie, sport, culture, tech ou faits divers.' },
        { label: 'Sources & fils de dépêches', desc: 'Agences, comptes officiels ou alertes RSS.' },
        { label: 'Charte & ton rédactionnel', desc: 'Règles de neutralité, format des titres et citations.' },
      ],
      quickStarters: [
        {
          title: 'Proposer 3 sujets chauds du jour',
          prompt: 'Scanne l’actualité chaude du jour selon notre ligne éditoriale et propose-moi 3 sujets prioritaires avec angles percutants.',
        },
        {
          title: 'Rédiger un Flash Info web',
          prompt: 'Rédige un article complet de 450 mots au format Web sur la dernière information chaude, avec titre SEO et 3 citations sourcées.',
        },
        {
          title: 'Décliner un article sur les réseaux',
          prompt: 'Prends le dernier article et prépare un texte d’accroche percutant pour Statut WhatsApp Info, LinkedIn et Telegram.',
        },
      ],
      bestPracticeTip: 'En mode absence, confiez la validation au Rédacteur en Chef IA pour garder votre site alimenté en continu.',
    };
  }

  // 3. Community Management & Marketing Digital
  if (/(community|reseaux|marketing|social|growth|publi|campagne)/i.test(combined)) {
    return {
      domainLabel: 'Marketing & Réseaux',
      isFashionOrBeauty: false,
      recommendedDocuments: [
        { label: 'Logo, couleurs & visuels', desc: 'Photos de vos produits ou services pour vos campagnes.' },
        { label: 'Liens de vos réseaux', desc: 'WhatsApp, TikTok, Facebook ou Instagram.' },
        { label: 'Offre & cible prioritaire', desc: 'Ex : promo -20 %, lancement ou formation.' },
      ],
      quickStarters: [
        {
          title: 'Créer le planning de la semaine',
          prompt: 'Génère un planning de publication complet pour les 5 prochains jours (Statuts WhatsApp, TikTok et Facebook) avec accroches.',
        },
        {
          title: 'Préparer une affiche & texte WhatsApp',
          prompt: 'Crée un visuel percutant au format 9:16 et un texte convaincant pour promouvoir notre offre principale sur Statut WhatsApp.',
        },
        {
          title: 'Booster une annonce WhatsAds',
          prompt: 'Prépare une annonce publicitaire haute conversion prête pour WhatsAds avec accroche choc et ciblage local.',
        },
      ],
      bestPracticeTip: 'Retrouvez le bouton « Booster avec WhatsAds » dans le menu « ⋮ Outils » en haut du chat.',
    };
  }

  // 4. Secrétariat & Assistant de bureau
  if (/(secretar|assist|bureau|coordinat|administrat)/i.test(combined)) {
    return {
      domainLabel: 'Secrétariat & Bureau',
      isFashionOrBeauty: false,
      recommendedDocuments: [
        { label: 'Modèles de courriers types', desc: 'En-têtes, formulaires ou trames habituelles.' },
        { label: 'Contacts partenaires & clients', desc: 'Pour les prises de contact et relances.' },
        { label: 'Planning de l’équipe', desc: 'Pour préparer les réunions et ordres du jour.' },
      ],
      quickStarters: [
        {
          title: 'Classer & résumer mes documents',
          prompt: 'Prends les derniers documents ajoutés au coffre, classe-les par catégorie et prépare-moi une note de synthèse claire.',
        },
        {
          title: 'Rédiger un compte-rendu',
          prompt: 'Rédige un compte-rendu officiel structuré (Participants, Décisions prises, Plan d’action et échéances).',
        },
        {
          title: 'Préparer un courrier officiel',
          prompt: 'Rédige une lettre officielle de proposition de partenariat avec conditions claires et formule de politesse adaptée.',
        },
      ],
      bestPracticeTip: 'L’assistant peut préparer l’ordre du jour de vos réunions d’équipe multi-agents en un clic.',
    };
  }

  // 5. Répétiteur Scolaire & Pédagogie
  if (/(repetiteur|enseign|tuteur|prof|pedagog|ecole|cours)/i.test(combined)) {
    return {
      domainLabel: 'Éducation & Soutien',
      isFashionOrBeauty: false,
      recommendedDocuments: [
        { label: 'Photos ou PDF des leçons', desc: 'Glissez vos exercices du jour pour analyse.' },
        { label: 'Classe et programme suivi', desc: 'Ex : 3ème, Terminale ou Université.' },
      ],
      quickStarters: [
        {
          title: 'Expliquer étape par étape',
          prompt: 'Explique-moi la leçon étape par étape en me posant des questions guides sans me donner directement la solution.',
        },
        {
          title: 'Créer un quiz de 5 questions',
          prompt: 'Génère un quiz interactif de 5 questions progressives pour tester ma compréhension du chapitre actuel.',
        },
        {
          title: 'Bilan de progression parents',
          prompt: 'Rédige un bilan pédagogique factuel et bienveillant résumant les acquis du jour et les points à renforcer.',
        },
      ],
      bestPracticeTip: 'Le répétiteur guide toujours l’élève pas à pas pour lui faire comprendre la méthode.',
    };
  }

  // 6. Commerce, Artisanat, BTP & Services
  if (/(artisan|btp|chantier|commerce|boutique|immobil|logist)/i.test(combined)) {
    return {
      domainLabel: 'Commerce & Artisanat',
      isFashionOrBeauty: false,
      recommendedDocuments: [
        { label: 'Catalogue produits ou tarifs', desc: 'Pour le chiffrage rapide des devis.' },
        { label: 'Zones & délais de livraison', desc: 'Villes desservies, frais de port et acomptes.' },
      ],
      quickStarters: [
        {
          title: 'Chiffrer un devis structuré',
          prompt: 'Calcule un devis professionnel avec fournitures, main-d’œuvre estimée et conditions d’acompte.',
        },
        {
          title: 'Rédiger une fiche produit',
          prompt: 'Rédige une fiche descriptive attractive pour mon produit, prête pour WhatsApp Business.',
        },
        {
          title: 'Relancer des devis en attente',
          prompt: 'Prépare un message courtois et rassurant pour relancer les prospects qui n’ont pas encore validé leur devis.',
        },
      ],
      bestPracticeTip: 'Le Chasseur de Clients vous aide à convertir plus vite vos prospects locaux.',
    };
  }

  // 7. Défaut / Studios & Métiers généraux
  return {
    domainLabel: (agent.department || 'Opérations').slice(0, 26),
    isFashionOrBeauty: false,
    recommendedDocuments: [
      { label: 'Directives & objectifs du poste', desc: 'Vos consignes permanentes ou processus internes.' },
      { label: 'Documents de travail existants', desc: 'PDF, Word, Excel ou images de référence.' },
    ],
    quickStarters: [
      {
        title: 'Faire le point sur mes priorités',
        prompt: `Bonjour ${agent.name}, quelles sont tes priorités pour notre poste (${agent.roleTitle}) aujourd’hui ?`,
      },
      {
        title: 'Produire un livrable complet',
        prompt: 'Prépare-moi un document de synthèse opérationnel prêt à l’emploi avec un plan d’action.',
      },
      {
        title: 'Planifier la semaine',
        prompt: 'Établis la feuille de route des tâches à exécuter pour cette semaine avec ordre de priorité.',
      },
    ],
    bestPracticeTip: 'Ouvrez le menu « ⋮ Outils » en haut du chat pour accéder à tous les raccourcis métier, la voix et les modes avancés.',
  };
}

type GuideStep = 'hidden' | 'ask' | 'step_1' | 'step_2' | 'step_3';

export const AgentDeskOnboardingGuide: React.FC<AgentDeskOnboardingGuideProps> = ({
  agent,
  studioMatrix = null,
  organizationId = null,
  planTier = null,
  onTriggerQuickAction,
  onOpenVaultUpload,
  onOpenFashionAtelier,
  onOpenVerticalStudio,
  onDismiss,
  reopenSignal = 0,
}) => {
  const [step, setStep] = useState<GuideStep>(() => (isGuideDismissed(agent.id) ? 'hidden' : 'ask'));
  const blueprint = resolveOnboardingBlueprint(agent, studioMatrix, { organizationId, planTier });

  // Sync visibility when switching agents
  useEffect(() => {
    setStep(isGuideDismissed(agent.id) ? 'hidden' : 'ask');
  }, [agent.id]);

  // Allow user to reopen the interactive guide from the ⋮ Outils menu anytime
  useEffect(() => {
    if (reopenSignal > 0) {
      setGuideDismissed(agent.id, false);
      setStep('ask');
    }
  }, [reopenSignal, agent.id]);

  const dismissGuide = () => {
    setGuideDismissed(agent.id, true);
    setStep('hidden');
    onDismiss?.();
  };

  if (step === 'hidden') return null;

  const stepIndex = step === 'step_1' ? 1 : step === 'step_2' ? 2 : step === 'step_3' ? 3 : 0;

  return (
    <div className="flex flex-col gap-1.5 items-start studio-enter">
      {/* Integrated System Guide identity row */}
      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
          <Sparkles className="w-3 h-3" />
        </span>
        <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
          Guide Geniis · {agent.name}
        </span>
        <span className="text-[10px] text-sky-700 dark:text-sky-400 font-medium whitespace-nowrap">
          · {stepIndex > 0 ? `Étape ${stepIndex}/3` : 'Interactif · 0 cr.'}
        </span>
      </div>

      {/* Interactive conversational card */}
      <div className="w-full rounded-2xl rounded-tl-sm border border-sky-200/90 dark:border-sky-800/70 bg-white dark:bg-slate-900 shadow-xs overflow-hidden text-xs">
        {/* Progress bar when inside walkthrough */}
        {stepIndex > 0 && (
          <div className="h-1 w-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-sky-600 dark:bg-sky-400 transition-all duration-300"
              style={{ width: `${(stepIndex / 3) * 100}%` }}
            />
          </div>
        )}

        <div className="p-3.5 space-y-3">
          {/* STAGE 0: Ask user interactively */}
          {step === 'ask' && (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="text-slate-800 dark:text-slate-100 leading-relaxed">
                  Bonjour ! Voulez-vous que je vous guide étape par étape pour démarrer avec{' '}
                  <strong className="font-semibold">{agent.name}</strong> ({agent.roleTitle}) ?
                </p>
                <button
                  type="button"
                  onClick={dismissGuide}
                  aria-label="Fermer la proposition de guide"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('step_1')}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Oui, guide-moi
                </button>
                <button
                  type="button"
                  onClick={dismissGuide}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium transition-colors cursor-pointer"
                >
                  Non merci, je continue
                </button>
              </div>
            </>
          )}

          {/* STAGE 1: Recommended context & files */}
          {step === 'step_1' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Étape 1 · Vos éléments de départ ({blueprint.domainLabel})
                </span>
                <button
                  type="button"
                  onClick={dismissGuide}
                  aria-label="Fermer le guide"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Pour des résultats précis dès le premier message, vous pouvez me partager :
              </p>
              <ul className="space-y-1.5">
                {blueprint.recommendedDocuments.map((doc, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 text-[11px]">
                        {doc.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                        {doc.desc}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenVaultUpload && (
                    <button
                      type="button"
                      onClick={onOpenVaultUpload}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/50 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      Importer un fichier
                    </button>
                  )}
                  {blueprint.isFashionOrBeauty && onOpenFashionAtelier && (
                    <button
                      type="button"
                      onClick={() => onOpenFashionAtelier('styliste_3d')}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      Atelier 3D
                    </button>
                  )}
                  {blueprint.verticalStudioDomain && onOpenVerticalStudio && (
                    <button
                      type="button"
                      onClick={() => onOpenVerticalStudio(blueprint.verticalStudioDomain!)}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {blueprint.verticalStudioLabel || 'Ouvrir l’atelier'}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setStep('step_2')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 ml-auto cursor-pointer"
                >
                  Suivant
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </>
          )}

          {/* STAGE 2: Choose first mission */}
          {step === 'step_2' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Étape 2 · Quelle première mission lancer ?
                </span>
                <button
                  type="button"
                  onClick={dismissGuide}
                  aria-label="Fermer le guide"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {blueprint.quickStarters.map((starter, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onTriggerQuickAction(starter.prompt);
                      dismissGuide();
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/70 hover:border-sky-400 hover:bg-sky-50/70 dark:hover:bg-sky-950/30 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 text-[11px]">
                        {starter.title}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {starter.prompt}
                      </div>
                    </div>
                    <Send className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep('step_1')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Retour
                </button>
                <button
                  type="button"
                  onClick={() => setStep('step_3')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                >
                  Astuce pro
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </>
          )}

          {/* STAGE 3: Best practice & wrap-up */}
          {step === 'step_3' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Étape 3 · Bon à savoir
                </span>
                <button
                  type="button"
                  onClick={dismissGuide}
                  aria-label="Fermer le guide"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 rounded-lg px-3 py-2">
                {blueprint.bestPracticeTip}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('step_2')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    Retour
                  </button>
                  {blueprint.isFashionOrBeauty && onOpenFashionAtelier && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFashionAtelier('catalogue_10k');
                        dismissGuide();
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      Catalogue 10 800+
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={dismissGuide}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  C’est compris
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
