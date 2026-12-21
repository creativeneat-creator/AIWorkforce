import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import {
  BUSINESS_NETWORK_CATEGORIES,
  isSafePublicAssetUrl,
  type A2AMatchResponse,
  type PublicBusinessCard,
  type PublicDemandItem,
} from '../shared/businessNetwork';
import type { SitePublicSettings, ThemeMode } from '../shared/types';
import { SmartBrandLogo } from './SmartBrandLogo';

interface PublicExplorerViewProps {
  mode: 'explorer' | 'pro';
  proSlug?: string | null;
  initialQuery?: string;
  siteSettings?: SitePublicSettings | null;
  theme: ThemeMode;
  isAuthenticated: boolean;
  onBackHome: () => void;
  onOpenExplorer: (q?: string) => void;
  onOpenProPage: (slug: string) => void;
  onSendBriefToChat?: (brief: string) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenPublishDemand?: (prefill?: string) => void;
}

export const PublicExplorerView: React.FC<PublicExplorerViewProps> = ({
  mode,
  proSlug,
  initialQuery = '',
  siteSettings,
  theme,
  isAuthenticated,
  onBackHome,
  onOpenExplorer,
  onOpenProPage,
  onSendBriefToChat,
  onOpenAuth,
  onOpenPublishDemand,
}) => {
  const brandName = siteSettings?.siteName || 'Geniis';
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<PublicBusinessCard[]>([]);
  const [totalPublic, setTotalPublic] = useState(0);
  const [demands, setDemands] = useState<PublicDemandItem[]>([]);
  const [a2aResult, setA2aResult] = useState<A2AMatchResponse | null>(null);
  const [activePro, setActivePro] = useState<PublicBusinessCard | null>(null);
  const [briefText, setBriefText] = useState('');

  const loadExplorer = useCallback(async (qVal: string, catVal: string, cityVal: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set('q', qVal.trim());
      if (catVal.trim()) params.set('category', catVal.trim());
      if (cityVal.trim()) params.set('city', cityVal.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const [bizRes, demRes] = await Promise.all([
        fetch(`/api/network/public/businesses${qs}`),
        fetch(`/api/network/public/demands${qs}`),
      ]);
      const bizJson = await bizRes.json();
      const demJson = await demRes.json();
      setBusinesses(Array.isArray(bizJson.businesses) ? bizJson.businesses : []);
      setTotalPublic(Number(bizJson.totalPublic || 0));
      setDemands(Array.isArray(demJson.demands) ? demJson.demands : []);
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger le réseau public.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPro = useCallback(async (slug: string) => {
    setLoading(true);
    setError(null);
    setActivePro(null);
    try {
      const res = await fetch(`/api/network/public/businesses/${encodeURIComponent(slug)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Vitrine introuvable.');
      setActivePro(json.business as PublicBusinessCard);
    } catch (err: any) {
      setError(err?.message || 'Vitrine introuvable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'pro' && proSlug) {
      void loadPro(proSlug);
    } else {
      void loadExplorer(initialQuery, category, city);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, proSlug]);

  async function handleRunMatch(e: React.FormEvent) {
    e.preventDefault();
    await loadExplorer(query, category, city);
    if (query.trim().length >= 3) {
      try {
        const res = await fetch('/api/network/public/a2a-match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: query.trim() }),
        });
        if (res.ok) {
          setA2aResult((await res.json()) as A2AMatchResponse);
        }
      } catch {
        // ignore optional AI synthesis error
      }
    } else {
      setA2aResult(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={mode === 'pro' ? () => onOpenExplorer() : onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {mode === 'pro' ? 'Explorer' : 'Accueil'}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2 font-display font-bold text-base text-slate-900 dark:text-slate-100 truncate"
            >
              {siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark ? (
                <SmartBrandLogo
                  src={siteSettings.logoUrl}
                  logoUrlLight={siteSettings.logoUrlLight || siteSettings.logoUrl}
                  logoUrlDark={siteSettings.logoUrlDark}
                  theme={theme}
                  alt={brandName}
                  className="h-8 w-auto max-w-[140px] object-contain"
                />
              ) : (
                <span>{brandName}</span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onOpenPublishDemand?.()}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold whitespace-nowrap"
              >
                Ma vitrine & Demandes
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold whitespace-nowrap"
              >
                Créer mon espace
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {mode === 'pro' ? (
          loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Chargement de la vitrine...
            </div>
          ) : error || !activePro ? (
            <div className="py-16 max-w-md mx-auto text-center space-y-4">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Vitrine introuvable
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {error || 'Cette entreprise n’a pas encore activé sa vitrine publique.'}
              </p>
              <button
                type="button"
                onClick={() => onOpenExplorer()}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold"
              >
                Parcourir le réseau
              </button>
            </div>
          ) : (
            <div className="space-y-10">
              {/* Hero Info */}
              <div className="border-b border-slate-200 dark:border-slate-800 pb-8 space-y-4">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                  <span>{activePro.city ? `${activePro.city}, ${activePro.country}` : activePro.country}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activePro.serviceRadius}</span>
                  {activePro.respondsViaAiAgent && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Répond 24/7 via Agent IA</span>
                    </>
                  )}
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                  {activePro.displayName}
                </h1>
                {activePro.headline && (
                  <p className="text-base text-slate-600 dark:text-slate-300 max-w-2xl">
                    {activePro.headline}
                  </p>
                )}
                {activePro.description && (
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 max-w-2xl">
                    {activePro.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
                  {activePro.pricingHint && <span>Tarif indicatif : {activePro.pricingHint}</span>}
                  {activePro.availabilityNote && <span>{activePro.availabilityNote}</span>}
                  {activePro.publicPhone && <span>Tél. : {activePro.publicPhone}</span>}
                  {activePro.publicEmail && <span>E-mail : {activePro.publicEmail}</span>}
                </div>
              </div>

              {/* Start a project / AI brief */}
              <section className="max-w-2xl space-y-3">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Lancer un projet ou demander un devis
                </h2>
                <textarea
                  rows={3}
                  value={briefText}
                  onChange={(e) => setBriefText(e.target.value)}
                  placeholder={`Décrivez votre besoin pour ${activePro.displayName} (surface, délais, budget indicatif)...`}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/30"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const prompt = `Bonjour ${activePro.displayName} (/pro/${activePro.slug}),\nJe souhaite un devis ou accompagnement pour :\n« ${briefText.trim() || 'Mon nouveau projet'} »`;
                      if (isAuthenticated && onSendBriefToChat) {
                        onSendBriefToChat(prompt);
                      } else {
                        onOpenAuth('signup');
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-2"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Envoyer au chat intégré
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isAuthenticated) {
                        onOpenPublishDemand?.(briefText.trim());
                      } else {
                        onOpenAuth('signup');
                      }
                    }}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 underline underline-offset-4"
                  >
                    Publier aussi en appel d’offres anonyme
                  </button>
                </div>
              </section>

              {/* Professions */}
              {activePro.professions.length > 0 && (
                <section className="border-t border-slate-200 dark:border-slate-800 pt-8 space-y-2.5">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Métiers & compétences
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activePro.professions.join(' · ')}
                  </p>
                </section>
              )}

              {/* Showcase 3D items */}
              {activePro.showcaseItems.length > 0 && (
                <section className="border-t border-slate-200 dark:border-slate-800 pt-8 space-y-5">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Réalisations & projets 3D exposés
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {activePro.showcaseItems.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                      >
                        {item.imageUrl && isSafePublicAssetUrl(item.imageUrl) ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-44 object-cover bg-slate-100 dark:bg-slate-800"
                          />
                        ) : (
                          <div className="w-full h-36 bg-slate-100 dark:bg-slate-800/70 flex items-center justify-center text-slate-400">
                            <Building2 className="w-6 h-6" />
                          </div>
                        )}
                        <div className="p-4 space-y-1.5 flex-1">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h3>
                          {item.priceEstimateLabel && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {item.priceEstimateLabel}
                            </div>
                          )}
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {item.summary}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )
        ) : (
          /* ================= EXPLORER VIEW ================= */
          <div className="space-y-12">
            <section className="max-w-2xl space-y-4">
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                Trouvez un pro vérifié ou laissez les agents comparer pour vous
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Uniquement des entreprises qui ont activé leur vitrine publique, avec leurs réalisations 3D et leurs réponses rapides.
              </p>

              <form onSubmit={handleRunMatch} className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Ex. : Peintre à Cotonou pour salon 40 m²..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600/30"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Rechercher
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={category}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCategory(next);
                      void loadExplorer(query, next, city);
                    }}
                    aria-label="Catégorie"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value="">Toutes catégories</option>
                    {BUSINESS_NETWORK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Filtrer par ville (optionnel)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
                  />
                </div>
              </form>
            </section>

            {/* A2A Matching Synthesis when query triggered */}
            {a2aResult && a2aResult.proposals.length > 0 && (
              <section className="border-t border-slate-200 dark:border-slate-800 pt-8 space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Propositions préparées par les agents
                </h2>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {a2aResult.proposals.map((prop) => (
                    <div key={prop.business.slug} className="py-4 first:pt-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {prop.business.displayName}
                          <span className="ml-2 font-normal text-xs text-slate-500 dark:text-slate-400">
                            {prop.business.city || prop.business.country} · {prop.estimatedPriceLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenProPage(prop.business.slug)}
                          className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                        >
                          Voir la vitrine
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                        {prop.agentReplyPreview}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Opt-in Businesses */}
            <section className="border-t border-slate-200 dark:border-slate-800 pt-8 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Vitrines publiques
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {businesses.length} affichée{businesses.length > 1 ? 's' : ''} · {totalPublic} active{totalPublic > 1 ? 's' : ''}
                </span>
              </div>

              {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}

              {!loading && businesses.length === 0 ? (
                <div className="py-6 space-y-3 max-w-xl">
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Aucune entreprise n’a encore publié sa vitrine pour ce filtre. Les espaces restent privés par défaut.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      isAuthenticated ? onOpenPublishDemand?.(query.trim()) : onOpenAuth('signup')
                    }
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-white dark:hover:bg-slate-900"
                  >
                    Publier une demande anonyme ou ouvrir ma vitrine
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {businesses.map((biz) => {
                    const thumb = biz.showcaseItems?.[0]?.imageUrl;
                    return (
                      <button
                        key={biz.slug}
                        type="button"
                        onClick={() => onOpenProPage(biz.slug)}
                        className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col"
                      >
                        {thumb && isSafePublicAssetUrl(thumb) ? (
                          <img
                            src={thumb}
                            alt={biz.displayName}
                            className="w-full h-36 object-cover bg-slate-100 dark:bg-slate-800"
                          />
                        ) : (
                          <div className="w-full h-24 bg-slate-100 dark:bg-slate-800/60 flex items-center justify-center text-slate-400">
                            <Building2 className="w-5 h-5" />
                          </div>
                        )}
                        <div className="p-4 space-y-1.5 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {biz.displayName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {[biz.city || biz.country, biz.pricingHint].filter(Boolean).join(' · ')}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-0.5">
                            {biz.headline || biz.description || biz.professions.join(' · ')}
                          </p>
                          <div className="pt-2 text-xs font-medium text-sky-700 dark:text-sky-400 inline-flex items-center gap-1">
                            Ouvrir la vitrine
                            <ArrowRight className="w-3 h-3" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Anonymized Demand Board */}
            <section className="border-t border-slate-200 dark:border-slate-800 pt-8 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Bourse de demandes clients (anonymisées)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    isAuthenticated ? onOpenPublishDemand?.(query.trim()) : onOpenAuth('signup')
                  }
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Publier un besoin
                </button>
              </div>
              {demands.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Aucune demande ouverte actuellement. Déposez un besoin pour recevoir des offres ciblées.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {demands.map((dem) => (
                    <div key={dem.id} className="py-4 first:pt-1 space-y-1.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {dem.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span>{dem.city ? `${dem.city}, ${dem.country}` : dem.country}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dem.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Budget : {dem.budgetLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dem.responseCount} offre{dem.responseCount > 1 ? 's' : ''}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                        {dem.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
