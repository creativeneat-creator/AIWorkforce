import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  ExternalLink,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  ShoppingBag,
  Store,
} from 'lucide-react';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import type { WhatsAdsBridgeCampaign } from '../shared/types';
import {
  stripPrivateAffiliateFields,
  type WhatsAdsStorefrontSummary,
  type WhatsAdsStorefrontsApiResponse,
} from '../shared/whatsadsStorefronts';
import {
  WhatsAdsStorefrontButton,
  notifyWhatsAdsStorefrontsChanged,
} from './WhatsAdsStorefrontButton';

interface WhatsAdsStorefrontsTabProps {
  organizationId: string;
  organizationName: string;
  organizationCountry?: string;
  currency?: string;
  onRequestOAuthConnect: () => void;
  onBoostReady: (payload: {
    campaign: WhatsAdsBridgeCampaign;
    bridgeMode: string;
    warning?: string;
  }) => void;
  onOpenPopupUrl: (url: string) => void;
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

function getStatusMeta(status: WhatsAdsStorefrontSummary['status']) {
  if (status === 'published') {
    return { label: 'published · Publiée', dotClass: 'bg-emerald-500', textClass: 'text-emerald-700 dark:text-emerald-400' };
  }
  if (status === 'paused') {
    return { label: 'paused · En pause', dotClass: 'bg-amber-500', textClass: 'text-amber-700 dark:text-amber-400' };
  }
  return { label: 'draft · Brouillon', dotClass: 'bg-slate-400', textClass: 'text-slate-600 dark:text-slate-400' };
}

export const WhatsAdsStorefrontsTab: React.FC<WhatsAdsStorefrontsTabProps> = ({
  organizationId,
  organizationName,
  organizationCountry = 'BJ',
  currency = 'XOF',
  onRequestOAuthConnect,
  onBoostReady,
  onOpenPopupUrl,
}) => {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [boostingId, setBoostingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<WhatsAdsStorefrontsApiResponse | null>(null);
  const [showEndpoints, setShowEndpoints] = useState(false);

  const loadStorefronts = useCallback(
    async (isManual = false) => {
      if (isManual) setSyncing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<WhatsAdsStorefrontsApiResponse>(
          `/api/whatsads/storefronts?organizationId=${encodeURIComponent(organizationId)}&sync=1`,
          { skipConfirm: true },
        );
        setState(stripPrivateAffiliateFields(res));
      } catch (err: any) {
        setError(err?.message || 'Impossible de synchroniser les vitrines WhatsAds.');
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [organizationId],
  );

  useEffect(() => {
    void loadStorefronts(false);
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ organizationId?: string }>).detail;
      if (!detail?.organizationId || detail.organizationId === organizationId) {
        void loadStorefronts(true);
      }
    };
    window.addEventListener('geniis:whatsads-storefronts-updated', handler);
    return () => window.removeEventListener('geniis:whatsads-storefronts-updated', handler);
  }, [loadStorefronts, organizationId]);

  async function handleBoostStorefront(sf: WhatsAdsStorefrontSummary) {
    setBoostingId(sf.id);
    setError(null);
    try {
      const res = await apiFetch<{
        campaign: WhatsAdsBridgeCampaign;
        bridgeMode: string;
        warning?: string;
        targetUrl: string;
        externalRef: string;
      }>(`/api/whatsads/storefronts/${encodeURIComponent(sf.id)}/boost`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          storefrontName: sf.name,
          slug: sf.slug,
          countryCode: sf.countryCode || organizationCountry,
          city: sf.city || undefined,
          targetUrl: sf.publicUrl,
        }),
      });
      onBoostReady({
        campaign: res.campaign,
        bridgeMode: res.bridgeMode,
        warning: res.warning,
      });
      if (res.campaign?.checkoutUrl) {
        onOpenPopupUrl(res.campaign.checkoutUrl);
      }
      emitGlobalToast({
        type: 'success',
        title: `Campagne prête : Promo ${sf.name}`,
        message: 'Finalisez et payez votre boost depuis votre wallet WhatsAds.',
      });
    } catch (err: any) {
      setError(err?.message || 'Impossible de préparer la campagne de boost.');
    } finally {
      setBoostingId(null);
    }
  }

  async function copyValue(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      emitGlobalToast({ type: 'success', title: 'Copié', message: `${label} copié dans le presse-papiers.` });
    } catch {
      emitGlobalToast({ type: 'info', title: label, message: value });
    }
  }

  const storefronts = state?.storefronts || [];

  return (
    <div className="space-y-5">
      {/* Header strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-400">
            <Store className="w-3.5 h-3.5" />
            <span>Module Vitrines Locales · WhatsAds Bridge</span>
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Vos vitrines commerciales synchronisées
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Suivez vos produits publiés, clics WhatsApp, commandes confirmées [WA-XXXX] et chiffre d’affaires. Boostez n’importe quelle vitrine directement depuis votre wallet WhatsAds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncing || loading}
            onClick={() => void loadStorefronts(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Synchroniser</span>
          </button>

          <WhatsAdsStorefrontButton
            organizationId={organizationId}
            geniisBusinessId={organizationId}
            businessName={organizationName}
            countryCode={organizationCountry}
            currency={currency}
            onLinked={() => notifyWhatsAdsStorefrontsChanged(organizationId)}
          />
        </div>
      </div>

      {/* Status notice: WhatsAds not updated yet (404) */}
      {state?.bridgeNotReady && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-semibold">WhatsAds non encore mis à jour</p>
          <p className="text-amber-800/90 dark:text-amber-200/90">
            {state.message ||
              'Les endpoints Vitrines Locales (/api/v1/bridge/geniis/storefronts) renvoient 404 avant le déploiement côté WhatsAds. Dès leur mise en ligne, vos vitrines et commandes [WA-XXXX] s’afficheront ici automatiquement.'}
          </p>
        </div>
      )}

      {/* Status notice: OAuth connection / scopes needed */}
      {!state?.bridgeNotReady && state?.needsOAuth && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/60 dark:bg-sky-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5 text-slate-800 dark:text-slate-200">
            <p className="font-semibold">
              {state.connected
                ? 'Autorisations Vitrines Locales à valider'
                : 'Compte WhatsAds non relié'}
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              {state.message ||
                'Connectez votre compte WhatsAds (OAuth2 PKCE) avec les scopes storefronts:read et storefronts:write.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestOAuthConnect}
            className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold whitespace-nowrap shrink-0"
          >
            Connecter WhatsAds (OAuth2)
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Storefronts list */}
      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
          <span>Synchronisation des vitrines WhatsAds...</span>
        </div>
      ) : storefronts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Aucune vitrine commerciale liée pour le moment
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Cliquez sur « Créer votre vitrine commerciale » pour pré-remplir et finaliser votre vitrine locale directement sur WhatsAds.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {storefronts.map((sf) => {
            const meta = getStatusMeta(sf.status);
            const pathLabel = `/vitrine/${sf.slug}`;
            return (
              <div
                key={sf.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${meta.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-600 dark:text-slate-400">{sf.category}</span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {sf.city ? `${sf.city}, ` : ''}{sf.countryCode}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {sf.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
                      <a
                        href={sf.publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                      >
                        {pathLabel}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      {sf.manageUrl && (
                        <a
                          href={sf.manageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1"
                        >
                          Gérer sur WhatsAds
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={boostingId === sf.id}
                    onClick={() => void handleBoostStorefront(sf)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    {boostingId === sf.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Megaphone className="w-3.5 h-3.5" />
                    )}
                    <span>Booster votre vitrine</span>
                  </button>
                </div>

                {/* Metrics row (no private affiliate rates) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Produits
                    </span>
                    <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                      {sf.productCount.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <MessageCircle className="w-3.5 h-3.5" />
                      Clics WhatsApp
                    </span>
                    <p className="mt-0.5 font-mono-tabular text-base font-bold text-sky-700 dark:text-sky-400">
                      {sf.whatsappClicks.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Commandes confirmées</span>
                    <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                      {sf.confirmedOrdersCount.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Chiffre d’affaires</span>
                    <p className="mt-0.5 font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoneyMinor(sf.revenueMinor, sf.currency || currency)}
                    </p>
                  </div>
                </div>

                {/* Recent [WA-XXXX] confirmed orders */}
                {sf.recentOrders && sf.recentOrders.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Dernières commandes locales
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {sf.recentOrders.slice(0, 5).map((ord) => (
                        <div key={ord.id} className="py-1.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {ord.orderCode}
                            </span>
                            {ord.customerLabel && (
                              <span className="text-slate-500 dark:text-slate-400 truncate">
                                {ord.customerLabel}
                              </span>
                            )}
                            <span className="text-slate-400 dark:text-slate-500 text-[11px]">
                              {ord.status}
                            </span>
                          </div>
                          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            {formatMoneyMinor(ord.amountMinor, ord.currency || sf.currency || currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bridge URLs reference (collapsible) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs">
        <button
          type="button"
          onClick={() => setShowEndpoints((prev) => !prev)}
          className="w-full flex items-center justify-between text-left font-semibold text-slate-800 dark:text-slate-200"
        >
          <span>URLs Bridge Geniis à déclarer côté WhatsAds (OAuth Callback &amp; Webhook HMAC)</span>
          <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
            {showEndpoints ? 'Masquer' : 'Afficher'}
          </span>
        </button>

        {showEndpoints && state && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-slate-500 dark:text-slate-400 block">OAuth2 Callback URL</span>
                <code className="font-mono text-[11px] text-slate-900 dark:text-slate-100 break-all">
                  {state.callbackUrl}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void copyValue(state.callbackUrl, 'Callback OAuth')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              >
                <Copy className="w-3 h-3" /> Copier
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-slate-500 dark:text-slate-400 block">Webhook HMAC URL</span>
                <code className="font-mono text-[11px] text-slate-900 dark:text-slate-100 break-all">
                  {state.webhookUrl}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void copyValue(state.webhookUrl, 'Webhook HMAC')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              >
                <Copy className="w-3 h-3" /> Copier
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
