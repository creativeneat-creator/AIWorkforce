import React from 'react';
import { ArrowLeft, Building2, FileText, Lock, Scale, ShieldCheck } from 'lucide-react';
import type { SitePublicSettings, SupportedLanguage, ThemeMode } from '../shared/types';
import { getUiTexts } from '../lib/i18n';
import { SmartBrandLogo } from './SmartBrandLogo';

export type LegalDocTab = 'about' | 'legal' | 'privacy' | 'terms';

interface LegalPagesViewProps {
  activeTab: LegalDocTab;
  language: SupportedLanguage;
  onSelectTab: (tab: LegalDocTab) => void;
  onBack: () => void;
  siteSettings?: SitePublicSettings | null;
  theme?: ThemeMode;
}

export const LegalPagesView: React.FC<LegalPagesViewProps> = ({
  activeTab,
  language,
  onSelectTab,
  onBack,
  siteSettings,
  theme = 'light',
}) => {
  const texts = getUiTexts(language, 'simple');
  const brand = siteSettings?.siteName || 'Geniis';
  const legalEmail = siteSettings?.legalEmail || 'legal@geniis.app';
  const supportEmail = siteSettings?.supportEmail || 'support@geniis.app';
  const dpoEmail = siteSettings?.dpoEmail || 'dpo@geniis.app';
  const heroPhoto =
    activeTab === 'about' && siteSettings?.aboutHeroUrl
      ? siteSettings.aboutHeroUrl
      : '/src/assets/images/security_vault_trust_1797193931703.jpg';
  const hasLogo = Boolean(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark);
  const displayMode = siteSettings?.seoConfig?.brandDisplayMode || 'logo_only';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1040px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Retour
            </button>
            {hasLogo && displayMode !== 'name_only' && (
              <SmartBrandLogo
                src={siteSettings?.logoUrl}
                logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                theme={theme}
                alt={brand}
                className="h-8 w-auto max-w-[150px] object-contain hidden sm:block"
              />
            )}
          </div>

          <nav className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {[
              { id: 'about' as const, label: 'À propos' },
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
              {activeTab === 'about'
                ? `Identité & Mission · ${brand} · Groupe Genuis Box`
                : `Conformité, gouvernance et transparence contractuelle · Groupe Genuis Box`}
            </div>
            <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
              {activeTab === 'about'
                ? siteSettings?.legalTexts.aboutHeadline || `À propos de ${brand}`
                : activeTab === 'legal'
                  ? texts.legalNotice
                  : activeTab === 'privacy'
                    ? texts.privacyPolicy
                    : texts.termsOfUse}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeTab === 'about'
                ? siteSettings?.siteDescription ||
                  `${brand} applique des engagements stricts de confidentialité, de cloisonnement d’entreprise et de supervision humaine.`
                : `${brand} applique des engagements stricts de confidentialité, de cloisonnement d’entreprise et de supervision humaine afin de protéger aussi bien les organisations internationales que les particuliers et familles.`}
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
              src={heroPhoto}
              alt={`${brand} · Gouvernance et présentation`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {activeTab === 'about' && (
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-10 space-y-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <Building2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>Notre mission</h2>
              </div>
              <p>
                {siteSettings?.legalTexts.aboutMission ||
                  'Rendre accessibles les meilleurs assistants spécialisés dans tous les métiers du monde avec une gouvernance humaine transparente.'}
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                Vision internationale & souveraineté
              </h2>
              <p>
                {siteSettings?.legalTexts.aboutVision ||
                  'Déployer des équipes autonomes adaptées à la langue, à la devise et aux réalités réglementaires de chaque pays.'}
              </p>
              <p>
                La plateforme propose un accès souple et graduel : un mode Découverte gratuit piloté selon la disponibilité serveur partagée, des options ponctuelles sans engagement (Pass Journée 24h et crédits ciblés pour un modèle IA précis) ainsi que des forfaits professionnels souverains.
              </p>
            </section>

            {siteSettings && (
              <section className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-6">
                <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                  Coordonnées officielles & engagement de service
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">Support & Contact direct</div>
                    <div>Adresse : {siteSettings.physicalAddress}</div>
                    <div>Téléphones : {siteSettings.contactPhone1} · {siteSettings.contactPhone2}</div>
                    <div>WhatsApp : {siteSettings.whatsappNumber}</div>
                    <div>Email : {supportEmail} · {siteSettings.supportHours}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">Règlement & Trésorerie</div>
                    <div>{siteSettings.supportSla} · {siteSettings.hotlineAvailability}</div>
                    <div>Virements : {siteSettings.bankBeneficiary} ({siteSettings.bankName})</div>
                    <div className="font-mono">IBAN : {siteSettings.bankIban}</div>
                    <div className="font-mono">BIC : {siteSettings.bankBic}</div>
                  </div>
                </div>
              </section>
            )}
          </article>
        )}

        {activeTab === 'legal' && (
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-10 space-y-8 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <Scale className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>1. Éditeur de la plateforme</h2>
              </div>
              <p>
                {siteSettings?.legalTexts.legalNoticeIntro ||
                  `La plateforme ${brand} appartient au groupe Genuis Box et est dédiée à l’orchestration d’équipes intelligentes multi-métiers.`}
              </p>
              <p>
                {siteSettings?.legalTexts.legalPublisherDetails || `Éditeur et développement : ${siteSettings?.companyLegalName || brand} (Groupe Genuis Box).`}{' '}
                Ce site appartient au <strong>groupe Genuis Box</strong> et est développé par <strong>{siteSettings?.developerCreditName || 'Genuis Box'}</strong>.{' '}
                Contact officiel : <span className="font-medium text-slate-900 dark:text-slate-100">{legalEmail}</span> · Support utilisateurs :{' '}
                <span className="font-medium text-slate-900 dark:text-slate-100">{supportEmail}</span> · DPO :{' '}
                <span className="font-medium text-slate-900 dark:text-slate-100">{dpoEmail}</span>.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                2. Hébergement et sécurité d’infrastructure
              </h2>
              <p>
                {siteSettings?.legalTexts.legalHostingDetails ||
                  'L’ensemble des espaces de travail, documents et archives multimédias est hébergé sur des infrastructures hautement sécurisées.'}
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                3. Propriété intellectuelle & contenu client
              </h2>
              <p>
                Tous les documents, créations graphiques, supports pédagogiques, codes et rapports générés ou déposés
                dans votre espace demeurent votre propriété exclusive.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                4. Métiers réglementés et responsabilité humaine
              </h2>
              <p>
                Les assistants dédiés aux domaines réglementés (santé, juridique, finance, enseignement) agissent
                exclusivement comme outils d’aide à la préparation et ne se substituent jamais à la validation d’un professionnel humain qualifié.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                5. Disponibilité du service et modes d’accès
              </h2>
              <p>
                L’accès au mode Découverte gratuit s’effectue sans engagement ni dotation fixe de crédits mensuels : sa continuité dépend en temps réel de la capacité serveur disponible. Les détenteurs d’un Pass Journée 24h, de crédits ciblés sur un modèle précis ou d’un forfait payant bénéficient d’un routage dédié prioritaire.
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
                {siteSettings?.legalTexts.privacySummary ||
                  'Vos données professionnelles, scolaires et personnelles vous appartiennent intégralement.'}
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
              </ul>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                3. Confidentialité des traitements IA : Mode Découverte vs Accès Payant / Souverain
              </h2>
              <p>
                Afin de proposer un accès gratuit durable sans facturation, le <strong>Mode Découverte (gratuit)</strong> peut s’appuyer sur des infrastructures partagées ou communautaires qui ne garantissent pas contractuellement l’absence d’utilisation des requêtes pour l’amélioration de leurs modèles. Par prudence, <strong>ne transmettez aucune donnée confidentielle d’entreprise, information médicale, pièce comptable sensible ou donnée personnelle critique</strong> dans le cadre du mode gratuit.
              </p>
              <p>
                À l’inverse, les <strong>forfaits payants</strong>, le <strong>Pass Journée 24h</strong>, les <strong>crédits ciblés sur un modèle précis</strong> et vos propres clés (BYOM) empruntent des voies privées dédiées avec strict engagement de non-exploitation et confidentialité renforcée.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                4. Vos droits (Accès, Export, Rectification, Suppression)
              </h2>
              <p>
                {siteSettings?.legalTexts.privacyDataRetention ||
                  'Vous pouvez consulter, exporter vos documents ou demander la suppression complète de votre compte à tout moment.'}{' '}
                Contact DPO : <span className="font-medium">{dpoEmail}</span>.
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
                {siteSettings?.legalTexts.termsSummary ||
                  `Les présentes Conditions Générales d’Utilisation régissent l’accès aux services de la plateforme ${brand}.`}
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                2. Gouvernance humaine et limites d’autonomie
              </h2>
              <p>
                {siteSettings?.legalTexts.termsGovernance ||
                  'L’utilisateur conserve la responsabilité et l’autorité finale sur ses agents et leurs actions.'}
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
                <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2>3. Forfait Découverte gratuit, Pass 24h, Crédits ciblés et Abonnements</h2>
              </div>
              <p>
                <strong>Forfait Découverte (Gratuit) :</strong> L’accès gratuit ne comporte aucune dotation fixe de crédits mensuels ni garantie de disponibilité permanente. Il fonctionne dynamiquement selon la disponibilité en temps réel du serveur partagé et dans le respect des limites journalières d’usage raisonnable. En période de forte affluence ou de saturation de la capacité gratuite, le service peut limiter ou suspendre temporairement les exécutions gratuites.
              </p>
              <p>
                <strong>Options ponctuelles sans engagement & Abonnements :</strong> L’utilisateur peut à tout moment activer un <strong>Pass Journée 24h</strong>, acheter des <strong>crédits ciblés dédiés à un modèle IA précis</strong> (sans date d’expiration), recharger des packs de crédits permanents ou souscrire à un forfait mensuel. L’utilisateur peut modifier ou résilier son abonnement à tout moment sans pénalité.
              </p>
            </section>

            <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-6">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                4. Mode Économie (Gratuit), Voix Live, Recherche documentaire et Tâches automatiques
              </h2>
              <p>
                Afin de protéger l’utilisateur contre toute dépense involontaire, la plateforme applique par défaut une politique de transparence et d’économie stricte :
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Priorité à votre clé personnelle (BYOM) & Mode Économie (Gratuit · 0 crédit) :</strong> Si vous configurez votre propre connecteur ou clé modèle (BYOM), celui-ci est utilisé en priorité (0 crédit plateforme consommé). En Mode Économie, aucun basculement automatique vers un moteur payant n’est déclenché sans votre accord explicite.
                </li>
                <li>
                  <strong>Voix Live & Voix Navigateur :</strong> L’appel vocal temps réel HD est réservé aux comptes disposant d’une clé BYOM personnelle, d’un Pass 24h ou de crédits suffisants (avec durée maximale de session et facturation transparente à la minute). Sans clé BYOM ni crédits, l’appel bascule par défaut sur le mode <strong>Micro + Voix Navigateur (Gratuit · 0 crédit)</strong>.
                </li>
                <li>
                  <strong>Indexation & Recherche documentaire :</strong> Les comptes gratuits utilisent le moteur d’indexation rapide local (gratuit). La recherche sémantique vectorielle avancée avec mise en cache des requêtes identiques est réservée aux comptes payants, clés BYOM ou activation volontaire.
                </li>
                <li>
                  <strong>Essaims multi-agents & File proactive (tâches planifiées) :</strong> En forfait Découverte gratuit, les tâches automatiques sont limitées à 3 tâches actives avec un intervalle minimal de 60 minutes (15 minutes sur forfait payant) et à 2 essaims par jour, exécutés par défaut en mode Économie sans repli payant.
                </li>
              </ul>
            </section>
          </article>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1040px] mx-auto px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {(() => {
              const copy = siteSettings?.renderedCopyright || `© ${new Date().getFullYear()} ${brand}`;
              return /genuis box/i.test(copy)
                ? copy
                : `${copy} · Propriété du groupe Genuis Box · Développé par ${siteSettings?.developerCreditName || 'Genuis Box'}`;
            })()}
          </span>
        </div>
      </footer>
    </div>
  );
};
