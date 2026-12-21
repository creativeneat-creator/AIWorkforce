import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Flame,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Megaphone,
  Package,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Swords,
  Target,
  TrendingUp,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildWhatsAdsUtmUrl,
  type AgentAccessRequest,
  type CreditPackSpec,
  type FeexPayGatewayInfo,
  type PaymentGatewayReadiness,
  type RevenueHunterCompetitorDuel,
  type RevenueHunterEntitlement,
  type RevenueHunterOrganicAction,
  type RevenueHunterProfile,
  type RevenueLeadOpportunity,
  type SupportedLanguage,
  type UiMode,
  type WhatsAdsAutopilotProposal,
  type WhatsAdsBridgeCampaign,
  type WhatsAdsChannelType,
  type WhatsAdsConnectionStatus,
  type WhatsAdsStudioRenderResult,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { GeneralPaymentModal } from './GeneralPaymentModal';
import { WhatsAdsStorefrontsTab } from './WhatsAdsStorefrontsTab';

interface RevenueHunterWhatsAdsViewProps {
  uiMode: UiMode;
  language?: SupportedLanguage;
  currency?: SupportedCurrency;
  organizationId: string;
  organizationName: string;
  organizationCountry?: string;
  onRefreshWorkspace?: () => void;
}

type ActiveTab = 'hunter' | 'permissions' | 'studio_bridge' | 'stats' | 'storefronts';

const CHANNEL_OPTIONS: {
  id: WhatsAdsChannelType;
  label: string;
  ratio: string;
  formatNote: string;
}[] = [
  { id: 'whatsapp_status', label: 'Statuts WhatsApp', ratio: '9:16', formatNote: 'Vertical plein écran (1080×1920)' },
  { id: 'whatsapp_channel', label: 'Chaînes WhatsApp', ratio: '1:1', formatNote: 'Carré net (1080×1080)' },
  { id: 'tiktok', label: 'TikTok Créateurs', ratio: '9:16', formatNote: 'Vidéo courte & hook 3s (9:16)' },
  { id: 'instagram', label: 'Instagram Reels / Stories', ratio: '9:16', formatNote: 'Story / Reel haute rétention (9:16)' },
  { id: 'facebook', label: 'Facebook Pages & Reels', ratio: '4:5', formatNote: 'Fil & Reels optimisé mobile (4:5)' },
  { id: 'youtube', label: 'YouTube Shorts / Vidéo', ratio: '16:9', formatNote: 'Sponsoring vidéo & Shorts' },
  { id: 'telegram', label: 'Chaînes Telegram', ratio: '1:1', formatNote: 'Bannière + bouton conversion' },
  { id: 'web_partner', label: 'Sites & Blogs Partenaires', ratio: '16:9', formatNote: 'Native Display haute visibilité' },
];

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

export const RevenueHunterWhatsAdsView: React.FC<RevenueHunterWhatsAdsViewProps> = ({
  uiMode,
  language = 'fr',
  currency = 'XOF',
  organizationId,
  organizationName,
  organizationCountry = 'BJ',
  onRefreshWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    try {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'storefronts' || tabParam === 'vitrines') return 'storefronts';
    } catch {
      // ignore
    }
    return 'hunter';
  });
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [profile, setProfile] = useState<RevenueHunterProfile | null>(null);
  const [leads, setLeads] = useState<RevenueLeadOpportunity[]>([]);
  const [accessRequests, setAccessRequests] = useState<AgentAccessRequest[]>([]);
  const [whatsadsStatus, setWhatsadsStatus] = useState<WhatsAdsConnectionStatus | null>(null);
  const [campaigns, setCampaigns] = useState<WhatsAdsBridgeCampaign[]>([]);
  const [autopilotProposals, setAutopilotProposals] = useState<WhatsAdsAutopilotProposal[]>([]);
  const [retargetChannel, setRetargetChannel] = useState<WhatsAdsChannelType>('whatsapp_status');
  const [retargetSegment, setRetargetSegment] = useState<'hot_buyers' | 'returning_visitors'>('hot_buyers');
  const [entitlement, setEntitlement] = useState<RevenueHunterEntitlement | null>(null);
  const [addonModalOpen, setAddonModalOpen] = useState(false);
  const [gatewayState, setGatewayState] = useState<{
    packs?: CreditPackSpec[];
    feexpayInfo?: FeexPayGatewayInfo | null;
    paymentReadiness?: PaymentGatewayReadiness;
    treasury?: {
      bankAccountHolder: string | null;
      bankName?: string | null;
      bankIbanMasked: string | null;
      bankBic: string | null;
      cryptoNetwork: string;
      cryptoAddress: string | null;
    };
  } | null>(null);

  // DNA & Scan form states
  const [offerInput, setOfferInput] = useState('');
  const [icpInput, setIcpInput] = useState('');
  const [valuePropInput, setValuePropInput] = useState('');
  const [countriesInput, setCountriesInput] = useState(organizationCountry || 'BJ, SN, CI, FR');
  const [citiesInput, setCitiesInput] = useState('Cotonou, Abidjan, Dakar, Paris');
  const [competitorsInput, setCompetitorsInput] = useState('');
  const [competitorUrlsInput, setCompetitorUrlsInput] = useState('');
  const [scanTopic, setScanTopic] = useState('');
  const [companyDifficultiesInput, setCompanyDifficultiesInput] = useState('');
  const [aiMode, setAiMode] = useState<'eco' | 'premium'>('eco');
  const [competitorNotes, setCompetitorNotes] = useState<string | null>(null);

  // Express Zéro Jargon (Particuliers & Commerçants)
  const [expressNeedInput, setExpressNeedInput] = useState('');
  const [expressCityInput, setExpressCityInput] = useState('');
  const [expressResult, setExpressResult] = useState<{
    title: string;
    headline: string;
    bodyText: string;
    channelType: WhatsAdsChannelType;
    targetCity: string;
    freePitch: string;
    simpleAdvice: string;
  } | null>(null);

  // Duel Concurrentiel 1-Lien
  const [duelCompName, setDuelCompName] = useState('');
  const [duelCompUrl, setDuelCompUrl] = useState('');

  // Stock Dormant -> Cash Flash 48h
  const [flashStockInput, setFlashStockInput] = useState('');
  const [flashDiscountInput, setFlashDiscountInput] = useState('-20% pendant 48h ou livraison offerte');
  const [flashResult, setFlashResult] = useState<{
    title: string;
    headline: string;
    bodyText: string;
    channelType: WhatsAdsChannelType;
    targetCity: string;
    organicPitch: string;
  } | null>(null);
  const [wonRevenueDrafts, setWonRevenueDrafts] = useState<Record<string, string>>({});

  // Custom agent access request creator
  const [newReqTool, setNewReqTool] = useState('LinkedIn Sales Navigator');
  const [newReqScope, setNewReqScope] = useState('Recherche décideurs & prospection ciblée');
  const [newReqReason, setNewReqReason] = useState(
    'Contacter les directeurs commerciaux et acheteurs B2B identifiés lors de la veille.',
  );

  // WhatsAds Connect states
  const [bridgeTokenInput, setBridgeTokenInput] = useState('');
  const [accountLabelInput, setAccountLabelInput] = useState('');
  const [whatsadsBaseUrlInput, setWhatsadsBaseUrlInput] = useState('https://whatsads.onrender.com');
  const [oauthFallbackUrl, setOauthFallbackUrl] = useState<string | null>(null);
  const oauthPopupRef = useRef<Window | null>(null);
  const checkoutPopupRef = useRef<Window | null>(null);
  const [checkoutFallbackUrl, setCheckoutFallbackUrl] = useState<string | null>(null);

  // Dual-Studio & Native Ad Preparation states
  const [studioSource, setStudioSource] = useState<'whatsads_ai_studio' | 'geniis_agent_creative'>('whatsads_ai_studio');
  const [creativeFormat, setCreativeFormat] = useState<'image_poster' | 'product_animation' | 'video_ad'>('image_poster');
  const [channelType, setChannelType] = useState<WhatsAdsChannelType>('whatsapp_status');
  const [billingModel, setBillingModel] = useState<'CPV' | 'CPC' | 'CPA'>('CPV');
  const [campaignTitle, setCampaignTitle] = useState(`Campagne Acquisition · ${organizationName}`);
  const [productOrOffer, setProductOrOffer] = useState('');
  const [targetAudienceText, setTargetAudienceText] = useState('');
  const [targetCity, setTargetCity] = useState('');
  const [headline, setHeadline] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [creativePreview, setCreativePreview] = useState<WhatsAdsStudioRenderResult | null>(null);

  // Native Checkout Bridge Modal
  const [checkoutCampaign, setCheckoutCampaign] = useState<{
    campaign: WhatsAdsBridgeCampaign;
    bridgeMode: string;
    warning?: string;
  } | null>(null);
  const [manualWaCampaignId, setManualWaCampaignId] = useState('');

  const loadState = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await apiFetch<{
        profile: RevenueHunterProfile | null;
        leads: RevenueLeadOpportunity[];
        accessRequests: AgentAccessRequest[];
        whatsadsStatus: WhatsAdsConnectionStatus;
        campaigns: WhatsAdsBridgeCampaign[];
        autopilotProposals?: WhatsAdsAutopilotProposal[];
        entitlement?: RevenueHunterEntitlement;
      }>(`/api/revenue-hunter/state?organizationId=${encodeURIComponent(organizationId)}`);

      setProfile(data.profile);
      setLeads(data.leads || []);
      setAccessRequests(data.accessRequests || []);
      setWhatsadsStatus(data.whatsadsStatus);
      setCampaigns(data.campaigns || []);
      setAutopilotProposals(data.autopilotProposals || []);
      setEntitlement(data.entitlement || null);

      if (data.profile) {
        setOfferInput(data.profile.companyOfferSummary || '');
        setIcpInput(data.profile.idealCustomerProfile || '');
        setValuePropInput(data.profile.valueProposition || '');
        if (data.profile.targetCountries?.length) {
          setCountriesInput(data.profile.targetCountries.join(', '));
        }
        if (data.profile.targetCities?.length) {
          setCitiesInput(data.profile.targetCities.join(', '));
        }
        if (data.profile.competitorNames?.length) {
          setCompetitorsInput(data.profile.competitorNames.join(', '));
        }
        if (data.profile.competitorUrls?.length) {
          setCompetitorUrlsInput(data.profile.competitorUrls.join(', '));
        }
      }
      if (data.whatsadsStatus?.baseUrl) {
        setWhatsadsBaseUrlInput(data.whatsadsStatus.baseUrl);
      }
      if (data.whatsadsStatus?.connected) {
        apiFetch<{ proposals: WhatsAdsAutopilotProposal[] }>(
          `/api/whatsads/autopilot/proposals?organizationId=${encodeURIComponent(organizationId)}&status=pending_approval`,
          { skipConfirm: true },
        )
          .then((ap) => {
            if (Array.isArray(ap.proposals)) setAutopilotProposals(ap.proposals);
          })
          .catch(() => undefined);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de charger l’espace Chasseur de Clients & WhatsAds.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Listen for OAuth popup completion AND WhatsAds Native Checkout postMessage
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as any;
      if (!data || typeof data.type !== 'string') return;

      if (event.origin === window.location.origin) {
        if (data.type === 'WHATSADS_OAUTH_SUCCESS') {
          oauthPopupRef.current = null;
          setOauthFallbackUrl(null);
          emitGlobalToast({
            type: 'success',
            title: 'WhatsAds connecté',
            message: 'Votre compte WhatsAds et votre solde publicitaire sont reliés à Geniis.',
          });
          loadState();
        } else if (data.type === 'WHATSADS_OAUTH_ERROR') {
          oauthPopupRef.current = null;
          setErrorBanner(data.error || 'Connexion OAuth WhatsAds refusée.');
        }
      }

      try {
        const expectedWaOrigin = new URL(whatsadsStatus?.baseUrl || whatsadsBaseUrlInput).origin;
        if (event.origin === expectedWaOrigin && data.type === 'WHATSADS_CAMPAIGN_SUBMITTED') {
          try {
            checkoutPopupRef.current?.close();
          } catch {
            // ignore cross-window close restrictions
          }
          checkoutPopupRef.current = null;
          setCheckoutFallbackUrl(null);

          const localId = checkoutCampaign?.campaign.id;
          if (localId) {
            apiFetch<{ campaign: WhatsAdsBridgeCampaign }>(
              `/api/whatsads/campaigns/${encodeURIComponent(localId)}/confirm-submitted`,
              {
                method: 'POST',
                body: JSON.stringify({
                  organizationId,
                  whatsadsCampaignId: data.campaignId ? String(data.campaignId) : undefined,
                  status: 'submitted_for_approval',
                }),
              },
            )
              .then(() => {
                setCheckoutCampaign(null);
                setActiveTab('stats');
                emitGlobalToast({
                  type: 'success',
                  title: 'Annonce envoyée à WhatsAds',
                  message: 'Paiement WhatsAds confirmé : votre annonce est en file d’approbation.',
                });
                loadState();
              })
              .catch(() => loadState());
          } else {
            loadState();
          }
        }
      } catch {
        // ignore invalid origin parsing
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [checkoutCampaign, loadState, organizationId, whatsadsBaseUrlInput, whatsadsStatus?.baseUrl]);

  const pendingPermissionsCount = useMemo(
    () => accessRequests.filter((r) => r.status === 'pending').length,
    [accessRequests],
  );

  const selectedChannelInfo = useMemo(
    () => CHANNEL_OPTIONS.find((c) => c.id === channelType) || CHANNEL_OPTIONS[0],
    [channelType],
  );

  async function handleActivateAndScanDna() {
    setBusyAction('activate');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{
        profile: RevenueHunterProfile;
        agentCreated: boolean;
      }>('/api/revenue-hunter/activate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          companyOfferSummary: offerInput.trim() || undefined,
          idealCustomerProfile: icpInput.trim() || undefined,
          valueProposition: valuePropInput.trim() || undefined,
          targetCountries: countriesInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          targetCities: citiesInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          competitorNames: competitorsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          competitorUrls: competitorUrlsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          mode: aiMode,
        }),
      });
      setProfile(res.profile);
      emitGlobalToast({
        type: 'success',
        title: res.agentCreated ? 'Agent Chasseur recruté' : 'ADN Entreprise mis à jour',
        message: 'Votre agent spécialisé a scanné vos fondements et prépare sa prospection.',
      });
      await loadState();
      onRefreshWorkspace?.();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur lors de l’activation de l’Agent Chasseur.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunScan() {
    setBusyAction('scan');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{
        leads: RevenueLeadOpportunity[];
        competitorNotes: string;
        organicActions?: RevenueHunterOrganicAction[];
      }>('/api/revenue-hunter/scan', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          focusTopic: scanTopic.trim() || undefined,
          companyDifficulties: companyDifficultiesInput.trim() || undefined,
          mode: aiMode,
        }),
      });
      setCompetitorNotes(res.competitorNotes || null);
      emitGlobalToast({
        type: 'success',
        title: 'Scan clients & veille terminé',
        message: `${res.leads.length} nouvelle(s) opportunité(s) et ${(res.organicActions || []).length} action(s) gratuites 0 FCFA générées.`,
      });
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur durant le scan clients et veille concurrentielle.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateLeadStatus(
    leadId: string,
    status: RevenueLeadOpportunity['status'],
    wonRevenueMinor?: number,
  ) {
    try {
      const res = await apiFetch<{ lead: RevenueLeadOpportunity }>(
        `/api/revenue-hunter/leads/${encodeURIComponent(leadId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ organizationId, status, wonRevenueMinor }),
        },
      );
      setLeads((prev) => prev.map((l) => (l.id === leadId ? res.lead : l)));
      if (status === 'won') {
        emitGlobalToast({
          type: 'success',
          title: 'Vente enregistrée dans le ROI Cash',
          message: 'Votre tableau de rentabilité réel a été mis à jour.',
        });
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de mettre à jour ce prospect.');
    }
  }

  async function handleRecordNoAdsPivot() {
    setBusyAction('pivot-no-ads');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{
        hunterMessage: string;
        organicActions: RevenueHunterOrganicAction[];
      }>('/api/revenue-hunter/objections', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          topic: scanTopic.trim() || 'Campagne publicitaire générale',
          reason: 'Refus temporaire de budget pub — pivot Plan B gratuit',
          mode: aiMode,
        }),
      });
      emitGlobalToast({
        type: 'info',
        title: 'Plan B Chasseur (0 FCFA) activé',
        message: res.hunterMessage,
      });
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur activation Plan B gratuit.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleOrganicAction(action: RevenueHunterOrganicAction) {
    const nextStatus = action.status === 'done' ? 'ready' : 'done';
    try {
      const res = await apiFetch<{ organicPlaybook: RevenueHunterOrganicAction[] }>(
        `/api/revenue-hunter/organic-actions/${encodeURIComponent(action.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ organizationId, status: nextStatus }),
        },
      );
      setProfile((prev) => (prev ? { ...prev, organicPlaybook: res.organicPlaybook } : prev));
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de mettre à jour cette action.');
    }
  }

  async function handleExpressZeroJargon(e: React.FormEvent) {
    e.preventDefault();
    if (!expressNeedInput.trim()) return;
    setBusyAction('express-launch');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ express: typeof expressResult }>('/api/revenue-hunter/express-launch', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          plainNeed: expressNeedInput.trim(),
          cityOrArea: expressCityInput.trim() || undefined,
          mode: aiMode,
        }),
      });
      setExpressResult(res.express);
      emitGlobalToast({
        type: 'success',
        title: 'Offre Express prête !',
        message: 'Texte gratuit et annonce WhatsAds générés en 1 clic.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de générer l’offre express.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunCompetitorDuel(e: React.FormEvent) {
    e.preventDefault();
    if (!duelCompName.trim() && !duelCompUrl.trim()) return;
    setBusyAction('comp-duel');
    setErrorBanner(null);
    try {
      await apiFetch<{ duel: RevenueHunterCompetitorDuel }>('/api/revenue-hunter/competitor-duel', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          competitorName: duelCompName.trim() || duelCompUrl.trim(),
          competitorUrl: duelCompUrl.trim() || undefined,
          mode: aiMode,
        }),
      });
      setDuelCompName('');
      setDuelCompUrl('');
      emitGlobalToast({
        type: 'success',
        title: 'Duel Concurrentiel prêt',
        message: 'Failles identifiées et contre-offre WhatsAds générée.',
      });
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur lors du duel concurrentiel.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGenerateDormantFlash(e: React.FormEvent) {
    e.preventDefault();
    if (!flashStockInput.trim()) return;
    setBusyAction('stock-flash');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ flash: typeof flashResult }>('/api/revenue-hunter/dormant-stock-flash', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          stockOrSlowOffer: flashStockInput.trim(),
          discountOrBonus: flashDiscountInput.trim() || undefined,
          mode: aiMode,
        }),
      });
      setFlashResult(res.flash);
      emitGlobalToast({
        type: 'success',
        title: 'Offre Flash 48h générée',
        message: 'Prête à transformer votre stock dormant en cash.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur lors de la création de l’offre flash.');
    } finally {
      setBusyAction(null);
    }
  }

  function sendBlueprintToWhatsAdsStudio(bp: {
    title: string;
    headline: string;
    bodyText: string;
    channelType: WhatsAdsChannelType;
    targetCity?: string;
  }) {
    setChannelType(bp.channelType || 'whatsapp_status');
    setCampaignTitle(bp.title);
    setHeadline(bp.headline);
    setBodyText(bp.bodyText);
    setProductOrOffer(bp.headline);
    if (bp.targetCity) setTargetCity(bp.targetCity);
    setActiveTab('studio_bridge');
  }

  async function handleResolvePermission(requestId: string, decision: 'approved' | 'revoked') {
    setBusyAction(`perm-${requestId}`);
    try {
      await apiFetch(`/api/revenue-hunter/access-requests/${encodeURIComponent(requestId)}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      setAccessRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: decision } : r)),
      );
      emitGlobalToast({
        type: decision === 'approved' ? 'success' : 'info',
        title: decision === 'approved' ? 'Accès accordé' : 'Accès révoqué',
        message: 'Le périmètre d’action de votre agent a été mis à jour.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de valider cette demande d’accès.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateAccessRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!newReqTool.trim() || !newReqScope.trim()) return;
    setBusyAction('new-req');
    try {
      const res = await apiFetch<{ request: AgentAccessRequest }>('/api/revenue-hunter/access-requests', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: profile?.activeAgentId || null,
          agentName: profile?.activeAgentName || 'Agent Chasseur Clients IA',
          requestedTool: newReqTool.trim(),
          scopeDescription: newReqScope.trim(),
          reason: newReqReason.trim() || 'Accès demandé pour la prospection active.',
          riskClass: 'C',
        }),
      });
      setAccessRequests((prev) => [res.request, ...prev]);
      emitGlobalToast({
        type: 'info',
        title: 'Demande ajoutée',
        message: 'Validez-la d’un clic quand vous êtes prêt à autoriser ce canal.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur création demande d’accès.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleStartOAuthConnect() {
    setBusyAction('oauth');
    setErrorBanner(null);
    setOauthFallbackUrl(null);
    try {
      const { url } = await apiFetch<{ url: string }>(
        `/api/whatsads/oauth/url?organizationId=${encodeURIComponent(organizationId)}&baseUrl=${encodeURIComponent(whatsadsBaseUrlInput)}`,
      );
      const popup = window.open(url, 'whatsads_oauth_popup', 'width=560,height=720');
      if (!popup) {
        setOauthFallbackUrl(url);
        setBusyAction(null);
        return;
      }
      oauthPopupRef.current = popup;
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          oauthPopupRef.current = null;
          setBusyAction(null);
          loadState();
        }
      }, 500);
    } catch (err: any) {
      setBusyAction(null);
      setErrorBanner(err?.message || 'OAuth2 WhatsAds non disponible pour le moment.');
    }
  }

  async function handleConnectBridgeToken(e: React.FormEvent) {
    e.preventDefault();
    if (!bridgeTokenInput.trim()) return;
    setBusyAction('token');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ status: WhatsAdsConnectionStatus }>('/api/whatsads/connect-token', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          accessToken: bridgeTokenInput.trim(),
          accountLabel: accountLabelInput.trim() || undefined,
          baseUrl: whatsadsBaseUrlInput.trim() || undefined,
        }),
      });
      setWhatsadsStatus(res.status);
      setBridgeTokenInput('');
      emitGlobalToast({
        type: 'success',
        title: 'Pont WhatsAds actif',
        message: 'Jeton Bridge chiffré et enregistré dans le coffre de votre entreprise.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de valider ce jeton WhatsAds.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDisconnectWhatsAds() {
    setBusyAction('disconnect');
    try {
      const res = await apiFetch<{ status: WhatsAdsConnectionStatus }>('/api/whatsads/disconnect', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setWhatsadsStatus(res.status);
      emitGlobalToast({
        type: 'info',
        title: 'WhatsAds déconnecté',
        message: 'La liaison avec votre compte WhatsAds a été révoquée.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur lors de la déconnexion WhatsAds.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGenerateCreative() {
    const offerText = productOrOffer.trim() || offerInput.trim() || organizationName;
    setBusyAction('studio');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ creative: WhatsAdsStudioRenderResult }>('/api/whatsads/studio/generate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          channelType,
          studioSource,
          creativeFormat,
          productOrOffer: offerText,
          targetAudience: targetAudienceText.trim() || icpInput.trim() || undefined,
          mode: aiMode,
        }),
      });
      setCreativePreview(res.creative);
      setHeadline(res.creative.headline || '');
      setBodyText(res.creative.bodyText || '');
      emitGlobalToast({
        type: 'success',
        title: 'Création publicitaire générée',
        message: res.creative.message,
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur de génération créative.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePrepareCheckoutBridge() {
    setBusyAction('prepare');
    setErrorBanner(null);
    setCheckoutFallbackUrl(null);
    try {
      const countries = countriesInput
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const res = await apiFetch<{
        campaign: WhatsAdsBridgeCampaign;
        pricingResolved: boolean;
        bridgeMode: string;
        warning?: string;
      }>('/api/whatsads/campaigns/prepare', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          title: campaignTitle.trim() || `Campagne ${organizationName}`,
          objective: 'traffic',
          channelType,
          billingModel,
          targetCountries: countries.length ? countries : [organizationCountry || 'BJ'],
          targetCity: targetCity.trim() || undefined,
          headline: headline.trim() || `${organizationName} · Offre Spéciale`,
          bodyText:
            bodyText.trim() ||
            creativePreview?.bodyText ||
            offerInput.trim() ||
            'Découvrez notre offre dédiée et discutez directement sur WhatsApp.',
          mediaUrl: creativePreview?.mediaUrl || undefined,
          studioSource,
          aiStudioAssetId: creativePreview?.assetId || null,
        }),
      });
      setCheckoutCampaign(res);
      setManualWaCampaignId(res.campaign.whatsadsCampaignId || '');
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur préparation de la campagne sur WhatsAds.');
    } finally {
      setBusyAction(null);
    }
  }

  function handleOpenCheckoutPopup(checkoutUrl: string) {
    setCheckoutFallbackUrl(null);
    const width = 960;
    const height = 780;
    const left = Math.max(0, Math.round((window.screenLeft ?? window.screenX ?? 0) + ((window.innerWidth || screen.width) - width) / 2));
    const top = Math.max(0, Math.round((window.screenTop ?? window.screenY ?? 0) + ((window.innerHeight || screen.height) - height) / 2));
    const popup = window.open(
      checkoutUrl,
      'WhatsAdsCheckout',
      `scrollbars=yes,resizable=yes,width=${width},height=${height},top=${top},left=${left}`,
    );
    if (!popup) {
      setCheckoutFallbackUrl(checkoutUrl);
      return;
    }
    checkoutPopupRef.current = popup;
  }

  async function handleRefreshAutopilotProposals() {
    setBusyAction('autopilot-refresh');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ proposals: WhatsAdsAutopilotProposal[] }>(
        `/api/whatsads/autopilot/proposals?organizationId=${encodeURIComponent(organizationId)}&status=pending_approval`,
      );
      setAutopilotProposals(res.proposals || []);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de charger les propositions Autopilot WhatsAds.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDecideAutopilotProposal(proposalId: string, decision: 'approved' | 'rejected') {
    setBusyAction(`autopilot-${proposalId}`);
    setErrorBanner(null);
    try {
      await apiFetch(`/api/whatsads/autopilot/proposals/${encodeURIComponent(proposalId)}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          decision,
          actorId: profile?.activeAgentId || 'geniis_supervisor',
          note:
            decision === 'approved'
              ? 'Optimisation approuvée en 1 clic par le superviseur Geniis'
              : 'Proposition écartée par le superviseur Geniis',
        }),
      });
      setAutopilotProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? { ...p, status: decision } : p)),
      );
      emitGlobalToast({
        type: decision === 'approved' ? 'success' : 'info',
        title: decision === 'approved' ? 'Optimisation Autopilot approuvée' : 'Proposition Autopilot rejetée',
        message: 'La décision a été transmise à WhatsAds.',
      });
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de valider cette décision Autopilot.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRetargetFromSeo() {
    setBusyAction('retarget-seo');
    setErrorBanner(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        campaign?: WhatsAdsBridgeCampaign | null;
        checkoutUrl?: string | null;
      }>('/api/whatsads/retarget-from-seo', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          segment: retargetSegment,
          targetChannel: retargetChannel,
        }),
      });
      emitGlobalToast({
        type: 'success',
        title: 'Reciblage SEO déclenché',
        message: res.message,
      });
      if (res.campaign?.checkoutUrl || res.checkoutUrl) {
        const targetCamp =
          res.campaign ||
          ({
            id: `retarget-${Date.now()}`,
            organizationId,
            title: `Reciblage SEO (${retargetSegment})`,
            objective: 'retargeting',
            channelType: retargetChannel,
            billingModel: 'CPV',
            targetCountries: ['BJ'],
            headline: 'Offre ciblée visiteurs chauds',
            bodyText: res.message,
            studioSource: 'whatsads_ai_studio',
            estimatedCostMinor: 0,
            currency: whatsadsStatus?.currency || 'XOF',
            status: 'draft_prepared',
            checkoutUrl: res.checkoutUrl,
            impressions: 0,
            worthVerifiedViews: 0,
            clicks: 0,
            leadsCaptured: 0,
            spentMinor: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          } as WhatsAdsBridgeCampaign);
        setCheckoutCampaign({ campaign: targetCamp, bridgeMode: 'whatsads_native_bridge' });
      }
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Erreur lors du reciblage SEO WhatsAds.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmSubmittedOnWhatsAds() {
    if (!checkoutCampaign) return;
    setBusyAction('confirm-submit');
    try {
      await apiFetch(`/api/whatsads/campaigns/${encodeURIComponent(checkoutCampaign.campaign.id)}/confirm-submitted`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          whatsadsCampaignId: manualWaCampaignId.trim() || undefined,
          status: 'submitted_for_approval',
        }),
      });
      setCheckoutCampaign(null);
      setActiveTab('stats');
      emitGlobalToast({
        type: 'success',
        title: 'Campagne enregistrée',
        message: 'Le suivi Worth et les webhooks temps réel sont désormais actifs.',
      });
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de confirmer la soumission.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncCampaignStats(localCampaignId: string) {
    setBusyAction(`sync-${localCampaignId}`);
    try {
      await apiFetch(`/api/whatsads/campaigns/${encodeURIComponent(localCampaignId)}/sync-stats`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      await loadState();
    } catch (err: any) {
      setErrorBanner(err?.message || 'Impossible de rafraîchir les statistiques WhatsAds.');
    } finally {
      setBusyAction(null);
    }
  }

  function handleSendLeadToStudio(lead: RevenueLeadOpportunity) {
    setChannelType(lead.recommendedWhatsAdsChannel || 'whatsapp_status');
    setProductOrOffer(lead.needSummary);
    setTargetAudienceText(`${lead.leadName} (${lead.city || lead.country})`);
    setTargetCity(lead.city || '');
    setCampaignTitle(`Relais ${lead.channel} · ${lead.leadName.slice(0, 32)}`);
    setHeadline(`${lead.leadName} : passez à l’action`);
    setBodyText(lead.recommendedPitch);
    setActiveTab('studio_bridge');
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      emitGlobalToast({ type: 'success', title: 'Copié', message: `${label} copié dans le presse-papiers.` });
    } catch {
      emitGlobalToast({ type: 'info', title: 'Copie manuelle', message: text });
    }
  }

  if (loading && !profile && !whatsadsStatus) {
    return (
      <div className="min-h-[45vh] flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
        <span className="text-xs font-medium">Chargement de l’Agent Chasseur de Clients & Pont WhatsAds...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 studio-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-400 mb-1">
            <Target className="w-3.5 h-3.5" />
            <span>Acquisition Entreprise &amp; Relais Publicitaire Natif</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Agent Chasseur de Clients & Connexion WhatsAds'
              : 'Revenue Hunter IA, Veille Concurrentielle & Bridge WhatsAds'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            Activez un agent commercial autonome qui analyse {organizationName}, détecte les clients prêts à acheter et surveille vos concurrents — puis préparez vos visuels ou vidéos pour validation et paiement natif sur WhatsAds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setAiMode('eco')}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                aiMode === 'eco'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Mode Éco ({formatCurrencyAmount(0, currency, language)})
            </button>
            <button
              type="button"
              onClick={() => setAiMode('premium')}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                aiMode === 'premium'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Mode Avancé
            </button>
          </div>
          <button
            type="button"
            onClick={() => loadState()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
        </div>
      </div>

      {/* KPI Strip (Single Row, Clean Hairline Borders) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Agent Chasseur</p>
          <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
            {profile?.activated ? profile.activeAgentName || 'Actif' : 'Non activé'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {profile?.activated ? 'Veille et prospection prêtes' : 'Activation au choix en 1 clic'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Clients &amp; Signaux détectés</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
            {leads.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {leads.filter((l) => l.sourceType === 'competitor_intercept').length} captures concurrentielles
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Demandes d’accès en attente</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
            {pendingPermissionsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {accessRequests.filter((r) => r.status === 'approved').length} canal(aux) autorisé(s)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Solde WhatsAds connecté</p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
            {whatsadsStatus?.connected
              ? formatMoneyMinor(whatsadsStatus.walletBalanceMinor, whatsadsStatus.currency)
              : 'Hors ligne'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {whatsadsStatus?.connected ? whatsadsStatus.accountLabel || 'Pont OAuth/Bridge actif' : 'Relier votre compte WhatsAds'}
          </p>
        </div>
      </div>

      {entitlement && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>Accès Agent Chasseur de Clients :</span>
              {entitlement.mode === 'standalone_addon' ? (
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Option autonome active jusqu’au{' '}
                  {entitlement.standaloneExpiresAt
                    ? new Date(entitlement.standaloneExpiresAt).toLocaleDateString('fr-FR')
                    : '—'}
                </span>
              ) : entitlement.mode === 'micro_pass' ? (
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  Débloqué via Micro-Pass 24h
                </span>
              ) : entitlement.hasAccess ? (
                <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  Inclus dans votre forfait ({entitlement.planName})
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  Activation autonome disponible
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Utilisable via votre abonnement entreprise ou activable séparément pour {entitlement.addonDurationDays} jours (Mobile Money, Carte bancaire, Virement bancaire ou Crypto).
            </p>
          </div>
          {entitlement.standaloneEnabled && (
            <button
              type="button"
              onClick={async () => {
                if (!gatewayState) {
                  try {
                    const st = await apiFetch<any>(
                      `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
                      { skipConfirm: true },
                    );
                    setGatewayState({
                      packs: st.packs,
                      feexpayInfo: st.feexpayInfo,
                      paymentReadiness: st.paymentReadiness,
                      treasury: st.treasury,
                    });
                  } catch {
                    // keep modal usable with defaults
                  }
                }
                setAddonModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-sky-700 dark:hover:bg-sky-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>
                {entitlement.standaloneActive ? 'Prolonger en option séparée' : 'Activer en option séparée'} ·{' '}
                {formatCurrencyAmount(entitlement.addonPriceEur, currency, language, entitlement.addonPriceXof)}
              </span>
            </button>
          )}
        </div>
      )}

      {errorBanner && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)} className="shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Preuve de ROI Cash Réel (De la Pub -> Prospect -> Facture encaissée) */}
      {(() => {
        const totalSpentMinor = campaigns.reduce((acc, c) => acc + Number(c.spentMinor || 0), 0);
        const totalClicks = campaigns.reduce((acc, c) => acc + Number(c.clicks || 0), 0);
        const wonLeads = leads.filter((l) => l.status === 'won');
        const totalWonMinor = wonLeads.reduce(
          (acc, l) => acc + Number(l.wonRevenueMinor ?? l.estimatedValueMinor ?? 0),
          0,
        );
        const roiMultiple = totalSpentMinor > 0 && totalWonMinor > 0 ? totalWonMinor / totalSpentMinor : null;
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Budget WhatsAds dépensé
              </div>
              <div className="mt-1 font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {formatMoneyMinor(totalSpentMinor, whatsadsStatus?.currency || currency)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Clics &amp; Prospects captés
              </div>
              <div className="mt-1 font-mono-tabular text-base font-bold text-sky-700 dark:text-sky-400">
                {totalClicks} clics · {leads.length} opportunités
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Clients gagnés &amp; Cash encaissé
              </div>
              <div className="mt-1 font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                {wonLeads.length} · {formatMoneyMinor(totalWonMinor, whatsadsStatus?.currency || currency)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Multiplicateur ROI réel
              </div>
              <div className="mt-1 font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-100">
                {roiMultiple !== null
                  ? `x${roiMultiple.toFixed(1)}`
                  : totalWonMinor > 0
                    ? '100% Organique (0 pub)'
                    : 'En attente de ventes'}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'hunter' as const, label: '1. Chasseur Clients & Veille', icon: Radar },
          {
            id: 'permissions' as const,
            label: `2. Accès Demandés (${pendingPermissionsCount})`,
            icon: ShieldCheck,
          },
          { id: 'studio_bridge' as const, label: '3. Studio Dual & Pont WhatsAds', icon: Megaphone },
          { id: 'stats' as const, label: `4. Stats & Suivi (${campaigns.length})`, icon: TrendingUp },
          { id: 'storefronts' as const, label: '5. Vitrines', icon: Store },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-sky-700 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CHASSEUR DE CLIENTS & VEILLE CONCURRENTIELLE */}
      {activeTab === 'hunter' && (
        <div className="space-y-6">
          {/* Mode Express Zero Jargon (Particuliers & Commercants) */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Mode Express « Zéro Jargon » (Particuliers, Artisans &amp; Commerçants)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Décrivez en 1 phrase simple ce que vous vendez et votre ville : l’IA prépare votre message gratuit + l’annonce WhatsAds prête à lancer, sans terme technique.
                </p>
              </div>
            </div>
            <form onSubmit={handleExpressZeroJargon} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
              <input
                type="text"
                value={expressNeedInput}
                onChange={(e) => setExpressNeedInput(e.target.value)}
                placeholder="Ex: Je fais des gâteaux d'anniversaire sur mesure / Je coiffe à domicile / Je vends des chaussures..."
                className="md:col-span-6 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={expressCityInput}
                onChange={(e) => setExpressCityInput(e.target.value)}
                placeholder="Ville / Quartier (ex: Cotonou, Abidjan...)"
                className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={busyAction !== null || !expressNeedInput.trim()}
                className="md:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold"
              >
                {busyAction === 'express-launch' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
                <span>Trouver des clients</span>
              </button>
            </form>
            {expressResult && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-slate-100">{expressResult.headline}</span>
                  <button
                    type="button"
                    onClick={() => sendBlueprintToWhatsAdsStudio(expressResult)}
                    className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Lancer sur WhatsAds</span>
                  </button>
                </div>
                <p className="text-slate-700 dark:text-slate-300">{expressResult.bodyText}</p>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 flex items-center justify-between gap-2 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-300">
                    <strong>Statut WhatsApp gratuit :</strong> {expressResult.freePitch}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(expressResult.freePitch, 'Texte gratuit')}
                    className="text-sky-700 dark:text-sky-400 font-semibold shrink-0 hover:underline"
                  >
                    Copier
                  </button>
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  <strong>Conseil terrain :</strong> {expressResult.simpleAdvice}
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Business DNA & Activation */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    ADN de l’Entreprise &amp; Veille Concurrents
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Laissez les champs vides si vous souhaitez que l’agent les déduise de la mémoire de {organizationName}.
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                    profile?.activated
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {profile?.activated ? 'Actif' : 'En veille'}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ce que vous vendez (produits / services phares)
                  </label>
                  <textarea
                    rows={2}
                    value={offerInput}
                    onChange={(e) => setOfferInput(e.target.value)}
                    placeholder="Ex: Livraison express B2B, formation certifiante, logiciels de caisse, cosmétiques bio..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client idéal recherché (ICP)
                  </label>
                  <textarea
                    rows={2}
                    value={icpInput}
                    onChange={(e) => setIcpInput(e.target.value)}
                    placeholder="Ex: Gérants de pharmacies et cliniques privées ayant besoin d'automatiser leurs commandes..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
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
                      placeholder="BJ, CI, SN, FR"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Villes prioritaires
                    </label>
                    <input
                      type="text"
                      value={citiesInput}
                      onChange={(e) => setCitiesInput(e.target.value)}
                      placeholder="Cotonou, Abidjan, Dakar"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Concurrents à surveiller (noms)
                  </label>
                  <input
                    type="text"
                    value={competitorsInput}
                    onChange={(e) => setCompetitorsInput(e.target.value)}
                    placeholder="Ex: Concurrent A, Concurrent B"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sites web des concurrents (analyse publique sécurisée)
                  </label>
                  <input
                    type="text"
                    value={competitorUrlsInput}
                    onChange={(e) => setCompetitorUrlsInput(e.target.value)}
                    placeholder="https://concurrent-exemple.com"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleActivateAndScanDna}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busyAction === 'activate' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {profile?.activated
                    ? 'Mettre à jour l’ADN & Enregistrer'
                    : 'Activer mon Agent Chasseur & Scanner l’ADN'}
                </span>
              </button>
            </div>
          </div>

          {/* Right: Scan Trigger + Live Lead Feed */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Radars d’Intention d’Achat &amp; Captation Concurrentielle
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Détecte les acheteurs prêts immédiatement et rédige l’accroche pour les convertir avant la concurrence.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleRunScan}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {busyAction === 'scan' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Radar className="w-4 h-4" />
                  )}
                  <span>Lancer un scan clients &amp; veille</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={scanTopic}
                  onChange={(e) => setScanTopic(e.target.value)}
                  placeholder="Cible du scan (optionnel) : ex. Clients mécontents, promos..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={companyDifficultiesInput}
                  onChange={(e) => setCompanyDifficultiesInput(e.target.value)}
                  placeholder="Difficultés actuelles (ex: stock dormant, baisse ventes, devis sans réponse)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              {competitorNotes && (
                <div className="rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-sky-800 dark:text-sky-300">Synthèse veille concurrentielle : </span>
                  {competitorNotes}
                </div>
              )}

              {leads.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
                  <Radar className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Aucune opportunité détectée pour l’instant
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Cliquez sur « Activer mon Agent Chasseur » puis lancez un scan pour identifier vos premiers prospects chauds et angles de capture concurrentielle.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {leads.map((lead) => (
                    <div
                      key={lead.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {lead.leadName}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-medium">
                              {lead.sourceType === 'competitor_intercept'
                                ? 'Capture Concurrent'
                                : lead.sourceType === 'social_radar'
                                  ? 'Radar Social'
                                  : 'Intention Chaude'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {lead.companyOrHandle} · {lead.channel} · {lead.city || lead.country}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="font-mono-tabular text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {lead.intentScore}% intention
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-300">{lead.needSummary}</p>

                      {lead.competitorWeakness && (
                        <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-lg px-3 py-2">
                          <span className="font-semibold">Faille concurrente détectée : </span>
                          {lead.competitorWeakness}
                        </p>
                      )}

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs text-slate-700 dark:text-slate-300">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Message d’approche recommandé
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(lead.recommendedPitch, 'Message d’approche')}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline"
                          >
                            <Copy className="w-3 h-3" /> Copier
                          </button>
                        </div>
                        <p>{lead.recommendedPitch}</p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={lead.status}
                            onChange={(e) =>
                              handleUpdateLeadStatus(lead.id, e.target.value as RevenueLeadOpportunity['status'])
                            }
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                          >
                            <option value="new">Nouveau</option>
                            <option value="contacted">Contacté</option>
                            <option value="whatsads_targeted">Ciblé WhatsAds</option>
                            <option value="won">Client gagné</option>
                            <option value="dismissed">Écarté</option>
                          </select>
                          {lead.status === 'won' && (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={
                                  wonRevenueDrafts[lead.id] ??
                                  String(lead.wonRevenueMinor ?? lead.estimatedValueMinor ?? 0)
                                }
                                onChange={(e) =>
                                  setWonRevenueDrafts((prev) => ({ ...prev, [lead.id]: e.target.value }))
                                }
                                className="w-28 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono-tabular"
                                placeholder="Cash encaissé"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateLeadStatus(
                                    lead.id,
                                    'won',
                                    Number(wonRevenueDrafts[lead.id] ?? lead.wonRevenueMinor ?? lead.estimatedValueMinor ?? 0),
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                              >
                                OK
                              </button>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSendLeadToStudio(lead)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <Megaphone className="w-3.5 h-3.5" />
                          <span>Créer Pub WhatsAds ciblée</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>

          {/* Row 2 of Tab 1: Plan B Chasseur Obstiné (0 FCFA) + Duel Concurrentiel + Stock Dormant Flash */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Plan B 0 FCFA & Memoire d'Objections */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Chasseur Obstiné · Plan B Gratuit (0 FCFA)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Même si vous refusez une pub payante, le Chasseur pivote sur des actions 100% gratuites et garde vos conditions de veille actives.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleRecordNoAdsPivot}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold shrink-0"
                >
                  {busyAction === 'pivot-no-ads' ? 'Pivot en cours...' : 'Pas de pub → Plan B 0 FCFA'}
                </button>
              </div>

              {(profile?.objections || []).length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Objections pub mémorisées &amp; conditions de relance
                  </div>
                  {(profile?.objections || []).slice(0, 3).map((obj) => (
                    <div
                      key={obj.id}
                      className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{obj.topic}</span> ·{' '}
                      <span className="text-slate-600 dark:text-slate-400">{obj.reason}</span>
                      <div className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                        Veille : {obj.relanceCondition}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(profile?.organicPlaybook || []).length === 0 ? (
                <p className="text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-4 text-center">
                  Lancez un scan ou cliquez sur « Pas de pub → Plan B 0 FCFA » pour obtenir vos scripts gratuits prêts à envoyer.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {(profile?.organicPlaybook || []).slice(0, 6).map((act) => (
                    <div
                      key={act.id}
                      className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                        act.status === 'done'
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 opacity-80'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{act.title}</span>
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                          {act.channel} · 0 FCFA
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{act.actionScript}</p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-500">{act.expectedImpact}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyText(act.actionScript, 'Script 0 FCFA')}
                            className="text-sky-700 dark:text-sky-400 font-semibold hover:underline"
                          >
                            Copier
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleOrganicAction(act)}
                            className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
                          >
                            {act.status === 'done' ? 'Fait ✓' : 'Marquer fait'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Duel Concurrentiel 1-Lien + Stock Dormant Flash */}
            <div className="lg:col-span-6 space-y-6">
              {/* Duel Concurrentiel 1-Lien */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Swords className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Mode Duel Concurrentiel (Contre-Attaque 1-Lien)
                  </h3>
                </div>
                <form onSubmit={handleRunCompetitorDuel} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                  <input
                    type="text"
                    value={duelCompName}
                    onChange={(e) => setDuelCompName(e.target.value)}
                    placeholder="Nom du concurrent"
                    className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="url"
                    value={duelCompUrl}
                    onChange={(e) => setDuelCompUrl(e.target.value)}
                    placeholder="https://concurrent.com (optionnel)"
                    className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || (!duelCompName.trim() && !duelCompUrl.trim())}
                    className="sm:col-span-3 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1"
                  >
                    {busyAction === 'comp-duel' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Swords className="w-3.5 h-3.5" />}
                    <span>Contre-attaquer</span>
                  </button>
                </form>
                {(profile?.competitorDuels || []).slice(0, 2).map((duel) => (
                  <div
                    key={duel.id}
                    className="rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">vs {duel.competitorName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          sendBlueprintToWhatsAdsStudio({
                            title: `Duel vs ${duel.competitorName}`,
                            headline: duel.adHeadline,
                            bodyText: duel.adBody,
                            channelType: duel.recommendedChannel,
                          })
                        }
                        className="px-2.5 py-1 rounded bg-sky-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Megaphone className="w-3 h-3" /> Publier sur WhatsAds
                      </button>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">
                      <strong>Failles :</strong> {duel.detectedWeaknesses}
                    </p>
                    <p className="text-emerald-800 dark:text-emerald-300">
                      <strong>Contre-offre :</strong> {duel.counterOffer}
                    </p>
                  </div>
                ))}
              </div>

              {/* Stock Dormant -> Cash Flash 48h */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Stock Dormant → Offre Flash 48h (Cash Immédiat)
                  </h3>
                </div>
                <form onSubmit={handleGenerateDormantFlash} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                  <input
                    type="text"
                    value={flashStockInput}
                    onChange={(e) => setFlashStockInput(e.target.value)}
                    placeholder="Produit / stock lent ou créneau vide à vendre vite"
                    className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={flashDiscountInput}
                    onChange={(e) => setFlashDiscountInput(e.target.value)}
                    placeholder="Bonus / Remise"
                    className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || !flashStockInput.trim()}
                    className="sm:col-span-3 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1"
                  >
                    {busyAction === 'stock-flash' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flame className="w-3.5 h-3.5" />}
                    <span>Flash 48h</span>
                  </button>
                </form>
                {flashResult && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{flashResult.headline}</span>
                      <button
                        type="button"
                        onClick={() => sendBlueprintToWhatsAdsStudio(flashResult)}
                        className="px-2.5 py-1 rounded bg-sky-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Megaphone className="w-3 h-3" /> Booster sur WhatsAds
                      </button>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{flashResult.bodyText}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PERMISSION-BY-DEMAND GOVERNANCE */}
      {activeTab === 'permissions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Demandes d’accès formulées par votre Agent
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  L’agent demande explicitement l’accès aux outils ou réseaux nécessaires pour trouver des clients. Rien n’est activé sans votre accord en 1 clic.
                </p>
              </div>

              {accessRequests.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                  Activez d’abord l’Agent Chasseur ou ajoutez un canal à autoriser ci-contre.
                </div>
              ) : (
                <div className="space-y-3">
                  {accessRequests.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {reqItem.requestedTool}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              reqItem.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : reqItem.status === 'revoked'
                                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {reqItem.status === 'approved'
                              ? 'Accès accordé'
                              : reqItem.status === 'revoked'
                                ? 'Révoqué'
                                : 'En attente de votre accord'}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Périmètre : {reqItem.scopeDescription}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{reqItem.reason}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {reqItem.status !== 'approved' ? (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleResolvePermission(reqItem.id, 'approved')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Accorder l’accès</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleResolvePermission(reqItem.id, 'revoked')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Révoquer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <form
              onSubmit={handleCreateAccessRequest}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Nouvelle permission canal ou outil à soumettre
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Déclarez tout outil supplémentaire auquel vous souhaitez ouvrir un droit d’accès supervisé pour votre agent (CRM, LinkedIn, Meta, Shopify, Google Business...).
              </p>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Outil ou réseau concerné
                  </label>
                  <input
                    type="text"
                    value={newReqTool}
                    onChange={(e) => setNewReqTool(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Périmètre autorisé
                  </label>
                  <input
                    type="text"
                    value={newReqScope}
                    onChange={(e) => setNewReqScope(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Justification métier
                  </label>
                  <textarea
                    rows={2}
                    value={newReqReason}
                    onChange={(e) => setNewReqReason(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Ajouter à la file de permissions</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: DUAL STUDIO & NATIVE WHATSADS BRIDGE */}
      {activeTab === 'studio_bridge' && (
        <div className="space-y-6">
          {/* Connection Strip */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Connexion Native WhatsAds (OAuth 2.0 + Coffre Chiffré)
                  </h2>
                  {whatsadsStatus?.connected && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> Connecté
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Reliez votre compte annonceur WhatsAds pour utiliser son Studio IA natif, importer votre solde et valider vos paiements d’annonces avec les données WhatsAds.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {whatsadsStatus?.oauthConfiguredOnServer && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleStartOAuthConnect}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    {busyAction === 'oauth' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Link2 className="w-4 h-4" />
                    )}
                    <span>Connecter WhatsAds (OAuth 1 clic)</span>
                  </button>
                )}
                {whatsadsStatus?.connected && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleDisconnectWhatsAds}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Déconnecter
                  </button>
                )}
              </div>
            </div>

            {oauthFallbackUrl && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <span>Fenêtre bloquée par le navigateur. Ouvrez le lien direct d’autorisation WhatsAds :</span>
                <a
                  href={oauthFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  Autoriser sur WhatsAds <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            <form onSubmit={handleConnectBridgeToken} className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
              <div className="md:col-span-4">
                <input
                  type="url"
                  value={whatsadsBaseUrlInput}
                  onChange={(e) => setWhatsadsBaseUrlInput(e.target.value)}
                  placeholder="https://whatsads.onrender.com"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="md:col-span-5">
                <input
                  type="password"
                  value={bridgeTokenInput}
                  onChange={(e) => setBridgeTokenInput(e.target.value)}
                  placeholder="Jeton Bridge / Bearer JWT WhatsAds (chiffré AES-256-GCM)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={busyAction !== null || !bridgeTokenInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 text-xs font-semibold"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Lier via Jeton</span>
                </button>
              </div>
            </form>

            {whatsadsStatus && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
                  <span className="truncate">Callback OAuth2 : {whatsadsStatus.callbackUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyText(whatsadsStatus.callbackUrl, 'URL Callback OAuth2')}
                    className="text-sky-700 dark:text-sky-400 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
                  <span className="truncate">Webhook HMAC Temps Réel : {whatsadsStatus.webhookUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyText(whatsadsStatus.webhookUrl, 'URL Webhook HMAC')}
                    className="text-sky-700 dark:text-sky-400 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Dual-Studio Creative Builder + Pre-filled Checkout Bridge */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Studio Créatif Dual (WhatsAds AI Studio &amp; Agents Geniis)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choisissez le réseau cible : les dimensions, décors produit et formats s’adaptent automatiquement au canal sélectionné.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setStudioSource('whatsads_ai_studio')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    studioSource === 'whatsads_ai_studio'
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <p className="font-semibold">Studio IA WhatsAds</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Vidéo, décors produit &amp; détourage natifs WhatsAds</p>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioSource('geniis_agent_creative')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    studioSource === 'geniis_agent_creative'
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <p className="font-semibold">Création Agent Geniis</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Affiche / script conçu par votre agent et transmis</p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Réseau / Canal WhatsAds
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
                  <p className="text-[11px] text-slate-500 mt-1">{selectedChannelInfo.formatNote}</p>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Format du média
                  </label>
                  <select
                    value={creativeFormat}
                    onChange={(e) => setCreativeFormat(e.target.value as any)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="image_poster">Affiche / Visuel produit</option>
                    <option value="product_animation">Animation produit IA</option>
                    <option value="video_ad">Publicité Vidéo + Voix</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Produit / Offre à promouvoir
                  </label>
                  <input
                    type="text"
                    value={productOrOffer}
                    onChange={(e) => setProductOrOffer(e.target.value)}
                    placeholder={offerInput || `Offre phare de ${organizationName}`}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Audience visée (optionnel)
                  </label>
                  <input
                    type="text"
                    value={targetAudienceText}
                    onChange={(e) => setTargetAudienceText(e.target.value)}
                    placeholder={icpInput || 'Commerçants, PME et acheteurs actifs en Afrique francophone / Europe'}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateCreative}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
              >
                {busyAction === 'studio' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Générer la créa adaptée au format {selectedChannelInfo.ratio}</span>
              </button>

              {creativePreview && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Aperçu adapté · {creativePreview.adaptedAspectRatio}
                    </span>
                    <span className="text-[11px] text-sky-700 dark:text-sky-400 font-medium">
                      {creativePreview.source === 'whatsads_ai_studio' ? 'WhatsAds AI Studio' : 'Geniis Studio'}
                    </span>
                  </div>
                  {(creativePreview.mediaUrl || creativePreview.previewSvgDataUrl) && (
                    <img
                      src={creativePreview.mediaUrl || creativePreview.previewSvgDataUrl || ''}
                      alt={creativePreview.headline}
                      className="w-full max-h-64 object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950"
                    />
                  )}
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">{creativePreview.message}</p>
                </div>
              )}
            </div>

            {/* Right: Native Campaign Pre-fill & Wallet Checkout */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Formulaire Natif d’Annonce &amp; Validation WhatsAds
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Les champs ci-dessous pré-remplissent directement WhatsAds. Le paiement utilise exclusivement votre portefeuille WhatsAds (PIN / OTP / Passkey).
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Titre de campagne
                    </label>
                    <input
                      type="text"
                      value={campaignTitle}
                      onChange={(e) => setCampaignTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Modèle de facturation WhatsAds
                    </label>
                    <select
                      value={billingModel}
                      onChange={(e) => setBillingModel(e.target.value as 'CPV' | 'CPC' | 'CPA')}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                    >
                      <option value="CPV">CPV · Coût par Vue Worth vérifiée</option>
                      <option value="CPC">CPC · Coût par Clic vérifié</option>
                      <option value="CPA">CPA · Coût par Lead / Action</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ville ciblée (optionnel)
                  </label>
                  <input
                    type="text"
                    value={targetCity}
                    onChange={(e) => setTargetCity(e.target.value)}
                    placeholder="Ex: Cotonou, Abidjan, Dakar, Paris"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Titre d’accroche publicitaire (Headline)
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={`Ex: ${organizationName} — Réponse & livraison en 24h`}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Texte de l’annonce
                  </label>
                  <textarea
                    rows={4}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    placeholder="Texte persuasif adapté aux relais créateurs WhatsAds et appel à l'action WhatsApp..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handlePrepareCheckoutBridge}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busyAction === 'prepare' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wallet className="w-4 h-4" />
                )}
                <span>Préparer l’annonce &amp; Ouvrir le Paiement WhatsAds</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LIVE STATS, AUTOPILOT & SEO RETARGETING */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          {/* Autopilot 1-Click & SEO Hot-Buyer Retargeting */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Autopilot Campagne WhatsAds (Validation Humaine en 1 clic)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Propositions détectées en temps réel par WhatsAds (CTR faible, budget sous-utilisé, fatigue créative).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleRefreshAutopilotProposals}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {busyAction === 'autopilot-refresh' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Synchroniser Autopilot</span>
                </button>
              </div>

              {autopilotProposals.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucune proposition Autopilot en attente. Les alertes reçues via webhook HMAC apparaîtront ici automatiquement.
                </div>
              ) : (
                <div className="space-y-3">
                  {autopilotProposals.map((prop) => (
                    <div
                      key={prop.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {prop.summary}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-medium">
                              {prop.proposalType}
                            </span>
                          </div>
                          {prop.campaignTitle && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Campagne : {prop.campaignTitle}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            prop.status === 'approved' || prop.status === 'applied'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : prop.status === 'rejected'
                                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {prop.status === 'pending_approval'
                            ? 'En attente'
                            : prop.status === 'applied'
                              ? 'Appliquée'
                              : prop.status === 'approved'
                                ? 'Approuvée'
                                : 'Rejetée'}
                        </span>
                      </div>

                      {prop.reason && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{prop.reason}</p>
                      )}
                      {prop.estimatedImpact && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          Impact estimé : {prop.estimatedImpact}
                        </p>
                      )}

                      {prop.status === 'pending_approval' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleDecideAutopilotProposal(prop.id, 'approved')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approuver (1 clic)</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleDecideAutopilotProposal(prop.id, 'rejected')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Rejeter</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Reciblage Automatique SEO (Visiteurs Chauds)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Relancez automatiquement sur WhatsAds les visiteurs à fort score d’intention (0–100) captés via vos liens Geniis balisés UTM.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Segment d’intention SEO
                  </label>
                  <select
                    value={retargetSegment}
                    onChange={(e) => setRetargetSegment(e.target.value as 'hot_buyers' | 'returning_visitors')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="hot_buyers">Acheteurs chauds (hot_buyers · score élevé)</option>
                    <option value="returning_visitors">Visiteurs récurrents à relancer</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Canal WhatsAds de reciblage
                  </label>
                  <select
                    value={retargetChannel}
                    onChange={(e) => setRetargetChannel(e.target.value as WhatsAdsChannelType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    {CHANNEL_OPTIONS.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.label} ({ch.ratio})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleRetargetFromSeo}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busyAction === 'retarget-seo' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Target className="w-4 h-4" />
                )}
                <span>Lancer le reciblage visiteurs chauds</span>
              </button>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Lien traqué UTM prêt à partager par vos agents :
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono">
                    {buildWhatsAdsUtmUrl({
                      baseUrl: whatsadsStatus?.baseUrl || whatsadsBaseUrlInput,
                      path: '/',
                      organizationId,
                      agentRole: profile?.activeAgentId ? 'revenue_hunter' : 'bridge_agent',
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        buildWhatsAdsUtmUrl({
                          baseUrl: whatsadsStatus?.baseUrl || whatsadsBaseUrlInput,
                          path: '/',
                          organizationId,
                          agentRole: profile?.activeAgentId ? 'revenue_hunter' : 'bridge_agent',
                        }),
                        'Lien UTM WhatsAds',
                      )
                    }
                    className="text-sky-700 dark:text-sky-400 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Live Campaigns Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Suivi Temps Réel des Campagnes WhatsAds (Vues Worth, Clics &amp; Leads)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Les métriques sont mises à jour automatiquement via webhooks HMAC-SHA256 ou actualisation manuelle, avec redirection directe vers WhatsAds.
                </p>
              </div>
              <a
                href={buildWhatsAdsUtmUrl({
                  baseUrl: whatsadsStatus?.baseUrl || whatsadsBaseUrlInput,
                  path: '/advertiser/campaigns',
                  organizationId,
                  agentRole: 'revenue_hunter',
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <TrendingUp className="w-4 h-4" />
                <span>Voir statistiques complètes sur WhatsAds</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>

            {campaigns.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                <Activity className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Aucune campagne relayée depuis Geniis pour l’instant
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Préparez votre première création dans l’onglet « Studio Dual &amp; Pont WhatsAds », ou consultez directement vos campagnes existantes sur WhatsAds.
                </p>
                <div>
                  <a
                    href={buildWhatsAdsUtmUrl({
                      baseUrl: whatsadsStatus?.baseUrl || whatsadsBaseUrlInput,
                      path: '/advertiser/campaigns',
                      organizationId,
                      agentRole: 'revenue_hunter',
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-xs font-semibold hover:bg-sky-100/70"
                  >
                    <span>Ouvrir la page Statistiques sur WhatsAds</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {campaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {camp.title}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-medium">
                            {camp.channelType} · {camp.billingModel}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-[11px] font-medium">
                            {camp.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {camp.headline || camp.bodyText.slice(0, 90)}
                        </p>
                        {camp.worthPrediction && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                            Prédiction Worth : ~{camp.worthPrediction.estimatedViews.toLocaleString('fr-FR')} vues ·{' '}
                            ~{camp.worthPrediction.estimatedClicks.toLocaleString('fr-FR')} clics (confiance{' '}
                            {camp.worthPrediction.confidenceScore}%)
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleSyncCampaignStats(camp.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {busyAction === `sync-${camp.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>Actualiser Stats</span>
                        </button>
                        {camp.whatsadsStatsUrl && (
                          <a
                            href={camp.whatsadsStatsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Voir Audit Worth sur WhatsAds</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Impressions</span>
                        <p className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                          {camp.impressions.toLocaleString('fr-FR')}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Vues Worth vérifiées</span>
                        <p className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                          {camp.worthVerifiedViews.toLocaleString('fr-FR')}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Clics</span>
                        <p className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                          {camp.clicks.toLocaleString('fr-FR')}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Leads captés</span>
                        <p className="font-mono-tabular font-bold text-sky-700 dark:text-sky-400">
                          {camp.leadsCaptured.toLocaleString('fr-FR')}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Dépense / Budget</span>
                        <p className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                          {formatMoneyMinor(camp.spentMinor || camp.estimatedCostMinor, camp.currency)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: VITRINES LOCALES WHATSADS */}
      {activeTab === 'storefronts' && (
        <WhatsAdsStorefrontsTab
          organizationId={organizationId}
          organizationName={organizationName}
          organizationCountry={organizationCountry}
          currency={whatsadsStatus?.currency || currency}
          onRequestOAuthConnect={() => void handleStartOAuthConnect()}
          onBoostReady={(payload) => {
            setCheckoutCampaign(payload);
            setManualWaCampaignId(payload.campaign.whatsadsCampaignId || '');
            void loadState();
          }}
          onOpenPopupUrl={(url) => handleOpenCheckoutPopup(url)}
        />
      )}

      {/* NATIVE WHATSADS CHECKOUT BRIDGE MODAL */}
      {checkoutCampaign && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Validation &amp; Paiement Natif sur WhatsAds
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Votre annonce « {checkoutCampaign.campaign.title} » est prête. Finalisez le paiement avec votre solde WhatsAds et soumettez-la à la modération.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutCampaign(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {checkoutCampaign.warning && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                {checkoutCampaign.warning}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Canal &amp; Modèle</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {checkoutCampaign.campaign.channelType} · {checkoutCampaign.campaign.billingModel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Estimation tarifaire WhatsAds</span>
                <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                  {checkoutCampaign.campaign.estimatedCostMinor > 0
                    ? formatMoneyMinor(
                        checkoutCampaign.campaign.estimatedCostMinor,
                        checkoutCampaign.campaign.currency,
                      )
                    : 'Calculé au checkout WhatsAds'}
                </span>
              </div>
              {checkoutCampaign.campaign.worthPrediction && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Prédiction d’impact Worth</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ~{checkoutCampaign.campaign.worthPrediction.estimatedViews.toLocaleString('fr-FR')} vues ·{' '}
                    ~{checkoutCampaign.campaign.worthPrediction.estimatedClicks.toLocaleString('fr-FR')} clics (
                    {checkoutCampaign.campaign.worthPrediction.confidenceScore}% conf.)
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Accroche</span>
                <span className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                  {checkoutCampaign.campaign.headline}
                </span>
              </div>
            </div>

            {checkoutCampaign.campaign.checkoutUrl && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleOpenCheckoutPopup(checkoutCampaign.campaign.checkoutUrl!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Ouvrir le Formulaire de Paiement WhatsAds</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                {checkoutFallbackUrl && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                    <span>Fenêtre bloquée par le navigateur :</span>
                    <a
                      href={checkoutFallbackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline inline-flex items-center gap-1"
                    >
                      Ouvrir le paiement <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2 text-xs">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                ID de campagne retourné par WhatsAds (optionnel — rempli automatiquement si Webhook actif)
              </label>
              <input
                type="text"
                value={manualWaCampaignId}
                onChange={(e) => setManualWaCampaignId(e.target.value)}
                placeholder="Ex: cmp_01J..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleConfirmSubmittedOnWhatsAds}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Check className="w-4 h-4" />
                <span>Confirmer : Annonce payée et envoyée sur WhatsAds</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <GeneralPaymentModal
        isOpen={addonModalOpen}
        onClose={() => setAddonModalOpen(false)}
        organizationId={organizationId}
        defaultCurrency={currency === 'XOF' ? 'XOF' : currency === 'USD' ? 'USD' : 'EUR'}
        itemType="revenue_hunter_addon"
        customAmount={
          currency === 'XOF'
            ? entitlement?.addonPriceXof ?? 9500
            : currency === 'USD'
              ? Math.round((entitlement?.addonPriceEur ?? 15) * 1.09)
              : entitlement?.addonPriceEur ?? 15
        }
        customLabel={entitlement?.addonLabel || 'Agent Chasseur Clients & Veille (Option autonome 30j)'}
        customDescription={`Activation ou prolongation autonome de ${entitlement?.addonDurationDays ?? 30} jours — Mobile Money, Carte bancaire, Virement bancaire ou Crypto.`}
        packs={gatewayState?.packs}
        feexpayInfo={gatewayState?.feexpayInfo}
        paymentReadiness={gatewayState?.paymentReadiness}
        treasury={gatewayState?.treasury}
        onSuccess={async () => {
          emitGlobalToast({
            type: 'success',
            title: 'Agent Chasseur activé',
            message: 'Votre option autonome Agent Chasseur de Clients est désormais active.',
          });
          await loadState();
          onRefreshWorkspace?.();
        }}
      />
    </div>
  );
};
