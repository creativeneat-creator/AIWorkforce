import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HelpCircle,
  Megaphone,
  Newspaper,
  Palette,
  Send,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import type { AgentRecord } from '../shared/types.ts';

interface AgentDeskOnboardingGuideProps {
  agent: AgentRecord;
  onTriggerQuickAction: (actionPrompt: string) => void;
  onOpenVaultUpload?: () => void;
}

interface ProfessionOnboardingBlueprint {
  domainLabel: string;
  recommendedDocuments: Array<{ label: string; desc: string; icon: string }>;
  quickStarters: Array<{ title: string; prompt: string; icon: string }>;
  bestPracticeTip: string;
}

export function resolveOnboardingBlueprint(agent: AgentRecord): ProfessionOnboardingBlueprint {
  const combined = `${agent.professionId || ''} ${agent.roleTitle || ''} ${agent.department || ''} ${agent.missionSummary || ''}`.toLowerCase();

  // 1. Comptabilité & Finance
  if (/(comptab|financ|tresorer|factur|fiscal|expert-compt)/i.test(combined)) {
    return {
      domainLabel: 'Pôle Comptabilité & Finance',
      recommendedDocuments: [
        { label: 'Relevés bancaires récents (PDF/CSV)', desc: 'Pour le rapprochement bancaire et l’état de trésorerie', icon: 'file-spreadsheet' },
        { label: 'Factures d’achats et reçus', desc: 'Glissez les reçus scannés pour imputation et calcul de TVA', icon: 'file-text' },
        { label: 'Taux de TVA & Régime fiscal', desc: 'Ex: 18% UEMOA, 20% France, ou franchise en base', icon: 'folder-open' },
      ],
      quickStarters: [
        {
          title: 'Analyser mes factures en attente',
          prompt: 'Bonjour, voici les factures de la semaine. Peux-tu analyser les montants, extraire la TVA et préparer le journal comptable ?',
          icon: 'file-spreadsheet',
        },
        {
          title: 'Établir l’état de trésorerie',
          prompt: 'Peux-tu établir un tableau récapitulatif de ma trésorerie actuelle et calculer le solde prévisionnel du mois ?',
          icon: 'zap',
        },
        {
          title: 'Générer un devis ou relance client',
          prompt: 'Prépare-moi une relance de facture impayée courtoise et ferme, avec les détails légaux et un délai de 48h.',
          icon: 'send',
        },
      ],
      bestPracticeTip: 'Glissez vos factures en photo ou PDF directement dans le chat : l’agent extrait automatiquement les montants et mentions obligatoires.',
    };
  }

  // 2. Presse en ligne & Média
  if (/(presse|journalis|redact|redaction|media|actu|scoop|edito)/i.test(combined)) {
    return {
      domainLabel: 'Pôle Presse en Ligne & Journalisme',
      recommendedDocuments: [
        { label: 'Ligne éditoriale & Thématiques clés', desc: 'Politique, économie, sport, culture, tech ou faits divers', icon: 'newspaper' },
        { label: 'Fils de dépêches ou sources privilégiées', desc: 'Agences de presse, comptes officiels, alertes RSS', icon: 'file-text' },
        { label: 'Charte déontologique & style d’écriture', desc: 'Règles de neutralité, format des titres et citations', icon: 'book-open' },
      ],
      quickStarters: [
        {
          title: 'Scanner l’actualité & proposer 3 sujets',
          prompt: 'Scanne l’actualité chaude du jour selon notre ligne éditoriale et propose-moi 3 sujets prioritaires avec angles percutants.',
          icon: 'newspaper',
        },
        {
          title: 'Rédiger une dépêche / Flash Info urgent',
          prompt: 'Rédige un article complet de 450 mots au format Web sur la dernière information chaude, avec titre SEO et 3 citations sourcées.',
          icon: 'zap',
        },
        {
          title: 'Décliner un article en carrousel & réseaux',
          prompt: 'Prends le dernier article et prépare un texte d’accroche percutant pour Statut WhatsApp Info, LinkedIn et Telegram avec hashtags.',
          icon: 'megaphone',
        },
      ],
      bestPracticeTip: 'En mode voyage, vous pouvez confier la validation des articles au Rédacteur en Chef IA pour que le site reste alimenté 24h/24.',
    };
  }

  // 3. Community Management & Marketing Digital
  if (/(community|reseaux|marketing|social|growth|publi|campagne)/i.test(combined)) {
    return {
      domainLabel: 'Pôle Marketing & Réseaux Sociaux',
      recommendedDocuments: [
        { label: 'Logo, couleurs et visuels de l’offre', desc: 'Photos de vos produits ou services pour le Studio Créatif', icon: 'palette' },
        { label: 'Lien de vos réseaux (WhatsApp, TikTok, FB)', desc: 'Pour calibrer les accroches et formats natifs', icon: 'megaphone' },
        { label: 'Offre du moment & Cible prioritaire', desc: 'Ex: promo -20%, nouvelle formation, lancement de produit', icon: 'file-text' },
      ],
      quickStarters: [
        {
          title: 'Créer le calendrier de la semaine (5 posts)',
          prompt: 'Génère un planning de publication complet pour les 5 prochains jours (Statuts WhatsApp, TikTok et Facebook) avec thèmes et accroches.',
          icon: 'calendar',
        },
        {
          title: 'Créer une affiche & texte promo WhatsApp',
          prompt: 'Crée un visuel percutant au format 9:16 et un texte convaincant pour promouvoir notre offre principale sur Statut WhatsApp.',
          icon: 'palette',
        },
        {
          title: 'Booster une annonce avec WhatsAds',
          prompt: 'Prépare une annonce publicitaire haute conversion prête pour WhatsAds avec accroche choc et ciblage local.',
          icon: 'megaphone',
        },
      ],
      bestPracticeTip: 'Utilisez le bouton « Booster WhatsAds » en haut du chat pour pré-remplir et lancer vos campagnes publicitaires directement.',
    };
  }

  // 4. Secrétariat & Assistant de bureau
  if (/(secretar|assist|bureau|coordinat|administrat)/i.test(combined)) {
    return {
      domainLabel: 'Pôle Secrétariat & Assistanat de Bureau',
      recommendedDocuments: [
        { label: 'Modèles de courriers & documents types', desc: 'En-têtes, formulaires administratifs ou trames habituelles', icon: 'file-text' },
        { label: 'Coordonnées des partenaires & clients réguliers', desc: 'Pour les prises de contact et relances téléphoniques/email', icon: 'folder-open' },
        { label: 'Planning & calendrier de l’équipe', desc: 'Pour synchroniser les réunions et ordres du jour', icon: 'calendar' },
      ],
      quickStarters: [
        {
          title: 'Classer & résumer les documents déposés',
          prompt: 'Prends les derniers documents ajoutés au coffre, classe-les par catégorie et prépare-moi une note de synthèse claire.',
          icon: 'folder-open',
        },
        {
          title: 'Rédiger un compte-rendu de réunion',
          prompt: 'Rédige un compte-rendu officiel structuré (Participants, Décisions prises, Plan d’action et échéances) pour notre réunion.',
          icon: 'file-text',
        },
        {
          title: 'Préparer un courrier / convention officielle',
          prompt: 'Rédige une lettre officielle de proposition de partenariat avec conditions claires et formule de politesse adaptée.',
          icon: 'send',
        },
      ],
      bestPracticeTip: 'L’assistant peut aussi surveiller vos e-mails ou préparer l’ordre du jour des réunions d’équipe multi-agents.',
    };
  }

  // 5. Répétiteur Scolaire & Pédagogie
  if (/(repetiteur|enseign|tuteur|prof|pedagog|ecole|cours)/i.test(combined)) {
    return {
      domainLabel: 'Pôle Éducation & Soutien Scolaire',
      recommendedDocuments: [
        { label: 'Photos ou PDF des leçons et devoirs', desc: 'Glissez les exercices du jour pour analyse pédagogique', icon: 'file-text' },
        { label: 'Classe et programme officiel suivi', desc: 'Ex: 3ème, Terminale, Université (Programme Bénin, Côte d’Ivoire, France...)', icon: 'book-open' },
      ],
      quickStarters: [
        {
          title: 'Expliquer le cours avec méthode socratique',
          prompt: 'Explique-moi la leçon étape par étape en me posant des questions guides sans me donner directement la solution finale.',
          icon: 'book-open',
        },
        {
          title: 'Créer un quiz de révision de 5 questions',
          prompt: 'Génère un quiz interactif de 5 questions progressives pour tester ma compréhension du chapitre actuel.',
          icon: 'zap',
        },
        {
          title: 'Bilan de progression pour les parents',
          prompt: 'Rédige un bilan pédagogique factuel et bienveillant résumant les acquis du jour et les points à renforcer.',
          icon: 'file-spreadsheet',
        },
      ],
      bestPracticeTip: 'Le répétiteur ne donne jamais la réponse toute faite : il guide l’élève pour qu’il comprenne la méthode par lui-même.',
    };
  }

  // 6. Commerce, Artisanat, BTP & Services
  if (/(artisan|btp|chantier|commerce|boutique|immobil|logist)/i.test(combined)) {
    return {
      domainLabel: 'Pôle Commerce, Artisanat & Services Terrain',
      recommendedDocuments: [
        { label: 'Catalogue produits ou tarifs des prestations', desc: 'Pour le chiffrage rapide des devis et gestion du stock', icon: 'file-spreadsheet' },
        { label: 'Zones géographiques & délais de livraison', desc: 'Villes desservies, frais de port et conditions de règlement', icon: 'folder-open' },
      ],
      quickStarters: [
        {
          title: 'Chiffrer un devis artisanat / BTP',
          prompt: 'Calcule un devis structuré et professionnel avec fournitures, main-d’œuvre estimée et conditions d’acompte.',
          icon: 'file-spreadsheet',
        },
        {
          title: 'Fiche produit e-commerce attractive',
          prompt: 'Rédige une fiche descriptive irrésistible pour mon produit, optimisée pour WhatsApp Business et les ventes en ligne.',
          icon: 'zap',
        },
        {
          title: 'Relance des devis non signés',
          prompt: 'Prépare un message courtois et rassurant pour relancer les prospects qui n’ont pas encore validé leur devis.',
          icon: 'send',
        },
      ],
      bestPracticeTip: 'Le Chasseur de Clients analyse en continu les demandes locales pour vous aider à convertir les prospects hésitants.',
    };
  }

  // 7. Défaut / Ingénierie / Métiers généraux
  return {
    domainLabel: `Pôle ${agent.department || 'Opérations & Métiers'}`,
    recommendedDocuments: [
      { label: 'Directives de travail & objectifs du poste', desc: 'Vos consignes permanentes ou processus internes', icon: 'book-open' },
      { label: 'Documents de travail existants (PDF, Word, Excel)', desc: 'Pour que l’agent s’adapte à votre contexte d’entreprise', icon: 'folder-open' },
    ],
    quickStarters: [
      {
        title: 'Faire le point sur mes priorités',
        prompt: `Bonjour ${agent.name}, quelles sont tes priorités pour notre poste (${agent.roleTitle}) aujourd’hui ?`,
        icon: 'zap',
      },
      {
        title: 'Produire un livrable professionnel complet',
        prompt: 'Prépare-moi un document de synthèse opérationnel prêt à l’emploi au format PDF avec plan d’action.',
        icon: 'file-text',
      },
      {
        title: 'Planifier les missions de la semaine',
        prompt: 'Établis la feuille de route des tâches à exécuter pour cette semaine avec ordre de priorité.',
        icon: 'calendar',
      },
    ],
    bestPracticeTip: 'Vous pouvez modifier à tout moment les consignes permanentes de cet agent depuis l’organigramme ou dans le volet latéral.',
  };
}

export const AgentDeskOnboardingGuide: React.FC<AgentDeskOnboardingGuideProps> = ({
  agent,
  onTriggerQuickAction,
  onOpenVaultUpload,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const blueprint = resolveOnboardingBlueprint(agent);

  return (
    <div className="mx-4 sm:mx-6 my-3 rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-gradient-to-r from-sky-50/70 via-indigo-50/50 to-white dark:from-slate-900/90 dark:via-sky-950/30 dark:to-slate-900 shadow-sm overflow-hidden text-xs transition-all">
      {/* Header bar toggle */}
      <div className="px-4 py-2.5 flex items-center justify-between gap-3 border-b border-sky-100 dark:border-sky-900/40 bg-sky-100/40 dark:bg-sky-900/20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center font-bold shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
            Guide de Prise de Poste : {agent.name} · {agent.roleTitle}
          </span>
          <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-200/60 dark:bg-sky-800/50 text-sky-800 dark:text-sky-200">
            {blueprint.domainLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
        >
          <span>{isExpanded ? 'Masquer le guide' : 'Afficher le guide'}</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expanded body */}
      {isExpanded && (
        <div className="p-4 space-y-3.5">
          {/* Documents to provide */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-[11px]">
                <FolderOpen className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Documents & données recommandés pour faire démarrer ce poste :
              </span>
              {onOpenVaultUpload && (
                <button
                  type="button"
                  onClick={onOpenVaultUpload}
                  className="text-sky-600 dark:text-sky-400 hover:underline font-semibold text-[10px] inline-flex items-center gap-1"
                >
                  <UploadCloud className="w-3 h-3" />
                  Déposer dans le coffre
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {blueprint.recommendedDocuments.map((doc, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl border border-sky-100 dark:border-sky-900/40 bg-white/80 dark:bg-slate-900/80 space-y-0.5"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100 text-[11px] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                    <span className="truncate">{doc.label}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                    {doc.desc}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Click-to-start action buttons */}
          <div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5 text-[11px]">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              Lancer immédiatement une première mission en 1 clic :
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {blueprint.quickStarters.map((starter, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onTriggerQuickAction(starter.prompt)}
                  className="p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-white dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-400 text-left transition-all active:scale-95 group shadow-2xs"
                >
                  <div className="font-bold text-[11px] text-indigo-700 dark:text-indigo-300 group-hover:text-indigo-900 dark:group-hover:text-indigo-100 flex items-center justify-between">
                    <span>{starter.title}</span>
                    <Send className="w-3 h-3 text-indigo-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-tight">
                    {starter.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Pro-tip banner */}
          <div className="pt-2 border-t border-sky-100 dark:border-sky-900/40 flex items-start gap-2 text-[10.5px] text-slate-600 dark:text-slate-400">
            <HelpCircle className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
            <span>
              <strong>Astuce patron :</strong> {blueprint.bestPracticeTip}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
