import fs from 'node:fs/promises';
import path from 'node:path';
import type { SupportedLanguage } from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { translateUiBatch } from './uiTranslatorService.ts';
import { getJsonFromStorage, isR2Configured, putJsonToStorage } from './r2.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicRagDoc {
  id: string;
  nodeId: string;
  category: string;
  title: string;
  excerpt: string;
  keywords: string[];
  sourceUrl?: string;
}

export interface PrivateContinuityRecord {
  userId: string;
  organizationId: string;
  lastSection?: string;
  lastStepLabel?: string;
  draftAgentRole?: string;
  fluencyScore: number;
  preferredVoiceEnabled: boolean;
  customMacros: Array<{ id: string; label: string; sequence: string[]; createdAt: string }>;
  updatedAt: string;
}

export interface WhatsAdsLivePlatformInfo {
  baseUrl: string;
  liveDomain: string;
  countriesCount: number;
  publishersCount: number;
  activeCampaignsCount: number;
  validatedEventsCount: number;
  dataPolicy: string;
  lastCheckedAt: string;
  status: 'online' | 'redirected' | 'offline';
}

const PRIVATE_CONTINUITY_FILE = path.resolve(process.cwd(), 'server/.data/jarvis_private_continuity.json');
const CUSTOM_RAG_FILE = path.resolve(process.cwd(), 'server/.data/jarvis_custom_rag_docs.json');

const memPrivateContinuity = new Map<string, PrivateContinuityRecord>();
const memCustomRagDocs = new Map<string, PublicRagDoc>();
let diskContinuityLoaded = false;
let diskCustomRagLoaded = false;

// Dynamic live WhatsAds platform state
let activeWhatsAdsBaseUrl = (process.env['WHATSADS_BASE_URL'] || 'https://whatsads.onrender.com').trim().replace(/\/+$/, '');
let liveWhatsAdsInfo: WhatsAdsLivePlatformInfo = {
  baseUrl: activeWhatsAdsBaseUrl,
  liveDomain: new URL(activeWhatsAdsBaseUrl).hostname,
  countriesCount: 7,
  publishersCount: 1,
  activeCampaignsCount: 0,
  validatedEventsCount: 0,
  dataPolicy: 'REAL_DATABASE_COUNTS_ONLY',
  lastCheckedAt: new Date().toISOString(),
  status: 'online',
};

/**
 * Returns the active dynamic base URL for WhatsAds (automatically updated if custom domain detected).
 */
export function getActiveWhatsAdsBaseUrl(): string {
  return activeWhatsAdsBaseUrl;
}

/**
 * Probes the live WhatsAds site, detects potential 301/308 redirects to custom domains,
 * queries /api/v1/reference/platform-summary, and updates dynamic RAG documents.
 */
export async function syncWhatsAdsKnowledge(): Promise<WhatsAdsLivePlatformInfo> {
  const candidateUrl = (process.env['WHATSADS_BASE_URL'] || activeWhatsAdsBaseUrl || 'https://whatsads.onrender.com').trim().replace(/\/+$/, '');
  try {
    const probeRes = await fetch(candidateUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'Geniis-Platform-RAG/2.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
    });

    const finalUrl = probeRes.url ? new URL(probeRes.url).origin : candidateUrl;
    const isNewDomain = finalUrl !== activeWhatsAdsBaseUrl;
    if (isNewDomain) {
      activeWhatsAdsBaseUrl = finalUrl;
    }

    // Attempt live platform summary
    let summaryData: any = null;
    try {
      const summaryRes = await fetch(`${finalUrl}/api/v1/reference/platform-summary`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (summaryRes.ok) {
        summaryData = await summaryRes.json();
      }
    } catch {
      // fallback to known defaults if endpoint unavailable
    }

    liveWhatsAdsInfo = {
      baseUrl: finalUrl,
      liveDomain: new URL(finalUrl).hostname,
      countriesCount: typeof summaryData?.countriesCount === 'number' ? summaryData.countriesCount : 7,
      publishersCount: typeof summaryData?.publishersCount === 'number' ? summaryData.publishersCount : 1,
      activeCampaignsCount: typeof summaryData?.activeCampaignsCount === 'number' ? summaryData.activeCampaignsCount : 0,
      validatedEventsCount: typeof summaryData?.validatedEventsCount === 'number' ? summaryData.validatedEventsCount : 0,
      dataPolicy: summaryData?.dataPolicy || 'REAL_DATABASE_COUNTS_ONLY',
      lastCheckedAt: new Date().toISOString(),
      status: isNewDomain ? 'redirected' : 'online',
    };
  } catch (err) {
    liveWhatsAdsInfo = {
      ...liveWhatsAdsInfo,
      lastCheckedAt: new Date().toISOString(),
      status: 'offline',
    };
  }
  return liveWhatsAdsInfo;
}

// Background initial probe
void syncWhatsAdsKnowledge().catch(() => undefined);

/**
 * 100% Comprehensive RAG Knowledge Base covering EVERY module and view of Geniis Platform & WhatsAds.
 * Ultra-precise facts, prerequisites, button paths, error resolutions. Zero generic answers.
 */
export const PUBLIC_JARVIS_RAG_DOCS: PublicRagDoc[] = [
  // --- 1. WHATSADS & REVENUE HUNTER (LIVE DYNAMIC MEMORY) ---
  {
    id: 'rag-whatsads-core',
    nodeId: 'whatsads',
    category: 'whatsads',
    title: 'WhatsAds : Diffusion Publicitaire Sociale & Statuts WhatsApp',
    excerpt:
      'WhatsAds connecte Geniis au réseau de publicité sociale le plus viral d’Afrique et du monde. Les visuels, vidéos et offres créés par vos agents (Community Manager, Commercial, Journaliste) sont diffusés sur Statuts WhatsApp, TikTok, Instagram et Facebook avec liens UTM certifiés, estimation du ROI avant engagement et Plan B gratuit à 0 FCFA.',
    keywords: ['whatsads', 'publicite', 'whatsapp', 'statut', 'tiktok', 'instagram', 'micro taches', 'utm', 'roi', 'budget', 'campagne', 'visibilite'],
    sourceUrl: 'https://whatsads.onrender.com',
  },
  {
    id: 'rag-whatsads-publishers',
    nodeId: 'whatsads',
    category: 'whatsads',
    title: 'WhatsAds Éditeurs : Rémunération par Vue sur Statut WhatsApp',
    excerpt:
      'Les particuliers et créateurs possédant une audience sur WhatsApp monétisent leurs statuts. Chaque diffusion est vérifiée de manière déterministe via capture d’écran horodatée avec contrôle anti-fraude. Les gains sont versés directement par Mobile Money (MTN, Moov, Orange, Wave) ou virement.',
    keywords: ['editeur', 'remuneration', 'gagner de l argent', 'statut whatsapp', 'vues', 'mobile money', 'retrait', 'preuve', 'capture'],
    sourceUrl: 'https://whatsads.onrender.com',
  },
  {
    id: 'rag-whatsads-advertisers',
    nodeId: 'whatsads',
    category: 'whatsads',
    title: 'WhatsAds Annonceurs : Création de Campagne 9:16 & Budget Garanti',
    excerpt:
      'Depuis « Chasseur Clients & WhatsAds » dans Geniis, l’annonceur sélectionne son pays cible (Bénin, Côte d’Ivoire, Sénégal, Togo, Cameroun, France, etc.), charge le visuel vertical 9:16 conçu par le Studio Créatif, fixe son budget plafond et son lien de redirection WhatsApp ou site web. Zéro risque de dépassement budgétaire.',
    keywords: ['annonceur', 'creer campagne', 'format 9:16', 'ciblage pays', 'budget garanti', 'devis', 'conversion', 'audience'],
    sourceUrl: 'https://whatsads.onrender.com',
  },
  {
    id: 'rag-whatsads-roi-utm',
    nodeId: 'whatsads',
    category: 'whatsads',
    title: 'WhatsAds Traçabilité : Liens UTM & Tableau de Bord ROI',
    excerpt:
      'Chaque annonceur bénéficie de liens UTM générés automatiquement (utm_source=whatsads&utm_medium=whatsapp_status). Les clics et conversions vers WhatsApp Business ou la boutique sont comptabilisés en direct dans Geniis avec calcul automatique du coût par acquisition client (CPA).',
    keywords: ['utm', 'tracabilite', 'statistiques', 'clics', 'conversions', 'cpa', 'roi', 'analytics', 'tableau de bord'],
    sourceUrl: 'https://whatsads.onrender.com',
  },
  {
    id: 'rag-whatsads-plan-b',
    nodeId: 'whatsads',
    category: 'whatsads',
    title: 'WhatsAds Plan B Gratuit : Marketing Organique à 0 FCFA',
    excerpt:
      'Si une entreprise n’a pas de budget publicitaire immédiat, le Mode Plan B active une stratégie 100% gratuite : diffusion organique sur les statuts des collaborateurs, publication programmée dans les groupes professionnels cibles, parrainage direct et relance automatisée de la base prospects existante.',
    keywords: ['plan b', 'gratuit', '0 fcfa', 'organique', 'sans budget', 'collaborateurs', 'groupes', 'parrainage'],
    sourceUrl: 'https://whatsads.onrender.com',
  },

  // --- 2. VUE D’ENSEMBLE & ORGANISATION ---
  {
    id: 'rag-overview-dashboard',
    nodeId: 'overview',
    category: 'overview',
    title: 'Vue d’Ensemble : Pilotage Global, Devises & Organisations',
    excerpt:
      'L’espace Vue d’ensemble centralise vos métriques clés : nombre d’agents actifs, missions exécutées, alertes de blocage, et solde de crédits. Vous pouvez basculer d’une entreprise à une autre, changer la devise d’affichage (FCFA XOF, EUR, USD) et surveiller la santé opérationnelle en temps réel.',
    keywords: ['vue d ensemble', 'tableau de bord', 'kpi', 'organisation', 'entreprise', 'devise', 'xof', 'fcfa', 'eur', 'usd', 'dashboard'],
  },

  // --- 3. RECRUTEMENT, POSTES & AGENTS IA ---
  {
    id: 'rag-agents-creation',
    nodeId: 'agent_creation',
    category: 'agents',
    title: 'Création & Recrutement d’Employés IA : Fiches de Poste & Horaires',
    excerpt:
      'Dans « Entreprises, Postes & Agents », recrutez parmi plus de 3 000 métiers mondiaux (Comptable, Community Manager, Assistant de Direction, Journaliste Presse, Commercial, Développeur...) ou générez une fiche de poste sur-mesure. Définissez les heures de travail (bureau, continu 24/7, ou sur demande), l’avatar 3D/2D et la classe de risque.',
    keywords: ['agent', 'creer', 'metier', 'recruter', 'poste', 'horaire', '24/7', 'avatar', 'comptable', 'community manager', 'journaliste', 'assistant'],
  },
  {
    id: 'rag-autonomy-levels',
    nodeId: 'agent_creation',
    category: 'agents',
    title: 'Niveaux d’Autonomie (1 à 5) des Employés IA',
    excerpt:
      'Niveau 1 : Assistant guidé (propose seulement). Niveau 2 : Exécutant avec double validation obligatoire. Niveau 3 : Autonome standard (exécute les tâches habituelles et alerte si anomalie). Niveau 4 : Superviseur délégué (peut valider les tâches de ses collègues). Niveau 5 : Directeur d’équipe autonome (pilotage complet encadré).',
    keywords: ['autonomie', 'niveau 1', 'niveau 2', 'niveau 3', 'niveau 4', 'niveau 5', 'superviseur', 'directeur', 'delegation'],
  },

  // --- 4. ÉQUIPE & HIÉRARCHIE ---
  {
    id: 'rag-team-hierarchy',
    nodeId: 'team',
    category: 'team',
    title: 'Mon Équipe : Organigramme & Chaîne de Supervision Directe',
    excerpt:
      'L’espace « Mon Équipe & Hiérarchie » structure les relations entre vos agents. Vous pouvez nommer un agent comme responsable hiérarchique (ex. Directeur Administratif supervisant le Comptable et l’Assistant). En cas d’absence de l’utilisateur, c’est ce responsable qui reçoit et valide les demandes sensibles.',
    keywords: ['equipe', 'organigramme', 'hierarchie', 'responsable', 'superviseur', 'chef', 'manager', 'collaboration', 'chaine de commandement'],
  },

  // --- 5. BUREAU & CHAT IA DES AGENTS ---
  {
    id: 'rag-agent-desk-core',
    nodeId: 'agent_desk',
    category: 'desk',
    title: 'Bureau & Chat IA : Discussions, Réunions & Livrables Téléchargeables',
    excerpt:
      'Le Bureau IA permet de converser en direct avec un agent ou de réunir plusieurs agents dans une table ronde d’équipe. Les agents génèrent de vrais livrables professionnels téléchargeables en 1 clic : PDF certifiés, documents Word (docx), tableurs Excel (xlsx), présentations PowerPoint (pptx) et images PNG.',
    keywords: ['chat', 'bureau', 'reunion', 'equipe', 'livrable', 'pdf', 'word', 'docx', 'excel', 'xlsx', 'powerpoint', 'pptx', 'telecharger'],
  },
  {
    id: 'rag-multilang-audio',
    nodeId: 'agent_desk',
    category: 'desk',
    title: 'Traduction Dynamique 51 Langues & Audio Navigateur 0 Crédit',
    excerpt:
      'Geniis intègre 51 langues avec au moins 4 langues locales et officielles par pays (Fon, Yoruba, Wolof, Haoussa, Lingala, Swahili, Arabe, Français, Anglais, Espagnol, etc.). Tout message tapé ou dicté au micro est détecté en <2 ms. La synthèse vocale intégrée au navigateur lit les réponses gratuitement à 0 crédit consommé.',
    keywords: ['langue', 'traduction', 'audio', 'voix', 'micro', 'gratuit', '0 credit', 'synthese vocale', 'dictee', 'fon', 'yoruba', 'wolof', 'arabe'],
  },
  {
    id: 'rag-agent-desk-orders',
    nodeId: 'agent_desk',
    category: 'desk',
    title: 'Commandes Opérationnelles Directes en Chat (Absence, WhatsAds & Navigation)',
    excerpt:
      'Vous pouvez donner des ordres directs à un agent ou superviseur dans son chat : « passe mon agent Comptable en mode absence jusqu’à vendredi et ouvre WhatsAds ». Le moteur déterministe (0% IA, 0 token) extrait les paramètres, demande les détails manquants par boutons rapides et active le mandat réel instantanément.',
    keywords: ['commande chat', 'ordre direct', 'activer absence', 'ouvrir whatsads', 'passer en absence', 'instruction', 'vendredi'],
  },

  // --- 6. DÉLÉGATION, ABSENCE & 4 LIGNES ROUGES ---
  {
    id: 'rag-delegation-absence',
    nodeId: 'delegation_absence',
    category: 'delegation',
    title: 'Délégation & Absence : Mandats Temporaires & Voyage',
    excerpt:
      'Lors d’un déplacement, voyage ou réunion, activez un mandat d’absence temporaire dans « Délégation & Absence ». 3 modes disponibles : Superviseur Hiérarchique (un agent senior valide), Hybride par Risque (auto-validation A/B, escalade C/D/E), ou Plein Autopilot Encadré. Toutes les interfaces (Web, PC, CMS) sont synchronisées.',
    keywords: ['delegation', 'absence', 'voyage', 'reunion', 'deplacement', 'mandat', 'superviseur', 'autopilot', 'hybride', 'synchronisation'],
  },
  {
    id: 'rag-absence-access-grants',
    nodeId: 'absence_access_grants',
    category: 'delegation',
    title: 'Les 8 Domaines d’Accès Granulaires en Absence',
    excerpt:
      'Pendant votre absence, accordez précisément les accès requis : 1) Missions Proactives 24/7, 2) Coffre & Devis, 3) Sites Web CMS (WordPress/Shopify), 4) Réseaux Sociaux, 5) Messagerie & Support Client, 6) WhatsAds, 7) Logiciels Bureau PC, 8) Atelier SEO. Chaque domaine peut être en mode « Préparation brouillon » ou « Exécution encadrée ».',
    keywords: ['acces', 'domaines', 'permissions', 'coffre', 'cms', 'reseaux', 'messagerie', 'whatsads', 'logiciels pc', 'seo', 'droits'],
  },
  {
    id: 'rag-red-lines-halt',
    nodeId: 'delegation_absence',
    category: 'delegation',
    title: 'Les 4 Lignes Rouges Inviolables & Bouton Clé HALT',
    excerpt:
      'Même en mode absence totale, 4 actions sont mathématiquement impossibles pour les agents : 1) Aucune suppression de compte ou organisation, 2) Aucun changement de mot de passe ou 2FA, 3) Aucun export massif de base de données, 4) Aucun virement bancaire irréversible. Le bouton d’urgence HALT gèle instantanément toutes les opérations.',
    keywords: ['lignes rouges', 'securite', 'halt', 'gel d urgence', 'virement', 'suppression', 'mot de passe', 'export', 'protection'],
  },

  // --- 7. MISSIONS, VALIDATIONS & RISQUES A-E ---
  {
    id: 'rag-risk-matrix',
    nodeId: 'permissions_risks',
    category: 'governance',
    title: 'Matrice de Risques A–E & Approbations Obligatoires',
    excerpt:
      'Classe A : Lecture seule et analyse interne (0 risque). Classe B : Création de brouillons internes. Classe C : Communications externes soumises à accord. Classe D : Opérations financières et modifications de contenu en ligne (validation humaine obligatoire). Classe E : Changements d’infrastructure critiques protégés par code 2FA.',
    keywords: ['matrice risque', 'classe a', 'classe b', 'classe c', 'classe d', 'classe e', 'validation humaine', 'approbation', '2fa'],
  },
  {
    id: 'rag-missions-queue',
    nodeId: 'missions',
    category: 'governance',
    title: 'Missions & Validations : Gestion de la File d’Attente',
    excerpt:
      'Toutes les tâches exigeant votre accord apparaissent dans « Missions & Validations ». Chaque fiche détaille l’objectif, l’agent responsable, le coût en crédits, les étapes franchies et le livrable. Vous pouvez cliquer sur « Valider l’exécution », « Demander une correction » ou « Rejeter ».',
    keywords: ['missions', 'file d attente', 'validations', 'approuver', 'rejeter', 'corriger', 'checkpoint', 'livrable'],
  },

  // --- 8. ENTRAÎNEMENT & MÉMOIRE OS ---
  {
    id: 'rag-agent-training',
    nodeId: 'agent_training',
    category: 'training',
    title: 'Entraînement des Agents, Mémoire OS & Syllabi Pédagogiques',
    excerpt:
      'Chaque agent dispose d’une Mémoire OS persistante composée de 3 registres : 1) Les Faits (historique, coordonnées, règles de l’entreprise), 2) Les Procédures (méthodes de calcul, chartes éditoriales), 3) Les Préférences (style de communication, formules de politesse). Vous pouvez aussi lui affecter des cours et syllabi structurés.',
    keywords: ['entrainement', 'memoire os', 'faits', 'procedures', 'preferences', 'syllabi', 'apprentissage', 'cours'],
  },

  // --- 9. SUPERVISION, TÉLÉMÉTRIE & CONTRÔLE ---
  {
    id: 'rag-control-supervision',
    nodeId: 'control',
    category: 'control',
    title: 'Supervision & Contrôle : Télémétrie en Direct & Coupe-Circuit',
    excerpt:
      'L’espace « Supervision & Activité » affiche en temps réel les battements de cœur des agents, la mémoire allouée et le journal d’audit des actions exécutées. En cas d’erreurs consécutives sur une mission, un coupe-circuit automatique suspend l’agent pour protéger vos crédits.',
    keywords: ['supervision', 'telemetrie', 'battement de coeur', 'audit', 'journal', 'coupe circuit', 'securite', 'activite'],
  },

  // --- 10. STUDIOS SPÉCIALISÉS (RÉPÉTITEUR, ENSEIGNANT, CRÉATIF, SEO, DEV) ---
  {
    id: 'rag-tutor-studio',
    nodeId: 'tutor',
    category: 'studios',
    title: 'Studio Répétiteur Pédagogique : Devoirs, Quiz & Suivi des Élèves',
    excerpt:
      'Dédié aux cours de soutien et à l’apprentissage, ce studio permet à l’agent tuteur de créer des exercices adaptés au niveau de l’élève (Primaire au Supérieur), de corriger les devoirs avec explications pas-à-pas et de générer des quiz interactifs avec rapport de progrès pour les parents.',
    keywords: ['repetiteur', 'tuteur', 'soutien scolaire', 'eleve', 'devoirs', 'quiz', 'revisions', 'pedagogie', 'cours'],
  },
  {
    id: 'rag-teacher-assistant',
    nodeId: 'teacher',
    category: 'studios',
    title: 'Studio Assistant Enseignant : Plans de Cours & Évaluations',
    excerpt:
      'Aide les professeurs et formateurs à concevoir des séquences didactiques, des fiches de travaux dirigés (TD), des grilles d’évaluation critériées et des barèmes d’examen conformes aux programmes officiels.',
    keywords: ['enseignant', 'professeur', 'plan de cours', 'evaluation', 'bareme', 'examen', 'td', 'pedagogique'],
  },
  {
    id: 'rag-creative-studio',
    nodeId: 'creative',
    category: 'studios',
    title: 'Studio Création & Studio Média IA (Image HD, Vidéo MP4, Avatar, 3D, Musique, Montage)',
    excerpt:
      'Le module « Studios Créatifs » regroupe 3 espaces complémentaires : (1) « Studio Média IA » pour créer de vrais médias haute qualité — Images HD & graphisme (Flux Schnell rapide/éco, Flux Pro 1.1 rendu photo studio, Ideogram V3 texte net pour affiches et logos, Gemini Studio Image HD), Vidéos MP4 (Wan 2.1 économique, Kling 1.6 Pro réalisme publicitaire, Veo 3 Fast qualité cinéma), Avatars parlants & synchro labiale (LivePortrait animation photo, Kling LipSync Pro sur fond vidéo déjà tourné), 3D (Trellis photo vers .GLB, Tripo3D v2.5 textures détaillées, Script Blender .py gratuit à 0 crédit pour votre ordinateur), Musique & Chansons (ACE-Step économique, MiniMax Music qualité studio) et Voix/Montage (sous-titres automatiques SRT, projet de montage .xml importable dans Premiere Pro / DaVinci Resolve à 0 crédit) ; (2) « Atelier Mode 3D » ; (3) « Storyboards & Exports » (SVG, PPTX, Word/PDF).',
    keywords: ['studio creatif', 'studio media ia', 'visuels', 'images', 'image hd', 'flux', 'ideogram', 'video', 'mp4', 'wan', 'kling', 'veo', 'avatar', 'lipsync', '3d', 'glb', 'blender', 'musique', 'chanson', 'whisper', 'srt', 'premiere', 'davinci', 'xml', 'bannieres', 'formats', '9:16', '1:1', '16:9'],
  },
  {
    id: 'rag-seo-studio',
    nodeId: 'seo_studio',
    category: 'studios',
    title: 'Studio SEO & Audit de Référencement Google',
    excerpt:
      'Analyse les balises Title, Meta Description, hiérarchie H1-H6, maillage interne et vitesse de chargement. Génère automatiquement le balisage sémantique Schema.org (JSON-LD Organization, Product, SoftwareApplication) et les sitemaps XML optimisés.',
    keywords: ['seo', 'referencement', 'google', 'audit seo', 'meta description', 'title', 'schema.org', 'json-ld', 'sitemap'],
  },
  {
    id: 'rag-dev-studio',
    nodeId: 'dev_studio',
    category: 'studios',
    title: 'Studio Développeur Full-Stack : Code, Git & API Sandbox',
    excerpt:
      'Génère, relit et teste des composants React, TypeScript, Node.js, Python et requêtes SQL. Permet de créer des connecteurs personnalisés, de tester des webhooks et d’exécuter des scripts dans un bac à sable isolé.',
    keywords: ['dev studio', 'developpeur', 'code', 'typescript', 'react', 'node', 'python', 'sql', 'api', 'sandbox', 'webhook'],
  },

  // --- 11. INTÉGRATIONS & AUTOMATISATIONS ---
  {
    id: 'rag-integrations-catalog',
    nodeId: 'integrations',
    category: 'integrations',
    title: 'Catalogue des 3 000+ Intégrations : CMS, CRM & Messageries',
    excerpt:
      'Connectez vos logiciels existants en quelques clics : CMS (WordPress REST API, WooCommerce, Shopify), réseaux sociaux (Facebook Pages, Instagram Pro, TikTok Ads), passerelles de paiement (FedaPay, Wave, CinetPay, Stripe, PayPal) et webhooks personnalisés avec signature HMAC.',
    keywords: ['integrations', 'connecteurs', '3000', 'wordpress', 'woocommerce', 'shopify', 'fedapay', 'wave', 'cinetpay', 'stripe', 'crm'],
  },
  {
    id: 'rag-nextgen-automations',
    nodeId: 'nextgen_hub',
    category: 'automations',
    title: 'Hub Next-Gen & Automations : Déclencheurs Multi-Agents & Crons',
    excerpt:
      'Orchestrez des flux de travail autonomes : par exemple, dès qu’un journaliste publie un article, le community manager crée automatiquement les visuels pour WhatsAds et le commercial prépare le message pour les clients VIP. Planifiez des exécutions récurrentes par calendrier ou cron.',
    keywords: ['nextgen', 'automatisations', 'flux', 'declencheurs', 'crons', 'multi agents', 'evenements', 'workflows'],
  },

  // --- 12. LOGICIELS BUREAU PC/MAC & APPAREILS COMPAGNONS ---
  {
    id: 'rag-runtime-desktop',
    nodeId: 'runtime',
    category: 'runtime',
    title: 'Logiciels Bureau PC/Mac & Appareils Compagnons (Snapshots & Restauration)',
    excerpt:
      'Téléchargez l’application bureau pour Windows (EXE/MSI), macOS (DMG) ou Android (APK). Après appairage par code sécurisé à 6 chiffres, vos employés IA peuvent exécuter des tâches bureautiques directement sur votre ordinateur, avec création automatique d’un point de restauration avant chaque action.',
    keywords: ['logiciel bureau', 'pc', 'mac', 'windows', 'android', 'compagnon', 'appareil', 'snapshot', 'restauration', 'appairage'],
  },

  // --- 13. MODÈLES IA, BYOM & CRÉDITS ---
  {
    id: 'rag-byom-models',
    nodeId: 'byom',
    category: 'billing',
    title: 'Moteurs IA & Clé Personnalisée BYOM (0 Crédit Facturé par Geniis)',
    excerpt:
      'Dans « Moteurs & Modèles IA (BYOM) », renseignez votre propre clé d’API (OpenAI, Anthropic Claude, Google Gemini, Groq, Mistral ou serveur local Ollama). Vos employés IA utilisent directement votre clé sans aucun prélèvement de crédits sur Geniis.',
    keywords: ['byom', 'cle api', 'openai', 'gemini', 'anthropic', 'mistral', 'groq', 'ollama', '0 credit', 'gratuit', 'modele ia'],
  },
  {
    id: 'rag-credits-economy',
    nodeId: 'payments',
    category: 'billing',
    title: 'Crédits, Forfaits, Mode Économie & Pass Illimité 24h',
    excerpt:
      'Geniis Copilote coûte 0 crédit. Pour vos employés IA, profitez du Forfait Gratuit avec crédits offerts, du Pass Illimité 24h (idéal pour un pic de production ponctuel sans abonnement récurrent), ou des forfaits Pro et Entreprise. Recharges disponibles en FCFA par Mobile Money et en Carte bancaire.',
    keywords: ['credits', 'forfaits', 'pass 24h', 'mode economie', 'mobile money', 'tarifs', 'recharge', 'paiement', 'facturation'],
  },

  // --- 14. COFFRE DOCUMENTAIRE & PARAMÈTRES SITE ---
  {
    id: 'rag-vault-storage',
    nodeId: 'storage',
    category: 'storage',
    title: 'Coffre Documentaire & Hébergement Sécurisé de vos Fichiers',
    excerpt:
      'Tous vos documents et créations (devis, factures, contrats, images HD, vidéos MP4, rushs jusqu’à 250 Mo, objets 3D et musiques) sont conservés dans votre espace privé, sécurisé et strictement isolé des autres comptes. Vous pouvez prévisualiser et télécharger vos fichiers à tout moment via des liens privés temporaires. Les brouillons créés dans le Studio Média IA restent disponibles 14 jours. Pour des raisons de sécurité, aucun détail sur notre infrastructure interne d’hébergement n’est communiqué.',
    keywords: ['coffre', 'documents', 'fichiers', 'stockage', 'hebergement', 'securise', 'confidentialite', 'prive', 'telecharger', 'conservation', '14 jours', 'rush', 'ou sont stockes', 'infrastructure'],
  },
  {
    id: 'rag-site-settings',
    nodeId: 'site_settings',
    category: 'settings',
    title: 'Paramètres du Site, Identité de Marque & RAG Dynamique',
    excerpt:
      'Configurez les mentions légales, la charte graphique, le logo avec détourage intelligent, et supervisez la mémoire RAG du copilote Geniis. L’administrateur peut visualiser l’état de synchronisation de WhatsAds et enrichir la base de connaissances à tout moment.',
    keywords: ['parametres', 'site', 'logo', 'detourage', 'marque', 'mentions legales', 'rag', 'administration', 'supervision'],
  },

  // --- 15. HAUTE COUTURE 3D, BEAUTÉ, MANNEQUINAT & ÉCONOMIE COTONOU ---
  {
    id: 'rag-fashion-couture-3d',
    nodeId: 'fashion_couture_3d',
    category: 'studios',
    title: 'Atelier Mode 3D : Catalogue 10 800+, Détourage Pagne, Sculpture 3D & Patron SVG',
    excerpt:
      'Dans l’Atelier Mode 3D (accessible dans le chat via « Outils » ⋮ ou dans « Studios Créatifs »), importez la photo d’un pagne/tissu : les bordures blanches ou fonds indésirables sont automatiquement détectés et rognés, et un éditeur manuel permet d’exclure logos, textes ou mains avec raccord sans couture. Explorez le Catalogue 10 800+ modèles (20 cultures, classiques du monde et créations inédites + générateur de Fusion 2 cultures), sculptez gratuitement en 3D (épaules, buste, taille, hanches, bas/évasement, longueur, plis, asymétrie, col, ceinture à 0 crédit), retouchez par directive IA, et exportez la capture 3D PNG + le patron plat SVG.',
    keywords: ['pagne', 'wax', 'kanvo', 'kente', 'kita', 'bazin', 'bogolan', 'couture', 'couturier', 'styliste', 'mode', 'modele 3d', 'mannequin 3d', 'patron', 'metrage', 'robe', 'boubou', 'agbada', 'caftan', 'watermark', '10000', '10800', 'catalogue', 'bordure', 'recadrer', 'sculpture', 'hanches', 'evaser', 'fusion'],
  },
  {
    id: 'rag-beauty-modeling',
    nodeId: 'beauty_modeling',
    category: 'studios',
    title: 'Esthétique, Coiffure, Visagisme & Mannequinat (CompCard PNG)',
    excerpt:
      'L’Atelier inclut deux outils 100 % gratuits (0 crédit) : « Coiffure & Visagisme » (coiffures pour tresses, knotless, locks, cheveux 4C, maquillage selon la carnation, onglerie, routine climat tropical et message WhatsApp client) et « Mannequinat & CompCard » (création et export PNG de cartes de casting professionnelles avec portrait, mensurations et droits à l’image).',
    keywords: ['coiffure', 'tresses', 'knotless', 'locks', 'barbier', 'esthetique', 'maquillage', 'onglerie', 'visagisme', 'mannequin', 'casting', 'compcard', 'podium', 'beaute'],
  },
  {
    id: 'rag-fashion-economy-tiers',
    nodeId: 'fashion_economy_tiers',
    category: 'billing',
    title: 'Cascade Économique Atelier (0 / 0,5 / 2 cr.) · Carte bancaire & Mobile Money',
    excerpt:
      'Accessible à Cotonou comme à l’international et pour la diaspora : Palier 0 gratuit (0 cr.) pour le catalogue 10 800+, la sculpture 3D locale, le détourage pagne, le métrage, le patron SVG, le visagisme et la CompCard ; Palier 1 (0,5 cr.) pour un aperçu/retouche IA léger ; Palier 2 (2 cr., confirmation explicite obligatoire) pour un rendu Studio HD sans filigrane. Les Micro-packs Atelier (500 FCFA / 5 cr., 1 000 FCFA / 12 cr., 2 500 FCFA / 35 cr., convertis en FCFA / EUR / USD) ouvrent le paiement réel FeexPay v2 avec choix libre entre Carte bancaire (Visa, Mastercard), Mobile Money (MTN MoMo, Moov Money, Celtiis Cash, Wave, Orange Money), Virement bancaire et Crypto.',
    keywords: ['cotonou', 'economie', 'micro pack', 'fcfa', 'eur', 'usd', 'carte bancaire', 'visa', 'mastercard', 'feexpay', 'mobile money', 'mtn', 'moov', 'celtiis', 'wave', 'orange', 'virement', 'crypto', 'palier 0', 'palier 1', 'palier 2', '0.5 credit', 'cache textile'],
  },
  {
    id: 'rag-media-ai-billing-admin',
    nodeId: 'media_ai_studio',
    category: 'billing',
    title: 'Tarification du Studio Média IA : Devis avant Lancement & Remboursement Automatique 100 %',
    excerpt:
      'Le Studio Média IA fonctionne de façon simple et transparente : (1) avant chaque génération, le coût exact en crédits et en euros s’affiche clairement selon le modèle (Éco, Pro ou Premium), le format et la durée ou quantité choisie ; (2) si un service est temporairement indisponible, aucun crédit n’est prélevé ; (3) en cas d’échec pendant la création, 100 % des crédits engagés sont remboursés automatiquement sur votre solde ; (4) les scripts de montage Premiere Pro / DaVinci (.xml) et les scènes Blender (.py) utilisables sur votre ordinateur sont entièrement gratuits (0 crédit).',
    keywords: ['facturation media', 'prix video', 'prix image', 'prix chanson', 'tarif studio media', 'devis', 'remboursement automatique', 'credits media', 'gratuit', '0 credit'],
  },
  {
    id: 'rag-media-ai-roles-workflows',
    nodeId: 'media_ai_roles',
    category: 'studios',
    title: 'Guide par Poste : Monteur Vidéo, Graphiste, 3D/Blender, Compositeur & Avatar IA',
    excerpt:
      'Voici exactement quel outil choisir selon votre besoin et votre agent métier : • Monteur Vidéo / Réalisateur : créez vos plans vidéo IA avec Wan 2.1 (rapide et économique, 3–10 s), Kling 1.6 Pro (mouvement réaliste, 5–10 s) ou Veo 3 Fast (rendu cinéma, 4–8 s), générez vos sous-titres synchronisés (SRT, 1–60 min), puis exportez gratuitement (0 cr.) un projet de montage (.xml) prêt à ouvrir dans Premiere Pro ou DaVinci Resolve avec vos rushs. • Graphiste / Brand Designer : utilisez Flux Schnell (visuels rapides), Flux Pro 1.1 (photos studio nettes sans déformations), Ideogram V3 (affiches, flyers et logos avec texte propre sans faute) ou Gemini Studio Image HD. • Artiste 3D / Architecte : convertissez une photo en objet 3D (.GLB) avec Trellis 3D, générez un objet texturé à partir de texte avec Tripo3D v2.5, ou téléchargez gratuitement un script Blender (.py, 0 cr.) à lancer sur votre PC. • Compositeur / Producteur Audio : créez des chansons avec paroles et jingles avec ACE-Step (éco) ou MiniMax Music (rendu studio). • Présentateur / Formateur IA : animez une photo avec LivePortrait ou réalisez une synchro labiale sur une vidéo déjà tournée avec Kling LipSync Pro (case de consentement image/voix obligatoire avant lancement).',
    keywords: ['monteur video', 'graphiste', 'artiste 3d', 'compositeur', 'presentateur', 'formateur', 'animer photo', 'remplacer presentateur', 'fond video', 'synchro labiale', 'consentement', 'deepfake', 'rush', 'premiere pro', 'capcut', 'davinci resolve', 'blender', 'tripo3d', 'trellis', 'ace-step', 'minimax music', 'ideogram', 'flux pro', 'flux schnell', 'liveportrait'],
  },
  {
    id: 'rag-official-catalog-media-tab',
    nodeId: 'official_catalog_media',
    category: 'studios',
    title: 'Catalogue Officiel « Moteurs & Modèles IA » : Texte, Images HD, Vidéos, 3D & Audio au même endroit',
    excerpt:
      'Le catalogue officiel « Moteurs & Modèles IA » rassemble désormais toute la puissance de la plateforme en deux onglets clairs : • Onglet « Modèles Texte & Agents » : les moteurs dédiés à la réflexion, la rédaction, la comptabilité, le droit, la pédagogie, le code et l’analyse. • Onglet « Images, Vidéos, 3D & Audio » : tous les modèles de création du Studio Média IA, filtrables par domaine (Images HD, Vidéos IA, Avatar IA, 3D & GLB, Musique, Voix & Montage) et par gamme (Éco, Pro, Premium). Chaque fiche affiche le format de sortie, la rapidité indicative, les points forts, les postes recommandés et le tarif public exact en crédits et en devise (avec accès direct « Utiliser dans Studio Média IA »). Avant toute création, le coût exact est toujours affiché ; si un service est temporairement indisponible, aucun crédit n’est prélevé, et toute erreur est remboursée automatiquement à 100 %.',
    keywords: ['catalogue officiel', 'moteurs et modeles', 'onglet media', 'liste des modeles', 'images videos 3d audio', 'gamme eco pro premium', 'comparer modeles media', 'tarif public', 'remboursement'],
  },
  {
    id: 'rag-agent-specialization-qa',
    nodeId: 'agent_specialization_qa',
    category: 'agents',
    title: 'Spécialisation des Agents par Métier : Bon Moteur, Consignes Complètes & Contrôle Qualité',
    excerpt:
      'Chaque employé IA bénéficie désormais de trois mécanismes concrets pour travailler comme un vrai spécialiste de son métier : (1) Orientation automatique vers le meilleur modèle du domaine : un développeur est dirigé vers le moteur le plus performant en programmation, un comptable vers le moteur le plus fiable en calcul et finance, un juriste vers le plus rigoureux sur les textes, un répétiteur vers le plus pédagogue, et les créatifs vers les bons outils du Studio Média IA — tout en respectant votre abonnement et votre budget. (2) Lecture complète du cahier de poste : l’identité, la méthode étape par étape, les règles locales du pays, les interdits et le format attendu sont lus en entier sans être coupés prématurément ; les très longs documents (manuels, livres, contrats types) restent consultés dans l’espace documentaire de l’agent. (3) Contrôle qualité automatique avant chaque livraison : chacune des 17 grandes familles de métiers applique sa propre grille de vérification avant d’envoyer une réponse ou un fichier (par exemple : cohérence HT + TVA = TTC et devise en comptabilité ; juridiction et validation humaine en droit et santé ; méthode socratique sans réponse brute pour le répétiteur ; cas d’erreur et sécurité en développement ; format, durée, lisibilité et consentement image/voix en vidéo/créatif ; métrage et finitions en couture 3D). Si une information manque ou demande votre accord, l’agent le signale clairement.',
    keywords: ['specialise', 'expert metier', 'meilleur dans son domaine', 'choix automatique modele', 'bon cerveau', 'cahier de poste', 'consignes completes', 'limite texte', 'controle qualite', 'checklist', 'verification avant livraison', 'fiabilite metier', '17 familles'],
  },
  {
    id: 'rag-manual-model-risk-override',
    nodeId: 'manual_model_risk_override',
    category: 'agents',
    title: 'Changer le Modèle IA d’un Poste : Avertissement des Risques & Validation Explicite',
    excerpt:
      'Vous restez toujours libre de choisir un autre modèle que le choix #1 recommandé pour un agent — ou d’utiliser votre propre clé externe — depuis la configuration du poste (« Comparer modèles & coûts »). Pour éviter les mauvaises surprises, dès que vous quittez le modèle recommandé #1, une fenêtre d’avertissement compare côte à côte le modèle recommandé et votre nouveau choix et détaille concrètement les risques : baisse éventuelle de fiabilité sur ce métier (avec écart de pourcentage), surcoût éventuel en crédits par mission et par mois, limites connues du modèle choisi, ou dépendance à une clé externe. Le changement n’est appliqué qu’après avoir coché la case « J’ai compris les risques ci-dessus et j’assume ce choix de modèle pour ce poste ». Tant qu’un choix manuel hors recommandation est actif, un rappel clair reste affiché sur le poste avec un bouton « Revenir en automatique » pour rétablir instantanément le meilleur modèle recommandé.',
    keywords: ['changer de modele', 'choisir un autre modele', 'risque changement modele', 'avertissement modele', 'confirmer choix modele', 'jassume', 'revenir en automatique', 'hors recommandation', 'comparer modeles et couts', 'fiabilite plus faible', 'surcout'],
  },
  {
    id: 'rag-media-b2-r2-architecture',
    nodeId: 'storage',
    category: 'storage',
    title: 'Confidentialité & Détails Techniques Internes',
    excerpt:
      'Pour garantir la sécurité et la protection des données de tous nos clients, nous ne communiquons aucune information technique interne sur notre hébergement, nos fournisseurs de stockage, nos bases de données ou notre architecture serveur. Vos fichiers, médias et créations sont simplement conservés de manière sécurisée et privée dans votre espace personnel (brouillons du Studio Média IA conservés 14 jours), et vous pouvez les télécharger ou les supprimer à tout moment.',
    keywords: ['stockage', 'hebergement', 'serveur', 'base de donnees', 'infrastructure', 'architecture', 'fournisseur', 'backblaze', 'cloudflare', 'supabase', 'r2', 'b2', 's3', 'api interne', 'cle api', 'comment cest stocke', 'ou sont stockees les videos', 'technique'],
  },
];

function normalizeRagText(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Loads custom RAG docs saved by Admin on disk.
 */
async function ensureCustomRagLoaded(): Promise<void> {
  if (diskCustomRagLoaded) return;
  diskCustomRagLoaded = true;
  try {
    const raw = await fs.readFile(CUSTOM_RAG_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as PublicRagDoc[];
    if (Array.isArray(parsed)) {
      for (const d of parsed) {
        if (d && d.id) memCustomRagDocs.set(d.id, d);
      }
    }
  } catch {
    if (isR2Configured()) {
      const s3Docs = await getJsonFromStorage<PublicRagDoc[]>('jarvis/custom-rag-docs.json');
      if (Array.isArray(s3Docs)) {
        for (const d of s3Docs) {
          if (d && d.id) memCustomRagDocs.set(d.id, d);
        }
      }
    }
  }
}

/**
 * Adds or updates a custom RAG doc from the Admin panel.
 */
export async function addCustomAdminRagDoc(doc: {
  title: string;
  excerpt: string;
  category?: string;
  keywords?: string[];
  nodeId?: string;
}): Promise<PublicRagDoc> {
  await ensureCustomRagLoaded();
  const id = `custom-rag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newDoc: PublicRagDoc = {
    id,
    nodeId: doc.nodeId || 'site_settings',
    category: doc.category || 'admin_custom',
    title: doc.title.trim(),
    excerpt: doc.excerpt.trim(),
    keywords: Array.isArray(doc.keywords) && doc.keywords.length > 0 ? doc.keywords : doc.title.toLowerCase().split(' ').filter((w) => w.length >= 3),
  };
  memCustomRagDocs.set(id, newDoc);

  if (isR2Configured()) {
    void putJsonToStorage('jarvis/custom-rag-docs.json', Array.from(memCustomRagDocs.values()));
  }

  try {
    await fs.mkdir(path.dirname(CUSTOM_RAG_FILE), { recursive: true });
    await fs.writeFile(CUSTOM_RAG_FILE, JSON.stringify(Array.from(memCustomRagDocs.values()), null, 2), 'utf-8');
  } catch {
    // non blocking
  }

  // Also push to Supabase public knowledge table if ready
  const admin = getSupabaseAdmin();
  if (admin) {
    void (async () => {
      try {
        const { error } = await admin.from('jarvis_public_knowledge').upsert({
          id: newDoc.id,
          node_id: newDoc.nodeId,
          category: newDoc.category,
          title: newDoc.title,
          excerpt: newDoc.excerpt,
          keywords: newDoc.keywords,
          updated_at: new Date().toISOString(),
        });
        if (error && !isMissingSchemaTableError(error)) {
          console.warn('[JarvisRAG] Échec sauvegarde jarvis_public_knowledge:', error.message);
        }
      } catch (err: any) {
        console.warn('[JarvisRAG] Erreur réseau sauvegarde jarvis_public_knowledge:', err?.message || err);
      }
    })();
  }

  return newDoc;
}

/**
 * Admin diagnostic stats for Geniis Copilot & WhatsAds integration.
 */
export async function getRagKnowledgeStats(): Promise<{
  totalDocsCount: number;
  whatsadsStatus: WhatsAdsLivePlatformInfo;
  categories: Record<string, number>;
  liveDomain: string;
}> {
  await ensureCustomRagLoaded();
  const allDocs = [...PUBLIC_JARVIS_RAG_DOCS, ...Array.from(memCustomRagDocs.values())];
  const categories: Record<string, number> = {};
  for (const d of allDocs) {
    categories[d.category] = (categories[d.category] || 0) + 1;
  }
  return {
    totalDocsCount: allDocs.length,
    whatsadsStatus: liveWhatsAdsInfo,
    categories,
    liveDomain: liveWhatsAdsInfo.liveDomain,
  };
}

/**
 * Espace Public / RAG Global strictement isolé (aucune donnée privée utilisateur ou organisation).
 */
export async function searchPublicJarvisRag(
  query: string,
  targetLanguage: SupportedLanguage = 'fr',
): Promise<{
  results: Array<{ id: string; nodeId: string; title: string; excerpt: string; score: number }>;
  source: 'public_sql_rag' | 'public_inverted_index';
  activeWhatsAdsUrl: string;
}> {
  await ensureCustomRagLoaded();
  const cleanQuery = (query || '').trim();
  const qNorm = normalizeRagText(cleanQuery);
  const qTokens = qNorm.split(' ').filter((w) => w.length >= 2);
  let source: 'public_sql_rag' | 'public_inverted_index' = 'public_inverted_index';

  // Pool of built-in + custom admin docs
  const allPublicDocs = [...PUBLIC_JARVIS_RAG_DOCS, ...Array.from(memCustomRagDocs.values())];

  // Try optional PostgreSQL / Supabase public Full-Text Search (only public table, never org tables)
  const admin = getSupabaseAdmin();
  let matchedDocs: Array<{ id: string; nodeId: string; title: string; excerpt: string; score: number }> = [];

  if (admin && qNorm.length >= 3) {
    try {
      const { data, error } = await admin
        .from('jarvis_public_knowledge')
        .select('id, node_id, title, excerpt')
        .textSearch('search_vector', qTokens.slice(0, 6).join(' | '), { type: 'plain', config: 'simple' })
        .limit(4);
      if (!error && Array.isArray(data) && data.length > 0) {
        source = 'public_sql_rag';
        matchedDocs = data.map((row: any, idx: number) => ({
          id: String(row.id),
          nodeId: String(row.node_id || 'agent_desk'),
          title: String(row.title),
          excerpt: String(row.excerpt),
          score: 12 - idx,
        }));
      }
    } catch {
      // Fallback transparently to built-in inverted index
    }
  }

  if (matchedDocs.length === 0) {
    const scored = allPublicDocs.map((doc) => {
      const haystack = normalizeRagText(`${doc.title} ${doc.excerpt} ${doc.keywords.join(' ')}`);
      let score = 0;
      for (const tok of qTokens) {
        if (doc.keywords.some((k) => normalizeRagText(k).includes(tok))) score += 4;
        else if (haystack.includes(tok)) score += 1.8;
      }
      return { id: doc.id, nodeId: doc.nodeId, title: doc.title, excerpt: doc.excerpt, score };
    })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
    matchedDocs = scored;
  }

  // Ensure dynamic domain replacement on WhatsAds excerpts
  matchedDocs = matchedDocs.map((d) => ({
    ...d,
    excerpt: d.excerpt.replace(/https:\/\/whatsads\.onrender\.com/g, activeWhatsAdsBaseUrl),
  }));

  if (matchedDocs.length > 0 && targetLanguage !== 'fr') {
    const toTranslate: string[] = [];
    for (const d of matchedDocs) {
      toTranslate.push(d.title, d.excerpt);
    }
    const tr = await translateUiBatch(targetLanguage, toTranslate).catch(() => null);
    if (tr?.translations) {
      matchedDocs = matchedDocs.map((d) => ({
        ...d,
        title: tr.translations[d.title] || d.title,
        excerpt: tr.translations[d.excerpt] || d.excerpt,
      }));
    }
  }

  return { results: matchedDocs, source, activeWhatsAdsUrl: activeWhatsAdsBaseUrl };
}

async function ensurePrivateDiskLoaded(): Promise<void> {
  if (diskContinuityLoaded) return;
  diskContinuityLoaded = true;
  try {
    const raw = await fs.readFile(PRIVATE_CONTINUITY_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, PrivateContinuityRecord>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && v.userId && v.organizationId) {
          memPrivateContinuity.set(k, v);
        }
      }
    }
  } catch {
    // first run
  }
}

async function flushPrivateContinuityDisk(): Promise<void> {
  try {
    await fs.mkdir(path.dirname(PRIVATE_CONTINUITY_FILE), { recursive: true });
    const obj = Object.fromEntries(Array.from(memPrivateContinuity.entries()).slice(-500));
    await fs.writeFile(PRIVATE_CONTINUITY_FILE, JSON.stringify(obj), 'utf-8');
  } catch {
    // non-blocking
  }
}

function scopeKey(userId: string, organizationId: string): string {
  return `${userId}::${organizationId}`;
}

/**
 * Espace Privé Utilisateur : strictement cloisonné par (userId, organizationId) + RLS.
 */
export async function getPrivateJarvisContinuity(
  userId: string,
  organizationId: string,
): Promise<PrivateContinuityRecord | null> {
  await ensurePrivateDiskLoaded();
  const key = scopeKey(userId, organizationId);
  const cached = memPrivateContinuity.get(key);
  if (cached) return cached;

  const admin = getSupabaseAdmin();
  if (admin && UUID_RE.test(userId)) {
    try {
      const { data, error } = await admin
        .from('jarvis_user_continuity')
        .select('*')
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (error && !isMissingSchemaTableError(error)) {
        console.warn('[JarvisContinuity] Lecture DB échouée:', error.message);
      }
      if (!error && data) {
        const rec: PrivateContinuityRecord = {
          userId,
          organizationId,
          lastSection: data.last_section || undefined,
          lastStepLabel: data.last_step_label || undefined,
          draftAgentRole: data.draft_agent_role || undefined,
          fluencyScore: Number(data.fluency_score ?? 80),
          preferredVoiceEnabled: Boolean(data.preferred_voice_enabled),
          customMacros: Array.isArray(data.custom_macros) ? data.custom_macros : [],
          updatedAt: data.updated_at || new Date().toISOString(),
        };
        memPrivateContinuity.set(key, rec);
        return rec;
      }
    } catch (err: any) {
      console.warn('[JarvisContinuity] Erreur lecture DB:', err?.message || err);
    }
  }
  return null;
}

export async function savePrivateJarvisContinuity(
  userId: string,
  organizationId: string,
  patch: Partial<Omit<PrivateContinuityRecord, 'userId' | 'organizationId'>>,
): Promise<PrivateContinuityRecord> {
  await ensurePrivateDiskLoaded();
  const key = scopeKey(userId, organizationId);
  const prev = await getPrivateJarvisContinuity(userId, organizationId);
  const next: PrivateContinuityRecord = {
    userId,
    organizationId,
    lastSection: patch.lastSection ?? prev?.lastSection,
    lastStepLabel: patch.lastStepLabel ?? prev?.lastStepLabel,
    draftAgentRole: patch.draftAgentRole ?? prev?.draftAgentRole,
    fluencyScore:
      typeof patch.fluencyScore === 'number'
        ? Math.max(0, Math.min(100, Math.round(patch.fluencyScore)))
        : prev?.fluencyScore ?? 80,
    preferredVoiceEnabled:
      patch.preferredVoiceEnabled !== undefined
        ? Boolean(patch.preferredVoiceEnabled)
        : prev?.preferredVoiceEnabled ?? false,
    customMacros: Array.isArray(patch.customMacros)
      ? patch.customMacros.slice(0, 12)
      : prev?.customMacros ?? [],
    updatedAt: new Date().toISOString(),
  };

  memPrivateContinuity.set(key, next);
  void flushPrivateContinuityDisk();

  const admin = getSupabaseAdmin();
  if (admin && UUID_RE.test(userId)) {
    try {
      const { error } = await admin.from('jarvis_user_continuity').upsert(
        {
          user_id: userId,
          organization_id: organizationId,
          last_section: next.lastSection || null,
          last_step_label: next.lastStepLabel || null,
          draft_agent_role: next.draftAgentRole || null,
          fluency_score: next.fluencyScore,
          preferred_voice_enabled: next.preferredVoiceEnabled,
          custom_macros: next.customMacros,
          updated_at: next.updatedAt,
        },
        { onConflict: 'user_id,organization_id' },
      );
      if (error && !isMissingSchemaTableError(error)) {
        console.warn('[JarvisContinuity] Écriture DB échouée:', error.message);
      }
    } catch (err: any) {
      console.warn('[JarvisContinuity] Erreur écriture DB:', err?.message || err);
    }
  }
  return next;
}
