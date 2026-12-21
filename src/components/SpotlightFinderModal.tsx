import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Loader2,
  MessageSquare,
  Search,
  Send,
  X,
} from 'lucide-react';
import type {
  A2AMatchResponse,
  PublicBusinessCard,
  PublicDemandItem,
} from '../shared/businessNetwork';
import { isSafePublicAssetUrl } from '../shared/businessNetwork';

interface SpotlightFinderModalProps {
  open: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  onOpenProPage: (slug: string) => void;
  onOpenExplorer: (initialQuery?: string) => void;
  onSendBriefToChat?: (brief: string) => void;
  onOpenPublishDemand?: (prefillQuery?: string) => void;
  onRequireAuth?: () => void;
}

type FinderTab = 'a2a' | 'pros' | 'demands';

export const SpotlightFinderModal: React.FC<SpotlightFinderModalProps> = ({
  open,
  onClose,
  isAuthenticated,
  onOpenProPage,
  onOpenExplorer,
  onSendBriefToChat,
  onOpenPublishDemand,
  onRequireAuth,
}) => {
  const [tab, setTab] = useState<FinderTab>('a2a');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [a2aResult, setA2aResult] = useState<A2AMatchResponse | null>(null);
  const [businesses, setBusinesses] = useState<PublicBusinessCard[]>([]);
  const [totalPublic, setTotalPublic] = useState<number>(0);
  const [demands, setDemands] = useState<PublicDemandItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Preload calm directory snapshot when switching to Pros or Demandes
  useEffect(() => {
    if (!open) return;
    if (tab === 'pros') {
      void fetchPros(query);
    } else if (tab === 'demands') {
      void fetchDemands(query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);

  async function fetchPros(q: string) {
    setLoading(true);
    setError(null);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await fetch(`/api/network/public/businesses${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Recherche indisponible.');
      setBusinesses(Array.isArray(json.businesses) ? json.businesses : []);
      setTotalPublic(Number(json.totalPublic || 0));
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger les entreprises.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchDemands(q: string) {
    setLoading(true);
    setError(null);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await fetch(`/api/network/public/demands${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Impossible de charger les demandes.');
      setDemands(Array.isArray(json.demands) ? json.demands : []);
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger les demandes.');
    } finally {
      setLoading(false);
    }
  }

  async function runA2a(e?: React.FormEvent) {
    e?.preventDefault();
    const clean = query.trim();
    if (tab === 'pros') {
      await fetchPros(clean);
      return;
    }
    if (tab === 'demands') {
      await fetchDemands(clean);
      return;
    }
    if (clean.length < 2) {
      setError('Décrivez votre besoin en quelques mots (ex. « Peintre à Cotonou pour 40 m² »).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/network/public/a2a-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Matching indisponible.');
      setA2aResult(json as A2AMatchResponse);
    } catch (err: any) {
      setError(err?.message || 'Matching indisponible.');
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 backdrop-blur-[2px] px-4 pt-[10vh] pb-6"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche de services et matching d’agents"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        {/* Search Header */}
        <form
          onSubmit={runA2a}
          className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'a2a'
                ? 'Décrivez un besoin : « Peintre à Cotonou pour 40 m² avant vendredi »...'
                : tab === 'pros'
                  ? 'Rechercher une entreprise, un métier ou une ville...'
                  : 'Filtrer la bourse de demandes anonymes...'
            }
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{tab === 'a2a' ? 'Interroger' : 'Chercher'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        {/* Clean Segmented Tabs */}
        <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {(
              [
                { id: 'a2a', label: 'Matching IA' },
                { id: 'pros', label: 'Vitrines Pro' },
                { id: 'demands', label: 'Demandes' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenExplorer(query.trim() || undefined);
            }}
            className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Ouvrir la page Explorer
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <p className="text-xs text-red-700 dark:text-red-400">{error}</p>
          )}

          {tab === 'a2a' && !a2aResult && !loading && (
            <div className="space-y-3 py-4">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Décrivez votre besoin une seule fois.
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 max-w-lg">
                Au lieu d’afficher une liste de numéros à appeler, le moteur compare les vitrines publiques opt-in et prépare des pré-réponses chiffrées que vous pouvez ouvrir directement dans le chat intégré.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  'Peintre à Cotonou pour 40 m² finition mate',
                  'Menuisier cuisine moderne sur mesure',
                  'Dépanneur climatisation rapide Abidjan',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setQuery(sample)}
                    className="text-xs text-slate-600 dark:text-slate-300 underline decoration-slate-300 dark:decoration-slate-700 hover:text-sky-700 dark:hover:text-sky-400 underline-offset-4"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'a2a' && a2aResult && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {a2aResult.proposals.length} proposition{a2aResult.proposals.length > 1 ? 's' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{a2aResult.totalPublicBusinesses} vitrine{a2aResult.totalPublicBusinesses > 1 ? 's' : ''} active{a2aResult.totalPublicBusinesses > 1 ? 's' : ''}</span>
                {a2aResult.extractedIntent.city && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Zone : {a2aResult.extractedIntent.city}</span>
                  </>
                )}
              </div>

              {a2aResult.proposals.length === 0 ? (
                <div className="py-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {a2aResult.emptyZoneHint}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (isAuthenticated && onOpenPublishDemand) {
                          onOpenPublishDemand(query.trim());
                        } else if (onRequireAuth) {
                          onRequireAuth();
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold"
                    >
                      Publier ce besoin en demande anonyme
                    </button>
                    {onSendBriefToChat && isAuthenticated && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSendBriefToChat(
                            `Aide-moi à préparer le cahier des charges et le devis estimatif pour ce besoin : « ${a2aResult.query} »`,
                          );
                        }}
                        className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
                      >
                        Estimer d’abord dans le chat intégré
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {a2aResult.proposals.map((prop) => (
                    <div key={prop.business.slug} className="py-4 first:pt-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {prop.business.displayName}
                          </h3>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span>{prop.business.city || prop.business.country}</span>
                            <span aria-hidden="true">·</span>
                            <span>{prop.estimatedPriceLabel}</span>
                            {prop.business.respondsViaAiAgent && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Répond 24/7 via IA</span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProPage(prop.business.slug);
                          }}
                          className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 underline underline-offset-4 shrink-0"
                        >
                          Vitrine
                        </button>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {prop.agentReplyPreview}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            if (isAuthenticated && onSendBriefToChat) {
                              onSendBriefToChat(prop.chatBriefPrompt);
                            } else if (onRequireAuth) {
                              onRequireAuth();
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Discuter dans le chat intégré
                        </button>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {prop.matchReasons.slice(0, 2).join(' · ')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'pros' && !loading && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {businesses.length} vitrine{businesses.length > 1 ? 's' : ''} trouvée{businesses.length > 1 ? 's' : ''} sur {totalPublic} active{totalPublic > 1 ? 's' : ''}
              </div>
              {businesses.length === 0 ? (
                <div className="py-6 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Aucune vitrine publique ne correspond pour l’instant. Les entreprises restent privées par défaut tant qu’elles n’activent pas leur visibilité dans Paramètres.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (isAuthenticated && onOpenPublishDemand) {
                        onOpenPublishDemand(query.trim());
                      } else if (onRequireAuth) {
                        onRequireAuth();
                      }
                    }}
                    className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                  >
                    Publier une demande anonyme ou activer ma vitrine
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {businesses.map((biz) => {
                    const thumb = biz.showcaseItems?.[0]?.imageUrl;
                    return (
                      <button
                        key={biz.slug}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProPage(biz.slug);
                        }}
                        className="w-full py-3.5 first:pt-1 flex items-center gap-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 -mx-2 px-2 rounded-lg transition-colors"
                      >
                        {thumb && isSafePublicAssetUrl(thumb) ? (
                          <img
                            src={thumb}
                            alt={biz.displayName}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                            <Building2 className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {biz.displayName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {[biz.city || biz.country, biz.headline || biz.professions.slice(0, 2).join(', ')]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'demands' && !loading && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {demands.length} demande{demands.length > 1 ? 's' : ''} ouverte{demands.length > 1 ? 's' : ''} (anonymisées)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (isAuthenticated && onOpenPublishDemand) {
                      onOpenPublishDemand(query.trim());
                    } else if (onRequireAuth) {
                      onRequireAuth();
                    }
                  }}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Publier un besoin
                </button>
              </div>
              {demands.length === 0 ? (
                <p className="py-6 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                  Aucune demande ouverte pour cette recherche. Publiez votre besoin en 1 phrase pour recevoir des propositions d’entreprises qualifiées.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {demands.map((dem) => (
                    <div key={dem.id} className="py-3.5 first:pt-1 space-y-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {dem.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span>{dem.city || dem.country}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dem.budgetLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dem.responseCount} offre{dem.responseCount > 1 ? 's' : ''}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {dem.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
