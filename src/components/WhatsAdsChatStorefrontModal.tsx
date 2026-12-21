import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import type { ChatStorefrontNeedAnalysis } from '../lib/whatsadsContextDetector';
import {
  stripPrivateAffiliateFields,
  type WhatsAdsStorefrontSummary,
  type WhatsAdsStorefrontsApiResponse,
} from '../shared/whatsadsStorefronts';
import {
  WhatsAdsStorefrontButton,
  notifyWhatsAdsStorefrontsChanged,
} from './WhatsAdsStorefrontButton';

interface WhatsAdsChatStorefrontModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  organizationName: string;
  organizationCountry?: string;
  currency?: string;
  needAnalysis: ChatStorefrontNeedAnalysis;
  onOpenFullHub?: () => void;
  onBoostFromStorefront?: (sf: {
    name: string;
    publicUrl: string;
    bodyText: string;
    mediaUrl?: string | null;
  }) => void;
}

function formatMoneyMinor(minor: number, currency: string): string {
  const major = Number(minor || 0) / 100;
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: currency || 'XOF',
      maximumFractionDigits: currency === 'XOF' || currency === 'XAF' ? 0 : 2,
    }).format(major);
  } catch {
    return `${major.toLocaleString('fr-FR')} ${currency || 'XOF'}`;
  }
}

export const WhatsAdsChatStorefrontModal: React.FC<WhatsAdsChatStorefrontModalProps> = ({
  isOpen,
  onClose,
  organizationId,
  organizationName,
  organizationCountry = 'BJ',
  currency = 'XOF',
  needAnalysis,
  onOpenFullHub,
  onBoostFromStorefront,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<WhatsAdsStorefrontsApiResponse | null>(null);

  const [businessNameInput, setBusinessNameInput] = useState(organizationName);
  const [categoryInput, setCategoryInput] = useState(needAnalysis.suggestedCategory);
  const [cityInput, setCityInput] = useState('');
  const [offerTitleInput, setOfferTitleInput] = useState(needAnalysis.suggestedTitle);
  const [offerDescInput, setOfferDescInput] = useState(needAnalysis.suggestedDescription);

  useEffect(() => {
    if (!isOpen) return;
    setBusinessNameInput(organizationName || 'Mon Activité');
    setCategoryInput(needAnalysis.suggestedCategory);
    setOfferTitleInput(needAnalysis.suggestedTitle);
    setOfferDescInput(needAnalysis.suggestedDescription);
  }, [isOpen, organizationName, needAnalysis]);

  const loadStorefronts = useCallback(async () => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<WhatsAdsStorefrontsApiResponse>(
        `/api/whatsads/storefronts?organizationId=${encodeURIComponent(organizationId)}&sync=1`,
        { skipConfirm: true },
      );
      setState(stripPrivateAffiliateFields(res));
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger vos vitrines locales.');
    } finally {
      setLoading(false);
    }
  }, [isOpen, organizationId]);

  useEffect(() => {
    void loadStorefronts();
  }, [loadStorefronts]);

  if (!isOpen) return null;

  const storefronts: WhatsAdsStorefrontSummary[] = state?.storefronts || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Vitrine Locale depuis le Chat (Entreprise &amp; Particulier)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Analyse des besoins, création / publication d’offre et suivi commandes [WA-XXXX]
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenFullHub && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullHub();
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
              >
                Hub complet
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer Vitrine Locale"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-xs">
          {/* Analyse du besoin issue du chat */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-emerald-950 dark:text-emerald-200">
                  Analyse du besoin détectée ({needAnalysis.isIndividualContext ? 'Particulier / Indépendant' : 'Entreprise'})
                </div>
                <p className="text-emerald-900/90 dark:text-emerald-200/85">
                  {needAnalysis.summaryReason}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Nom de la vitrine / enseigne
                </span>
                <input
                  value={businessNameInput}
                  onChange={(e) => setBusinessNameInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Catégorie / secteur
                </span>
                <input
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Ville / zone locale
                </span>
                <input
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="Ex: Cotonou, Abidjan, Paris..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Offre / Produit à mettre en avant
                </span>
                <input
                  value={offerTitleInput}
                  onChange={(e) => setOfferTitleInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Accroche / résumé issu du chat
                </span>
                <input
                  value={offerDescInput}
                  onChange={(e) => setOfferDescInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <WhatsAdsStorefrontButton
                  organizationId={organizationId}
                  geniisBusinessId={organizationId}
                  businessName={businessNameInput || organizationName}
                  category={categoryInput || 'Commerce local'}
                  city={cityInput || undefined}
                  countryCode={organizationCountry}
                  currency={currency}
                  onLinked={() => {
                    notifyWhatsAdsStorefrontsChanged(organizationId);
                    void loadStorefronts();
                  }}
                />
                <button
                  type="button"
                  onClick={async () => {
                    const summaryText = `${offerTitleInput}\n${offerDescInput}`.trim();
                    try {
                      await navigator.clipboard.writeText(summaryText);
                      emitGlobalToast({
                        type: 'success',
                        title: 'Fiche offre copiée',
                        message: 'Vous pouvez la coller directement dans votre catalogue WhatsAds.',
                      });
                    } catch {
                      // ignore clipboard restrictions
                    }
                  }}
                  className="px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  Copier fiche offre
                </button>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadStorefronts()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Synchroniser
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {/* Vitrines synchronisées */}
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-sky-600" />
              Vitrines actives &amp; dernières commandes locales ({storefronts.length})
            </h3>

            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                Chargement de vos vitrines...
              </div>
            ) : storefronts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500 dark:text-slate-400">
                Aucune vitrine locale synchronisée pour le moment. Cliquez sur « Créer votre vitrine commerciale » ci-dessus pour la lancer.
              </div>
            ) : (
              <div className="space-y-3">
                {storefronts.map((sf) => (
                  <div
                    key={sf.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {sf.name}
                        </div>
                        <a
                          href={sf.publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[11px] text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                        >
                          /vitrine/{sf.slug}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      {onBoostFromStorefront && (
                        <button
                          type="button"
                          onClick={() =>
                            onBoostFromStorefront({
                              name: sf.name,
                              publicUrl: sf.publicUrl,
                              bodyText: `${offerTitleInput}\n${offerDescInput}\n\nCommandez directement sur ma vitrine : ${sf.publicUrl}`.trim(),
                              mediaUrl: needAnalysis.mediaUrl,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                        >
                          <Megaphone className="w-3.5 h-3.5" />
                          Booster cette vitrine
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <div>
                        <span className="text-slate-500">Produits</span>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{sf.productCount}</div>
                      </div>
                      <div>
                        <span className="text-slate-500 inline-flex items-center gap-1">
                          <MessageCircle className="w-3 h-3" /> Clics WhatsApp
                        </span>
                        <div className="font-mono font-bold text-sky-700 dark:text-sky-400">{sf.whatsappClicks}</div>
                      </div>
                      <div>
                        <span className="text-slate-500">Commandes</span>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{sf.confirmedOrdersCount}</div>
                      </div>
                      <div>
                        <span className="text-slate-500">Chiffre d’affaires</span>
                        <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatMoneyMinor(sf.revenueMinor, sf.currency || currency)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
