import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Loader2, Store } from 'lucide-react';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import type {
  WhatsAdsStorefrontLink,
  WhatsAdsStorefrontsApiResponse,
} from '../shared/whatsadsStorefronts';

export interface WhatsAdsStorefrontButtonProps {
  organizationId: string;
  geniisBusinessId: string;
  businessName: string;
  category?: string;
  tagline?: string;
  description?: string;
  countryCode?: string;
  city?: string;
  addressText?: string;
  whatsappPhone?: string;
  callPhone?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  currency?: string;
  compact?: boolean;
  className?: string;
  onLinked?: (link: WhatsAdsStorefrontLink) => void;
}

const linksCache = new Map<string, { ts: number; data: WhatsAdsStorefrontsApiResponse }>();
const STOREFRONTS_EVENT = 'geniis:whatsads-storefronts-updated';

function openCenteredPopup(url: string, name: string, width = 960, height = 780): Window | null {
  const dualScreenLeft = window.screenLeft ?? window.screenX ?? 0;
  const dualScreenTop = window.screenTop ?? window.screenY ?? 0;
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth || screen.width;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight || screen.height;
  const left = Math.max(0, Math.round(dualScreenLeft + (viewportWidth - width) / 2));
  const top = Math.max(0, Math.round(dualScreenTop + (viewportHeight - height) / 2));
  return window.open(
    url,
    name,
    `scrollbars=yes,resizable=yes,width=${width},height=${height},top=${top},left=${left}`,
  );
}

export function notifyWhatsAdsStorefrontsChanged(organizationId: string) {
  linksCache.delete(organizationId);
  window.dispatchEvent(new CustomEvent(STOREFRONTS_EVENT, { detail: { organizationId } }));
}

export const WhatsAdsStorefrontButton: React.FC<WhatsAdsStorefrontButtonProps> = ({
  organizationId,
  geniisBusinessId,
  businessName,
  category,
  tagline,
  description,
  countryCode,
  city,
  addressText,
  whatsappPhone,
  callPhone,
  logoUrl,
  coverImageUrl,
  currency,
  compact = false,
  className = '',
  onLinked,
}) => {
  const [link, setLink] = useState<WhatsAdsStorefrontLink | null>(null);
  const [whatsadsBaseUrl, setWhatsadsBaseUrl] = useState<string>('https://whatsads.onrender.com');
  const [busy, setBusy] = useState<'idle' | 'oauth' | 'prepare' | 'popup'>('idle');
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [fallbackPopupUrl, setFallbackPopupUrl] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const oauthPopupRef = useRef<Window | null>(null);
  const pendingRetryAfterOAuthRef = useRef(false);

  const fetchLinkStatus = useCallback(
    async (force = false) => {
      if (!organizationId) return;
      const cached = linksCache.get(organizationId);
      if (!force && cached && Date.now() - cached.ts < 30_000) {
        const match =
          cached.data.links.find((l) => l.geniisBusinessId === geniisBusinessId) || null;
        setLink(match);
        if (cached.data.whatsadsBaseUrl) setWhatsadsBaseUrl(cached.data.whatsadsBaseUrl);
        return;
      }
      try {
        const res = await apiFetch<WhatsAdsStorefrontsApiResponse>(
          `/api/whatsads/storefronts?organizationId=${encodeURIComponent(organizationId)}&sync=0`,
          { skipConfirm: true },
        );
        linksCache.set(organizationId, { ts: Date.now(), data: res });
        const match = res.links.find((l) => l.geniisBusinessId === geniisBusinessId) || null;
        setLink(match);
        if (res.whatsadsBaseUrl) setWhatsadsBaseUrl(res.whatsadsBaseUrl);
      } catch {
        // Silent in card button load to avoid noisy banners on unrelated screens
      }
    },
    [geniisBusinessId, organizationId],
  );

  useEffect(() => {
    void fetchLinkStatus(false);
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ organizationId?: string }>).detail;
      if (!detail?.organizationId || detail.organizationId === organizationId) {
        void fetchLinkStatus(true);
      }
    };
    window.addEventListener(STOREFRONTS_EVENT, handler);
    return () => window.removeEventListener(STOREFRONTS_EVENT, handler);
  }, [fetchLinkStatus, organizationId]);

  const runPrepareAndOpenPopup = useCallback(async () => {
    setBusy('prepare');
    setInlineNotice(null);
    setFallbackPopupUrl(null);
    try {
      const returnUrl = `${window.location.origin}/?section=revenue_hunter&tab=storefronts`;
      const res = await apiFetch<{
        ok: boolean;
        needsOAuth: boolean;
        bridgeNotReady: boolean;
        code?: string;
        popupUrl?: string | null;
        whatsadsBaseUrl: string;
        message?: string;
      }>('/api/whatsads/storefronts/prepare', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          geniisBusinessId,
          businessName,
          category,
          tagline,
          description,
          countryCode,
          city,
          addressText,
          whatsappPhone,
          callPhone,
          logoUrl,
          coverImageUrl,
          currency,
          returnUrl,
        }),
      });

      if (res.whatsadsBaseUrl) {
        setWhatsadsBaseUrl(res.whatsadsBaseUrl);
      }

      if (res.needsOAuth) {
        setBusy('oauth');
        try {
          const { url } = await apiFetch<{ url: string }>(
            `/api/whatsads/oauth/url?organizationId=${encodeURIComponent(organizationId)}`,
          );
          const oauthWin = openCenteredPopup(url, 'whatsads_oauth_popup', 560, 720);
          if (!oauthWin) {
            setBusy('idle');
            setFallbackPopupUrl(url);
            setInlineNotice('Popup OAuth bloquée : autorisez les popups ou ouvrez le lien ci-dessous.');
            return;
          }
          oauthPopupRef.current = oauthWin;
          pendingRetryAfterOAuthRef.current = true;
          const timer = window.setInterval(() => {
            if (oauthWin.closed) {
              window.clearInterval(timer);
              oauthPopupRef.current = null;
              if (pendingRetryAfterOAuthRef.current) {
                pendingRetryAfterOAuthRef.current = false;
                setBusy('idle');
              }
            }
          }, 500);
        } catch (oauthErr: any) {
          setBusy('idle');
          const msg =
            oauthErr?.message ||
            'OAuth2 WhatsAds non configuré côté serveur (WHATSADS_CLIENT_ID / WHATSADS_CLIENT_SECRET).';
          setInlineNotice(msg);
          emitGlobalToast({ type: 'info', title: 'Connexion WhatsAds requise', message: msg });
        }
        return;
      }

      if (res.bridgeNotReady) {
        setBusy('idle');
        const msg =
          res.message ||
          'WhatsAds non encore mis à jour : le module Vitrines Locales n’est pas encore déployé.';
        setInlineNotice(msg);
        emitGlobalToast({ type: 'info', title: 'WhatsAds non encore mis à jour', message: msg });
        return;
      }

      if (!res.ok || !res.popupUrl) {
        setBusy('idle');
        const msg = res.message || 'Impossible de préparer la vitrine commerciale sur WhatsAds.';
        setInlineNotice(msg);
        emitGlobalToast({ type: 'error', title: 'Création de vitrine impossible', message: msg });
        return;
      }

      const popup = openCenteredPopup(res.popupUrl, 'whatsads_storefront_popup', 960, 780);
      if (!popup) {
        setBusy('idle');
        setFallbackPopupUrl(res.popupUrl);
        setInlineNotice('Fenêtre bloquée par le navigateur. Ouvrez le lien pour finaliser sur WhatsAds.');
        return;
      }

      popupRef.current = popup;
      setBusy('popup');
      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          popupRef.current = null;
          setBusy('idle');
          void fetchLinkStatus(true);
        }
      }, 600);
    } catch (err: any) {
      setBusy('idle');
      const msg = err?.message || 'Erreur lors de la préparation de la vitrine WhatsAds.';
      setInlineNotice(msg);
      emitGlobalToast({ type: 'error', title: 'Erreur Vitrine WhatsAds', message: msg });
    }
  }, [
    addressText,
    businessName,
    callPhone,
    category,
    city,
    countryCode,
    coverImageUrl,
    currency,
    description,
    fetchLinkStatus,
    geniisBusinessId,
    logoUrl,
    organizationId,
    tagline,
    whatsappPhone,
  ]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as any;
      if (!data || typeof data.type !== 'string') return;

      // 1) OAuth2 PKCE completion from our same-origin callback HTML
      if (event.origin === window.location.origin) {
        if (data.type === 'WHATSADS_OAUTH_SUCCESS') {
          oauthPopupRef.current = null;
          if (pendingRetryAfterOAuthRef.current) {
            pendingRetryAfterOAuthRef.current = false;
            emitGlobalToast({
              type: 'success',
              title: 'WhatsAds connecté',
              message: 'Ouverture du formulaire Vitrines Locales sur WhatsAds...',
            });
            void runPrepareAndOpenPopup();
          }
          return;
        }
        if (data.type === 'WHATSADS_OAUTH_ERROR') {
          pendingRetryAfterOAuthRef.current = false;
          oauthPopupRef.current = null;
          setBusy('idle');
          setInlineNotice(data.error || 'Connexion WhatsAds annulée.');
          return;
        }
      }

      // 2) Storefront created/updated confirmation from WhatsAds (verified strictly by origin)
      let allowedOrigin = '';
      try {
        allowedOrigin = new URL(whatsadsBaseUrl).origin;
      } catch {
        return;
      }
      if (event.origin !== allowedOrigin && event.origin !== window.location.origin) {
        return;
      }

      const evtType = String(data.type || '').trim();
      const isStorefrontDone =
        evtType === 'storefront.created' ||
        evtType === 'storefront.updated' ||
        evtType === 'WHATSADS_STOREFRONT_CREATED' ||
        evtType === 'WHATSADS_STOREFRONT_UPDATED';

      if (!isStorefrontDone) return;
      if (popupRef.current && event.source && event.source !== popupRef.current) return;

      const payloadBizId = String(
        data.geniisBusinessId ||
          data.externalBusinessId ||
          data.storefront?.geniisBusinessId ||
          data.storefront?.externalBusinessId ||
          geniisBusinessId,
      ).trim();
      if (payloadBizId && payloadBizId !== geniisBusinessId && event.origin === allowedOrigin) {
        // Ignore messages meant for another business card mounted simultaneously
        return;
      }

      try {
        popupRef.current?.close();
      } catch {
        // ignore cross-origin close restrictions
      }
      popupRef.current = null;
      setFallbackPopupUrl(null);
      setBusy('idle');

      const sf = data.storefront || data;
      const whatsadsBusinessId = String(
        sf.whatsadsBusinessId || sf.whatsads_business_id || sf.businessId || sf.id || '',
      ).trim();
      const vitrineSlug = String(sf.vitrineSlug || sf.vitrine_slug || sf.slug || '').trim();
      const vitrineUrl = String(sf.vitrineUrl || sf.vitrine_url || sf.publicUrl || sf.url || '').trim();

      if (!whatsadsBusinessId && !vitrineSlug) {
        void fetchLinkStatus(true);
        return;
      }

      apiFetch<{ link: WhatsAdsStorefrontLink }>('/api/whatsads/storefronts/link', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          geniisBusinessId,
          whatsadsBusinessId: whatsadsBusinessId || vitrineSlug,
          vitrineSlug: vitrineSlug || whatsadsBusinessId,
          vitrineUrl: vitrineUrl || undefined,
          businessName: sf.businessName || sf.name || businessName,
          category: sf.category || category,
          city: sf.city || city,
          countryCode: sf.countryCode || countryCode,
          status: sf.status || 'published',
          currency,
        }),
      })
        .then((saved) => {
          setLink(saved.link);
          notifyWhatsAdsStorefrontsChanged(organizationId);
          onLinked?.(saved.link);
          emitGlobalToast({
            type: 'success',
            title: 'Vitrine commerciale reliée',
            message: `Votre vitrine « ${saved.link.businessName || businessName} » est désormais active sur WhatsAds.`,
          });
        })
        .catch(() => {
          void fetchLinkStatus(true);
        });
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [
    businessName,
    category,
    city,
    countryCode,
    currency,
    fetchLinkStatus,
    geniisBusinessId,
    onLinked,
    organizationId,
    runPrepareAndOpenPopup,
    whatsadsBaseUrl,
  ]);

  function handleOpenActiveStorefront() {
    if (!link?.vitrineUrl) return;
    const popup = openCenteredPopup(link.vitrineUrl, 'whatsads_storefront_manage', 960, 780);
    if (!popup) {
      setFallbackPopupUrl(link.vitrineUrl);
    }
  }

  const isActive = Boolean(link && link.vitrineUrl);

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <button
        type="button"
        disabled={busy !== 'idle'}
        onClick={(e) => {
          e.stopPropagation();
          if (isActive) {
            handleOpenActiveStorefront();
          } else {
            void runPrepareAndOpenPopup();
          }
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-60 ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
        } ${
          isActive
            ? 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
            : 'border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50'
        }`}
      >
        {busy !== 'idle' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Store className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>
          {busy === 'oauth'
            ? 'Connexion WhatsAds...'
            : busy === 'prepare'
              ? 'Préparation...'
              : busy === 'popup'
                ? 'Finalisation ouverte...'
                : isActive
                  ? 'Vitrine active (Ouvrir / Gérer)'
                  : 'Créer votre vitrine commerciale'}
        </span>
        {isActive && busy === 'idle' && <ArrowUpRight className="w-3 h-3 shrink-0" />}
      </button>

      {inlineNotice && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug max-w-xs">
          {inlineNotice}
        </p>
      )}

      {fallbackPopupUrl && (
        <a
          href={fallbackPopupUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-[11px] font-medium text-sky-700 dark:text-sky-400 underline inline-flex items-center gap-1"
        >
          Ouvrir sur WhatsAds <ArrowUpRight className="w-3 h-3" />
        </a>
      )}
    </div>
  );
};
