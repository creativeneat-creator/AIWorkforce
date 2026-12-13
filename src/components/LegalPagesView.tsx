import React from 'react';
import { ArrowLeft, FileText, Lock, Scale, ShieldCheck } from 'lucide-react';
import type { SupportedLanguage } from '../shared/types';
import { getUiTexts } from '../lib/i18n';

export type LegalDocTab = 'legal' | 'privacy' | 'terms';

interface LegalPagesViewProps {
  activeTab: LegalDocTab;
  language: SupportedLanguage;
  onSelectTab: (tab: LegalDocTab) => void;
  onBack: () => void;
}

export const LegalPagesView: React.FC<LegalPagesViewProps> = ({
  activeTab,
  language,
  onSelectTab,
  onBack,
}) => {
  const texts = getUiTexts(language, 'simple');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1040px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à la plateforme
          </button>

          <nav className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {[
              { id: 'legal' as const, label: texts.legalNotice },
              { id: 'privacy' as const, label: texts.privacyPolicy },
              { id: 'terms' as const, label: texts.termsOfUse },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === item.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-[1040px] mx-auto px-6 py-12 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-8">
          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-medium text-sky-700 dark:text-sky-400">
              Conformité, gouvernance et transparence contractuelle
            </div>
            <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
              {activeTab === 'legal'
                ? texts.legalNotice
                : activeTab === 'privacy'
                  ? texts.privacyPolicy
                  : texts.termsOfUse}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Universal AI Workforce applique des engagements stricts de confidentialité, de cloisonnement
              d’entreprise et de supervision humaine afin de protéger aussi bien les organisations internationales
              que les particuliers et familles.
            </p>
            <div className="pt-2 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span>Chiffrement de bout en bout</span>
              <span aria-hidden="true">·</span>
              <span>Aucune revente de données</span>
              <span aria-hidden="true">·</span>
              <span>Réversibilité et suppression à la demande</span>
            </div>
          </div>
          <div className="lg:col-span-5 h-48 lg:h-56 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
            <img
              src="/src/assets/images/security_vault_trust_1797193931703.jpg"
              alt="Coffre de protection et de gouvernance des données"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {activeTab === 'legal' && (
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-10 space-y-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <Scale className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>1. Éditeur de la plateforme</h2>
              </div>
              <p>
                La plateforme <strong>Universal AI Workforce</strong> est un service numérique dédié à l’orchestration
                d’équipes intelligentes multi-métiers pour les entreprises, institutions, indépendants et particuliers.
              </p>
              <p>
                Directrice de la publication et coordination opérationnelle : Direction Universal AI Workforce.
                Contact officiel : <span className="font-medium text-slate-900 dark:text-slate-100">legal@universalworkforce.app</span> · Support utilisateurs :{' '}
                <span className="font-medium text-slate-900 dark:text-slate-100">support@universalworkforce.app</span>.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                2. Hébergement et sécurité d’infrastructure
              </h2>
              <p>
                L’ensemble des espaces de travail, documents et archives multimédias est hébergé sur des infrastructures
                hautement sécurisées dotées de redondance géographique, de cloisonnement logique strict entre chaque
                organisation et d’un chiffrement permanent au repos et en transit.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                3. Propriété intellectuelle & contenu client
              </h2>
              <p>
                Tous les documents, créations graphiques, supports pédagogiques, codes et rapports générés ou déposés
                dans votre espace demeurent votre propriété exclusive. L’architecture logicielle, les marques, les
                visuels éditoriaux et les référentiels système restent la propriété de l’éditeur.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                4. Métiers réglementés et responsabilité humaine
              </h2>
              <p>
                Les assistants dédiés aux domaines réglementés (santé, juridique, finance, enseignement) agissent
                exclusivement comme outils d’aide à la préparation, à la structuration et à l’analyse. Ils ne se
                substituent jamais à l’avis, au diagnostic ou à la signature d’un professionnel humain qualifié.
              </p>
            </section>
          </article>
        )}

        {activeTab === 'privacy' && (
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-10 space-y-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <Lock className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>1. Engagement absolu de confidentialité</h2>
              </div>
              <p>
                Vos données professionnelles, scolaires et personnelles vous appartiennent intégralement. Nous ne
                vendons, ne louons et n’exploitons jamais vos fichiers, conversations, copies d’élèves ou documents
                internes à des fins publicitaires ou de revente commerciale.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                2. Données collectées et finalités strictes
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Identité de compte</strong> : nom, adresse e-mail et paramètres de double sécurité afin
                  d’authentifier l’accès à votre espace.
                </li>
                <li>
                  <strong>Espaces et missions</strong> : configuration de vos agents, métiers, horaires et journaux
                  d’approbation pour garantir la traçabilité demandée par votre organisation.
                </li>
                <li>
                  <strong>Coffre documentaire</strong> : fichiers PDF, documents bureautiques et médias téléversés,
                  accessibles uniquement via des liens temporaires signés et vérifiés.
                </li>
                <li>
                  <strong>Langue et devise locales</strong> : détectées localement directement depuis les réglages de
                  votre navigateur sans pistage publicitaire ni appel à des services tiers de géolocalisation.
                </li>
              </ul>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                3. Protection renforcée des mineurs et des données sensibles
              </h2>
              <p>
                Dans le cadre de l’accompagnement scolaire, les profils d’élèves mineurs bénéficient d’un mode de
                supervision parentale et de garde-fous pédagogiques interdisant toute collecte superflue ou tout partage
                non autorisé avec des tiers.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                4. Vos droits (Accès, Export, Rectification, Suppression)
              </h2>
              <p>
                Conformément aux réglementations internationales sur la protection des données (RGPD et cadres
                équivalents), vous pouvez consulter, exporter vos documents ou demander la suppression complète de votre
                compte et de vos archives à tout moment depuis votre espace ou via notre équipe confidentialité.
              </p>
            </section>
          </article>
        )}

        {activeTab === 'terms' && (
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-10 space-y-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <FileText className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>1. Objet et champ d’application</h2>
              </div>
              <p>
                Les présentes Conditions Générales d’Utilisation régissent l’accès aux services de la plateforme
                Universal AI Workforce par tout utilisateur particulier, établissement éducatif ou entreprise.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                2. Gouvernance humaine et limites d’autonomie
              </h2>
              <p>
                L’utilisateur conserve la responsabilité et l’autorité finale sur ses agents et leurs actions. Les
                opérations externes, publications, modifications critiques ou transactions financières sont soumises à un
                mécanisme d’approbation explicite que l’utilisateur s’engage à vérifier avant validation.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                3. Usages autorisés et sécurité
              </h2>
              <p>
                Il est interdit d’utiliser la plateforme pour mener des activités illicites, contourner les mécanismes de
                contrôle d’accès, diffuser des contenus malveillants ou porter atteinte aux droits d’autrui. Tout
                manquement grave entraîne la suspension immédiate de l’espace concerné.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>4. Abonnements, crédits et résiliation</h2>
              </div>
              <p>
                Les forfaits mensuels et packs de crédits sont affichés dans la devise choisie par l’utilisateur. Les
                crédits acquis hors dotation mensuelle restent disponibles sans expiration arbitraire tant que le compte
                est actif. L’utilisateur peut modifier ou résilier son forfait à tout moment sans pénalité.
              </p>
            </section>
          </article>
        )}
      </main>
    </div>
  );
};
