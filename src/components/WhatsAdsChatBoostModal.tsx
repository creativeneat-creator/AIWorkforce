import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildWhatsAdsUtmUrl,
  type RevenueHunterOrganicAction,
  type WhatsAdsBridgeCampaign,
  type WhatsAdsChannelType,
  type WhatsAdsConnectionStatus,
  type WhatsAdsStudioRenderResult,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';

export interface WhatsAdsBoostPrefill {
  title?: string;
  headline?: string;
  bodyText?: string;
  productOrOffer?: string;
  mediaUrl?: string | null;
  agentName?: string | null;
  agentRole?: string | null;
}

interface WhatsAdsChatBoostModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  organizationName: string;
  prefill?: WhatsAdsBoostPrefill | null;
  onOpenFullHub?: () => void;
  onCampaignSubmitted?: (campaign: WhatsAdsBridgeCampaign) => void;
}

const CHANNEL_OPTIONS: Array<{
  id: WhatsAdsChannelType;
  label: string;
  ratio: string;
  note: string;
}> = [
  { id: 'whatsapp_status', label: 'Statut WhatsApp', ratio: '9:16', note: 'Story plein écran via relais vérifiés' },
  { id: 'whatsapp_channel', label: 'Chaîne WhatsApp', ratio: '4:5', note: 'Post sponsorisé dans les chaînes actives' },
  { id: 'tiktok', label: 'TikTok Relais', ratio: '9:16', note: 'Vidéo / animation verticale dynamique' },
  { id: 'instagram', label: 'Instagram Reels & Feed', ratio: '4:5', note: 'Visuel immersif 4:5 ou Story' },
  { id: 'facebook', label: 'Facebook Feed & Groupes', ratio: '1:1', note: 'Post carré fort engagement' },
  { id: 'youtube', label: 'YouTube Shorts & Vidéo', ratio: '16:9', note: 'Format paysage ou pré-roll' },
  { id: 'telegram', label: 'Canaux Telegram', ratio: '16:9', note: 'Bannière sponsorisée Telegram' },
  { id: 'web_partner', label: 'Réseau Sites Partenaires', ratio: '16:9', note: 'Affichage web & SEO natif' },
];

function formatMoneyMinor(minor: number, currency = 'XOF'): string {
  const zeroDec = ['XOF', 'XAF', 'JPY', 'GNF'].includes(currency.toUpperCase());
  const val = zeroDec ? minor : minor / 100;
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: zeroDec ? 0 : 2,
    }).format(val);
  } catch {
    return `${val.toLocaleString('fr-FR')} ${currency}`;
  }
}

function deriveHeadlineFromText(raw: string, fallbackOrg: string): string {
  const clean = raw
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return `${fallbackOrg} — Offre Spéciale`;
  const firstSentence = clean.split(/[.!?\n]/)[0]?.trim() || clean;
  return firstSentence.length > 78 ? `${firstSentence.slice(0, 75).trim()}...` : firstSentence;
}

function deriveBodyFromText(raw: string): string {
  const clean = raw.replace(/\r\n/g, '\n').trim();
  if (!clean) return '';
  return clean.length > 480 ? `${clean.slice(0, 477).trim()}...` : clean;
}

export const WhatsAdsChatBoostModal: React.FC<WhatsAdsChatBoostModalProps> = ({
  isOpen,
  onClose,
  organizationId,
  organizationName,
  prefill,
  onOpenFullHub,
  onCampaignSubmitted,
}) => {
  const [statusLoading, setStatusLoading] = useState(false);
  const [status, setStatus] = useState<WhatsAdsConnectionStatus | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<'oauth' | 'token' | 'studio' | 'prepare' | 'confirm' | 'pivot' | null>(null);
  const [planBResult, setPlanBResult] = useState<{
    hunterMessage: string;
    relanceCondition: string;
    organicActions: RevenueHunterOrganicAction[];
  } | null>(null);

  // Manual token connect state (when OAuth client not set or user prefers API key)
  const [showManualToken, setShowManualToken] = useState(false);
  const [baseUrlInput, setBaseUrlInput] = useState('https://whatsads.onrender.com');
  const [apiTokenInput, setApiTokenInput] = useState('');

  // Campaign form state prefilled from chat
  const [studioSource, setStudioSource] = useState<'whatsads_ai_studio' | 'geniis_agent_creative'>('whatsads_ai_studio');
  const [channelType, setChannelType] = useState<WhatsAdsChannelType>('whatsapp_status');
  const [creativeFormat, setCreativeFormat] = useState<'image_poster' | 'product_animation' | 'video_ad'>('image_poster');
  const [billingModel, setBillingModel] = useState<'CPV' | 'CPC' | 'CPA'>('CPV');
  const [countriesInput, setCountriesInput] = useState('BJ, CI, SN');
  const [targetCity, setTargetCity] = useState('');
  const [campaignTitle, setCampaignTitle] = useState('');
  const [productOrOffer, setProductOrOffer] = useState('');
  const [headline, setHeadline] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [aiStudioAssetId, setAiStudioAssetId] = useState<string | null>(null);
  const [creativePreview, setCreativePreview] = useState<WhatsAdsStudioRenderResult | null>(null);

  // Prepared campaign & checkout state
  const [prepared, setPrepared] = useState<{
    campaign: WhatsAdsBridgeCampaign;
    warning?: string;
  } | null>(null);
  const [checkoutFallbackUrl, setCheckoutFallbackUrl] = useState<string | null>(null);
  const [oauthFallbackUrl, setOauthFallbackUrl] = useState<string | null>(null);
  const [manualWaCampaignId, setManualWaCampaignId] = useState('');
  const [submittedCampaign, setSubmittedCampaign] = useState<WhatsAdsBridgeCampaign | null>(null);

  const checkoutPopupRef = useRef<Window | null>(null);
  const oauthPopupRef = useRef<Window | null>(null);

  const selectedChannel = useMemo(
    () => CHANNEL_OPTIONS.find((c) => c.id === channelType) || CHANNEL_OPTIONS[0],
    [channelType],
  );

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ status: WhatsAdsConnectionStatus }>(
        `/api/whatsads/status?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setStatus(res.status);
      if (res.status?.baseUrl) setBaseUrlInput(res.status.baseUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de vérifier le statut WhatsAds.');
    } finally {
      setStatusLoading(false);
    }
  }, [organizationId]);

  // Reset & prefill whenever modal opens with new context
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setPrepared(null);
    setCheckoutFallbackUrl(null);
    setOauthFallbackUrl(null);
    setSubmittedCampaign(null);
    setCreativePreview(null);
    setAiStudioAssetId(null);
    setManualWaCampaignId('');
    setPlanBResult(null);

    const rawBody = prefill?.bodyText || '';
    const derivedHeadline = prefill?.headline || deriveHeadlineFromText(rawBody, organizationName);
    const derivedBody = deriveBodyFromText(rawBody);
    const agentLabel = prefill?.agentName ? ` · ${prefill.agentName}` : '';

    setCampaignTitle(prefill?.title || `Boost WhatsAds${agentLabel} — ${organizationName}`);
    setProductOrOffer(prefill?.productOrOffer || derivedHeadline || organizationName);
    setHeadline(derivedHeadline);
    setBodyText(derivedBody);
    setMediaUrl(prefill?.mediaUrl || null);
    if (prefill?.mediaUrl) {
      setStudioSource('geniis_agent_creative');
    } else {
      setStudioSource('whatsads_ai_studio');
    }

    void fetchStatus();
  }, [isOpen, prefill, organizationName, fetchStatus]);

  // Listen to OAuth popup & Checkout popup postMessage events
  useEffect(() => {
    if (!isOpen) return;
    const onMsg = async (event: MessageEvent) => {
      const data = event?.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'WHATSADS_OAUTH_COMPLETE') {
        if (oauthPopupRef.current && !oauthPopupRef.current.closed) {
          oauthPopupRef.current.close();
        }
        if (data.ok) {
          emitGlobalToast({
            type: 'success',
            title: 'WhatsAds connecté',
            message: 'Votre compte WhatsAds et votre solde publicitaire sont reliés.',
          });
          await fetchStatus();
        } else {
          setErrorMsg(data.error || 'Connexion OAuth2 WhatsAds annulée ou refusée.');
        }
      }

      if (data.type === 'WHATSADS_CAMPAIGN_SUBMITTED') {
        const expectedOrigin = (() => {
          try {
            return new URL(status?.baseUrl || baseUrlInput).origin;
          } catch {
            return '';
          }
        })();
        if (expectedOrigin && event.origin !== expectedOrigin) return;

        if (checkoutPopupRef.current && !checkoutPopupRef.current.closed) {
          checkoutPopupRef.current.close();
        }

        const localId = prepared?.campaign?.id;
        if (localId) {
          try {
            const confirmed = await apiFetch<{ campaign: WhatsAdsBridgeCampaign }>(
              `/api/whatsads/campaigns/${encodeURIComponent(localId)}/confirm-submitted`,
              {
                method: 'POST',
                body: JSON.stringify({
                  organizationId,
                  whatsadsCampaignId: data.campaignId ? String(data.campaignId) : undefined,
                }),
              },
            );
            setSubmittedCampaign(confirmed.campaign);
            setPrepared(null);
            emitGlobalToast({
              type: 'success',
              title: 'Annonce lancée sur WhatsAds',
              message: 'Paiement Wallet confirmé : votre annonce est soumise pour diffusion.',
            });
            onCampaignSubmitted?.(confirmed.campaign);
          } catch (err: any) {
            setErrorMsg(err?.message || 'Campagne payée mais erreur lors de la confirmation locale.');
          }
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [isOpen, status?.baseUrl, baseUrlInput, prepared, organizationId, fetchStatus, onCampaignSubmitted]);

  if (!isOpen) return null;

  async function handleStartOAuth() {
    setBusy('oauth');
    setErrorMsg(null);
    setOauthFallbackUrl(null);
    try {
      const res = await apiFetch<{ url: string }>(
        `/api/whatsads/oauth/url?organizationId=${encodeURIComponent(organizationId)}&baseUrl=${encodeURIComponent(baseUrlInput)}`,
      );
      const popup = window.open(res.url, 'whatsads_oauth_popup', 'width=560,height=720');
      if (!popup) {
        setOauthFallbackUrl(res.url);
        setErrorMsg('Votre navigateur ou l’iframe a bloqué la fenêtre OAuth2. Cliquez sur le lien direct ci-dessous ou utilisez la connexion par Jeton API.');
        setShowManualToken(true);
      } else {
        oauthPopupRef.current = popup;
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Connexion OAuth2 indisponible pour le moment. Vous pouvez coller votre Jeton Bridge ci-dessous.');
      setShowManualToken(true);
    } finally {
      setBusy(null);
    }
  }

  async function handleConnectWithToken(e: React.FormEvent) {
    e.preventDefault();
    if (!apiTokenInput.trim()) {
      setErrorMsg('Collez votre clé API ou jeton Bridge WhatsAds.');
      return;
    }
    setBusy('token');
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ status: WhatsAdsConnectionStatus }>('/api/whatsads/connect-token', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          accessToken: apiTokenInput.trim(),
          baseUrl: baseUrlInput.trim() || undefined,
        }),
      });
      setStatus(res.status);
      setApiTokenInput('');
      setShowManualToken(false);
      emitGlobalToast({
        type: 'success',
        title: 'Compte WhatsAds relié',
        message: 'Votre coffre Geniis est connecté à WhatsAds.',
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de valider ce jeton WhatsAds.');
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateCreative() {
    setBusy('studio');
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ creative: WhatsAdsStudioRenderResult }>('/api/whatsads/studio/generate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          channelType,
          studioSource,
          creativeFormat,
          productOrOffer: productOrOffer.trim() || headline.trim() || organizationName,
          mode: 'budget_auto',
        }),
      });
      setCreativePreview(res.creative);
      if (res.creative.headline) setHeadline(res.creative.headline);
      if (res.creative.bodyText) setBodyText(res.creative.bodyText);
      if (res.creative.mediaUrl) setMediaUrl(res.creative.mediaUrl);
      if (res.creative.assetId) setAiStudioAssetId(res.creative.assetId);
      emitGlobalToast({
        type: 'success',
        title: 'Création adaptée générée',
        message: res.creative.message,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la génération Studio IA WhatsAds.');
    } finally {
      setBusy(null);
    }
  }

  async function handlePrepareCampaign() {
    setBusy('prepare');
    setErrorMsg(null);
    setCheckoutFallbackUrl(null);
    try {
      const countries = countriesInput
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
      const res = await apiFetch<{
        campaign: WhatsAdsBridgeCampaign;
        warning?: string;
      }>('/api/whatsads/campaigns/prepare', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          title: campaignTitle.trim() || `Campagne ${organizationName}`,
          objective: 'traffic',
          channelType,
          billingModel,
          targetCountries: countries.length ? countries : ['BJ'],
          targetCity: targetCity.trim() || undefined,
          headline: headline.trim() || `${organizationName} — Offre Spéciale`,
          bodyText: bodyText.trim() || productOrOffer.trim() || 'Découvrez notre offre dédiée.',
          mediaUrl: mediaUrl || undefined,
          studioSource,
          aiStudioAssetId,
          agentRole: prefill?.agentRole || 'desk_agent',
        }),
      });
      setPrepared(res);
      setManualWaCampaignId(res.campaign.whatsadsCampaignId || '');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de préparer la campagne sur WhatsAds.');
    } finally {
      setBusy(null);
    }
  }

  function handleOpenCheckoutPopup(url: string) {
    setCheckoutFallbackUrl(null);
    const popup = window.open(url, 'WhatsAdsCheckout', 'width=620,height=780');
    if (!popup) {
      setCheckoutFallbackUrl(url);
      return;
    }
    checkoutPopupRef.current = popup;
  }

  async function handleManualConfirmSubmitted() {
    if (!prepared) return;
    setBusy('confirm');
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ campaign: WhatsAdsBridgeCampaign }>(
        `/api/whatsads/campaigns/${encodeURIComponent(prepared.campaign.id)}/confirm-submitted`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            whatsadsCampaignId: manualWaCampaignId.trim() || undefined,
          }),
        },
      );
      setSubmittedCampaign(res.campaign);
      setPrepared(null);
      emitGlobalToast({
        type: 'success',
        title: 'Annonce confirmée sur WhatsAds',
        message: 'Suivi temps réel activé.',
      });
      onCampaignSubmitted?.(res.campaign);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la confirmation.');
    } finally {
      setBusy(null);
    }
  }

  async function handleDeclineAdsPivot() {
    setBusy('pivot');
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        objection: { relanceCondition: string };
        organicActions: RevenueHunterOrganicAction[];
        hunterMessage: string;
      }>('/api/revenue-hunter/objections', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          topic: headline.trim() || campaignTitle.trim() || 'Annonce WhatsAds depuis chat',
          reason: 'Refus temporaire de pub payante depuis le chat',
        }),
      });
      setPlanBResult({
        hunterMessage: res.hunterMessage,
        relanceCondition: res.objection?.relanceCondition || '',
        organicActions: res.organicActions || [],
      });
      emitGlobalToast({
        type: 'info',
        title: 'Plan B Chasseur (0 FCFA) activé',
        message: 'Le Chasseur respecte le refus pub mais poursuit avec 3 actions gratuites.',
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’activer le Plan B gratuit.');
    } finally {
      setBusy(null);
    }
  }

  const resolvedWhatsAdsUrl = buildWhatsAdsUtmUrl({
    baseUrl: status?.baseUrl || baseUrlInput,
    path: submittedCampaign?.whatsadsCampaignId
      ? `/advertiser/campaigns/${encodeURIComponent(submittedCampaign.whatsadsCampaignId)}`
      : '/advertiser/campaigns',
    organizationId,
    agentRole: prefill?.agentRole || 'chat_boost',
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Booster cette création avec WhatsAds"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  Booster avec WhatsAds
                </h3>
                {status?.connected && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" />
                    Connecté
                    {typeof status.walletBalanceMinor === 'number' &&
                      ` · ${formatMoneyMinor(status.walletBalanceMinor, status.currency || 'XOF')}`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Transformez ce message ou visuel de votre employé IA en campagne sponsorisée sur WhatsApp, TikTok, Instagram et Facebook sans quitter le chat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto text-xs">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-red-800 dark:text-red-200 flex items-start justify-between gap-2">
              <div className="space-y-1.5 min-w-0">
                <p>{errorMsg}</p>
                {oauthFallbackUrl && /^https?:\/\//i.test(oauthFallbackUrl) && (
                  <a
                    href={oauthFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline text-red-900 dark:text-red-100"
                  >
                    Ouvrir la connexion WhatsAds dans un nouvel onglet
                  </a>
                )}
              </div>
              <button type="button" onClick={() => setErrorMsg(null)} className="shrink-0 opacity-75 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {statusLoading && !status ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span>Vérification de votre liaison WhatsAds...</span>
            </div>
          ) : planBResult ? (
            /* PLAN B ORGANIQUE (0 FCFA) QUAND L'UTILISATEUR DIT NON À LA PUB */
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1.5">
                <div className="font-bold text-sm text-amber-950 dark:text-amber-100">
                  Mode Chasseur Obstiné · Plan B 100% Gratuit (0 FCFA)
                </div>
                <p className="text-xs text-amber-900 dark:text-amber-200">{planBResult.hunterMessage}</p>
                {planBResult.relanceCondition && (
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    <strong>Veille active :</strong> {planBResult.relanceCondition}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                {planBResult.organicActions.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{act.title}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                        {act.channel} · 0 FCFA
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800">
                      {act.actionScript}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">{act.expectedImpact}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(act.actionScript);
                          emitGlobalToast({
                            type: 'success',
                            title: 'Script copié',
                            message: 'Prêt à envoyer sur WhatsApp ou vos réseaux.',
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-medium inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Copier
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPlanBResult(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Finalement préparer une pub
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold"
                >
                  Revenir au chat
                </button>
              </div>
            </div>
          ) : submittedCampaign ? (
            /* STEP 4: LAUNCHED CONFIRMATION */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                    Annonce envoyée sur WhatsAds avec succès !
                  </div>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300">
                    « {submittedCampaign.title} » est désormais prise en charge par WhatsAds. Les impressions, clics et propositions Autopilot remonteront automatiquement en temps réel.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Canal &amp; Modèle</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {submittedCampaign.channelType} · {submittedCampaign.billingModel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Statut</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {submittedCampaign.status}
                  </span>
                </div>
                {submittedCampaign.worthPrediction && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Impact estimé (Worth)</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      ~{submittedCampaign.worthPrediction.estimatedViews.toLocaleString('fr-FR')} vues · ~{submittedCampaign.worthPrediction.estimatedClicks.toLocaleString('fr-FR')} clics
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <a
                  href={resolvedWhatsAdsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  Suivre sur WhatsAds <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {onOpenFullHub && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFullHub();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    Ouvrir Chasseur &amp; WhatsAds <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  Revenir au chat
                </button>
              </div>
            </div>
          ) : !status?.connected ? (
            /* STEP 1: NOT CONNECTED YET */
            <div className="space-y-4">
              <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      Étape 1/3 : Reliez votre compte WhatsAds en 1 clic
                    </h4>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                      Connectez votre espace annonceur WhatsAds une seule fois pour accéder au Studio IA, au calcul de devis Worth et au paiement direct par Wallet WhatsAds.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleStartOAuth}
                    className="px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-2"
                  >
                    {busy === 'oauth' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                    <span>Connecter WhatsAds en 1 clic (OAuth 2.0)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManualToken((prev) => !prev)}
                    className="px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {showManualToken ? 'Masquer Jeton API' : 'Ou coller un Jeton API'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void fetchStatus()}
                    className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-sky-700"
                    title="Actualiser le statut"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleDeclineAdsPivot()}
                    className="px-3 py-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold"
                  >
                    {busy === 'pivot' ? 'Calcul Plan B...' : 'Pas de pub → Plan B 0 FCFA'}
                  </button>
                </div>
              </div>

              {showManualToken && (
                <form
                  onSubmit={handleConnectWithToken}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
                >
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      URL du serveur WhatsAds
                    </label>
                    <input
                      type="url"
                      value={baseUrlInput}
                      onChange={(e) => setBaseUrlInput(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Jeton d’accès / Clé Bridge WhatsAds
                    </label>
                    <input
                      type="password"
                      value={apiTokenInput}
                      onChange={(e) => setApiTokenInput(e.target.value)}
                      placeholder="wac_... ou jeton OAuth Bearer"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold inline-flex items-center gap-1.5"
                  >
                    {busy === 'token' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Enregistrer &amp; Activer</span>
                  </button>
                </form>
              )}
            </div>
          ) : prepared ? (
            /* STEP 3: CHECKOUT & WORTH PREDICTION */
            <div className="space-y-4">
              {prepared.warning && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
                  {prepared.warning}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    Devis &amp; Prédiction Worth prêts
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrepared(null)}
                    className="text-sky-700 dark:text-sky-400 hover:underline font-medium"
                  >
                    Modifier l’annonce
                  </button>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200/70 dark:border-slate-800">
                  <span className="text-slate-500">Canal &amp; Modèle</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {selectedChannel.label} · {prepared.campaign.billingModel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimation tarifaire WhatsAds</span>
                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                    {prepared.campaign.estimatedCostMinor > 0
                      ? formatMoneyMinor(prepared.campaign.estimatedCostMinor, prepared.campaign.currency)
                      : 'Calculé au checkout WhatsAds'}
                  </span>
                </div>
                {prepared.campaign.worthPrediction && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 inline-flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                      Prédiction Worth
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      ~{prepared.campaign.worthPrediction.estimatedViews.toLocaleString('fr-FR')} vues ·{' '}
                      ~{prepared.campaign.worthPrediction.estimatedClicks.toLocaleString('fr-FR')} clics (
                      {prepared.campaign.worthPrediction.confidenceScore}% conf.)
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Accroche</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[300px]">
                    {prepared.campaign.headline}
                  </span>
                </div>
              </div>

              {prepared.campaign.checkoutUrl && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handleOpenCheckoutPopup(prepared.campaign.checkoutUrl!)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm"
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Payer avec mon Wallet &amp; Lancer sur WhatsAds</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                    La fenêtre sécurisée WhatsAds se fermera automatiquement dès que votre paiement Wallet sera confirmé.
                  </p>
                  {checkoutFallbackUrl && (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                      <span>Popup bloquée par votre navigateur :</span>
                      <a
                        href={checkoutFallbackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline inline-flex items-center gap-1"
                      >
                        Ouvrir le checkout WhatsAds <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                <label className="block font-medium text-slate-600 dark:text-slate-400">
                  Confirmation manuelle (si la fenêtre a été fermée manuellement)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={manualWaCampaignId}
                    onChange={(e) => setManualWaCampaignId(e.target.value)}
                    placeholder="ID campagne WhatsAds (optionnel)"
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleManualConfirmSubmitted}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {busy === 'confirm' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Confirmer l’envoi</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* STEP 2: PRE-FILLED AD FORM & WHATSADS AI STUDIO */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Canal WhatsAds
                  </label>
                  <select
                    value={channelType}
                    onChange={(e) => setChannelType(e.target.value as WhatsAdsChannelType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    {CHANNEL_OPTIONS.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.label} ({ch.ratio})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Facturation
                  </label>
                  <select
                    value={billingModel}
                    onChange={(e) => setBillingModel(e.target.value as 'CPV' | 'CPC' | 'CPA')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="CPV">CPV · Vue Worth vérifiée</option>
                    <option value="CPC">CPC · Clic vérifié</option>
                    <option value="CPA">CPA · Action / Lead</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Format Studio IA
                  </label>
                  <select
                    value={creativeFormat}
                    onChange={(e) => setCreativeFormat(e.target.value as any)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="image_poster">Affiche / Visuel ({selectedChannel.ratio})</option>
                    <option value="product_animation">Animation produit IA</option>
                    <option value="video_ad">Publicité Vidéo + Voix</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Pays ciblés (codes ISO)
                  </label>
                  <input
                    type="text"
                    value={countriesInput}
                    onChange={(e) => setCountriesInput(e.target.value)}
                    placeholder="BJ, CI, SN, TG, FR"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ville ciblée (optionnel)
                  </label>
                  <input
                    type="text"
                    value={targetCity}
                    onChange={(e) => setTargetCity(e.target.value)}
                    placeholder="Ex: Cotonou, Abidjan, Dakar..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Accroche publicitaire (Headline)
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={`Ex: ${organizationName} — Offre spéciale`}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Texte de l’annonce (pré-rempli depuis votre conversation)
                  </label>
                  <textarea
                    rows={4}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    placeholder="Texte commercial généré par votre agent ou saisi librement..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Visual / Studio AI Preview Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-semibold">
                    <ImageIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>
                      {mediaUrl || creativePreview?.previewSvgDataUrl
                        ? `Visuel prêt (${selectedChannel.ratio})`
                        : 'Aucun visuel sélectionné pour le moment'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleGenerateCreative}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50 text-white dark:text-slate-900 font-semibold inline-flex items-center gap-1.5"
                  >
                    {busy === 'studio' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {mediaUrl ? 'Régénérer via Studio IA WhatsAds' : 'Générer via Studio IA WhatsAds'}
                    </span>
                  </button>
                </div>

                {(mediaUrl || creativePreview?.previewSvgDataUrl) && (
                  <div className="flex items-center gap-3">
                    <img
                      src={mediaUrl || creativePreview?.previewSvgDataUrl || ''}
                      alt={headline || 'Aperçu annonce WhatsAds'}
                      className="w-24 h-24 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-900 shrink-0"
                    />
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1 min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {creativePreview?.message || 'Visuel récupéré depuis la conversation et prêt pour la diffusion WhatsAds.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaUrl(null);
                          setCreativePreview(null);
                          setAiStudioAssetId(null);
                        }}
                        className="text-red-600 dark:text-red-400 hover:underline font-medium"
                      >
                        Retirer ce visuel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {onOpenFullHub ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFullHub();
                    }}
                    className="text-slate-500 hover:text-sky-700 dark:hover:text-sky-400 font-medium inline-flex items-center gap-1"
                  >
                    Tableau complet Chasseur &amp; Autopilot <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleDeclineAdsPivot()}
                    className="px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 font-semibold"
                    title="Refuser la pub payante pour cette offre : le Chasseur pivote sur 3 actions gratuites à 0 FCFA"
                  >
                    {busy === 'pivot' ? 'Pivot 0 FCFA...' : 'Pas de pub → Plan B gratuit'}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || !headline.trim()}
                    onClick={handlePrepareCampaign}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-2 shadow-xs"
                  >
                    {busy === 'prepare' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Megaphone className="w-4 h-4" />
                    )}
                    <span>Estimer (Worth) &amp; Payer sur WhatsAds</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
