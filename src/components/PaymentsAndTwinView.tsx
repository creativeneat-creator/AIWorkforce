import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Cpu,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Gift,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Phone,
  Rocket,
  Server,
  ShieldAlert,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  CreditPackSpec,
  CreditWallet,
  DigitalTwinScenario,
  FreeTierEconomyConfig,
  InvoiceRecord,
  OrganizationPlanRuntime,
  PaymentGatewayReadiness,
  PaymentOrder,
  PaymentRail,
  PlanTier,
  PlanTierSpec,
  SupportedLanguage,
  UiMode,
  UserFreeAvailabilityStatus,
} from '../shared/types';
import type { TargetedModelCreditPackOption } from '../shared/freeAiPoolCatalog';
import {
  formatStorageQuotaLabel,
  getDisplayOptionsForPlan,
  resolvePlanEntitlements,
  resolveSponsorCardText,
} from '../shared/planCapabilities';
import {
  apiFetch,
  downloadAuthenticatedBinary,
  isActionCancelled,
} from '../lib/supabaseClient';
import {
  formatCurrencyAmount,
  formatMicroCurrencyAmount,
  type SupportedCurrency,
} from '../lib/localeCurrency';
import { GeneralPaymentForm, type PaymentItemType } from './GeneralPaymentForm';
import { GeneralPaymentModal } from './GeneralPaymentModal';
import { PhoneStepUpModal } from './PhoneStepUpModal';
import type { FeexPayGatewayInfo } from '../shared/types';
import { trackSiteAction } from '../lib/siteTracker';

interface PaymentsAndTwinProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  organizationId: string;
  currentPlanTier?: string;
  planRuntime?: OrganizationPlanRuntime | null;
  wallet: CreditWallet;
  isPlatformAdmin?: boolean;
  preselectedPlanId?: string | null;
  onClearPreselectedPlan?: () => void;
  onRefreshWorkspace: () => Promise<void>;
}

interface EligibleTargetedModel {
  id: string;
  modelId: string;
  displayName: string;
  provider: string;
  providerLabel: string;
  priorityTier: string;
  strengthsSummary: string;
  eurPerCredit: number;
  creditsPerMission: number;
  clientPricePerMissionEur: number;
}

interface Phase711PayTwinPayload {
  paymentOrders: PaymentOrder[];
  paymentReadiness: PaymentGatewayReadiness;
  feexpayInfo?: FeexPayGatewayInfo | null;
  treasury: {
    bankAccountHolder: string | null;
    bankName?: string | null;
    bankIbanMasked: string | null;
    bankBic: string | null;
    cryptoNetwork: string;
    cryptoAddress: string | null;
  };
  packs: CreditPackSpec[];
  twinScenarios: DigitalTwinScenario[];
}

export const PaymentsAndTwinView: React.FC<PaymentsAndTwinProps> = ({
  uiMode,
  language,
  currency: globalCurrency = 'EUR',
  organizationId,
  currentPlanTier,
  planRuntime = null,
  wallet,
  isPlatformAdmin = false,
  preselectedPlanId = null,
  onClearPreselectedPlan,
  onRefreshWorkspace,
}) => {
  const [tab, setTab] = useState<'plans' | 'payments' | 'twin'>('plans');
  const [highlightedPlanId, setHighlightedPlanId] = useState<string | null>(preselectedPlanId || null);
  const [plans, setPlans] = useState<PlanTierSpec[]>([]);
  const [fetchedEconomyConfig, setFetchedEconomyConfig] = useState<FreeTierEconomyConfig | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [data, setData] = useState<Phase711PayTwinPayload>({
    paymentOrders: [],
    paymentReadiness: {
      feexpayConfigured: false,
      bankTransferConfigured: false,
      cryptoTreasuryConfigured: false,
      missingSecrets: [],
    },
    treasury: {
      bankAccountHolder: null,
      bankIbanMasked: null,
      bankBic: null,
      cryptoNetwork: 'Polygon / Base USDC',
      cryptoAddress: null,
    },
    packs: [],
    twinScenarios: [],
  });

  // Payment creation
  const [packId, setPackId] = useState('pack_250');
  const [rail, setRail] = useState<PaymentRail>('feexpay');
  const [currency, setCurrency] = useState<'XOF' | 'EUR'>('XOF');
  const [cryptoNetwork, setCryptoNetwork] = useState('Polygon USDC');
  const [cryptoTxHash, setCryptoTxHash] = useState('');

  // Digital twin simulation
  const [scenarioName, setScenarioName] = useState('Croissance T2');
  const [targetMissions, setTargetMissions] = useState(40);
  const [headcountDelta, setHeadcountDelta] = useState(2);

  // Modal checkout state
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutTarget, setCheckoutTarget] = useState<{
    itemType: PaymentItemType;
    packId?: string;
    planId?: string;
    invoice?: InvoiceRecord;
    selectedModelCatalogId?: string;
    selectedModelName?: string;
    targetedCredits?: number;
    customAmount?: number;
    customLabel?: string;
    customCredits?: number;
    customDescription?: string;
  }>({ itemType: 'plan' });

  // Free availability & targeted model credits state
  const [freeAvailability, setFreeAvailability] = useState<UserFreeAvailabilityStatus | null>(null);
  const [targetedPacks, setTargetedPacks] = useState<TargetedModelCreditPackOption[]>([]);
  const [eligibleModels, setEligibleModels] = useState<EligibleTargetedModel[]>([]);
  const [selectedTargetedModelId, setSelectedTargetedModelId] = useState<string>('');
  const [selectedTargetedCredits, setSelectedTargetedCredits] = useState<number>(40);
  const [phoneStepUpOpen, setPhoneStepUpOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paymentFormRef = useRef<HTMLDivElement | null>(null);
  const targetedSectionRef = useRef<HTMLDivElement | null>(null);
  const plansRailRef = useRef<HTMLDivElement | null>(null);
  const [plansRailPaused, setPlansRailPaused] = useState(false);
  const [activePlanSlide, setActivePlanSlide] = useState(0);

  // Gentle auto-scroll on mobile/tablet horizontal pricing rail (pauses on touch/hover)
  useEffect(() => {
    if (tab !== 'plans' || plans.length < 2 || plansRailPaused) return;
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    const el = plansRailRef.current;
    if (!el) return;

    const timer = window.setInterval(() => {
      const card = el.querySelector<HTMLElement>('[data-plan-slide]');
      if (!card) return;
      const step = card.offsetWidth + 12;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 10) return;
      if (el.scrollLeft + step >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: step, behavior: 'smooth' });
      }
    }, 4500);

    return () => window.clearInterval(timer);
  }, [tab, plans.length, plansRailPaused]);

  const scrollPlansRail = (dir: -1 | 1) => {
    const el = plansRailRef.current;
    if (!el) return;
    setPlansRailPaused(true);
    const card = el.querySelector<HTMLElement>('[data-plan-slide]');
    const step = (card?.offsetWidth || 280) + 12;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const economyConfig = planRuntime?.economyConfig || fetchedEconomyConfig;

  async function loadData() {
    try {
      const [res, planRes, invRes, availRes] = await Promise.all([
        apiFetch<Phase711PayTwinPayload>(
          `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ plans: PlanTierSpec[]; economyConfig?: FreeTierEconomyConfig }>('/api/phase711/plans'),
        apiFetch<{ invoices: InvoiceRecord[] }>(
          `/api/phase711/invoices?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{
          status: UserFreeAvailabilityStatus;
          targetedPacks: TargetedModelCreditPackOption[];
          eligibleModels: EligibleTargetedModel[];
        }>(`/api/phase711/free-availability?organizationId=${encodeURIComponent(organizationId)}`, {
          skipConfirm: true,
        }).catch(() => null),
      ]);
      setData(res);
      setPlans(planRes.plans || []);
      if (planRes.economyConfig) setFetchedEconomyConfig(planRes.economyConfig);
      setInvoices(invRes.invoices || []);
      if (res.packs?.length > 0 && !res.packs.some((p) => p.id === packId)) {
        setPackId(res.packs[0].id);
      }
      if (availRes) {
        setFreeAvailability(availRes.status || null);
        setTargetedPacks(availRes.targetedPacks || []);
        const modelsList = availRes.eligibleModels || [];
        setEligibleModels(modelsList);
        if (modelsList.length > 0 && !modelsList.some((m) => m.id === selectedTargetedModelId)) {
          setSelectedTargetedModelId(modelsList[0].id);
        }
      }
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadData();
  }, [organizationId]);

  useEffect(() => {
    if (!preselectedPlanId) return;
    setTab('plans');
    setHighlightedPlanId(preselectedPlanId);
    if (plans.length === 0) return;

    const matched = plans.find((p) => p.id === preselectedPlanId);
    if (matched) {
      if (Number(matched.monthlyPriceEur) === 0) {
        setNotice(
          currentPlanTier === matched.id
            ? `Votre forfait gratuit « ${matched.name} » est déjà actif.`
            : `Forfait « ${matched.name} » présélectionné — activez-le gratuitement en 1 clic ci-dessous.`,
        );
      } else {
        setCheckoutTarget({ itemType: 'plan', planId: matched.id });
        setCheckoutModalOpen(true);
        trackSiteAction({
          eventType: 'payment_modal_opened',
          actionLabel: `Ouverture paiement forfait ${matched.name}`,
          goalName: 'checkout_started',
          serviceName: 'payments',
        });
        setNotice(`Forfait « ${matched.name} » présélectionné depuis votre choix.`);
      }
      onClearPreselectedPlan?.();
    }
  }, [preselectedPlanId, plans, currentPlanTier, onClearPreselectedPlan]);

  async function handleSelectFreePlan(plan: PlanTierSpec) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase711/plans/upgrade', {
        method: 'POST',
        body: JSON.stringify({ organizationId, planTier: plan.id }),
        confirmTitle: `Activer le forfait ${plan.name}`,
        confirmDescription: `Confirmez le passage sur le forfait gratuit ${plan.name} (${plan.maxAgents} agents, accès selon capacité serveur partagée).`,
        successMessage: `Forfait ${plan.name} activé.`,
      });
      await Promise.all([loadData(), onRefreshWorkspace()]);
      trackSiteAction({
        eventType: 'plan_activated',
        actionLabel: `Activation forfait ${plan.name}`,
        goalName: 'payment_confirmed',
        serviceName: 'payments',
      });
      setNotice(`Forfait « ${plan.name} » activé avec succès.`);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de changer de forfait.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimEarnedBonus(bonusType: 'email_verified' | 'app_install' | 'referral') {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ granted: number; bonusType: string }>(
        '/api/phase711/earned-credits/claim',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, bonusType }),
          skipConfirm: true,
        },
      );
      setNotice(`+${res.granted} crédits au mérite ajoutés immédiatement à votre portefeuille.`);
      await Promise.all([loadData(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Bonus non disponible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateMicroPass() {
    if (!economyConfig || !economyConfig.microPassEnabled) return;
    setError(null);
    setNotice(null);

    if (Number(economyConfig.microPassPriceEur || 0) === 0 && Number(economyConfig.microPassPriceXof || 0) === 0) {
      setBusy(true);
      try {
        await apiFetch('/api/phase711/micro-pass/activate-free', {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
          confirmTitle: `Activer ${economyConfig.microPassLabel}`,
          confirmDescription: `Débloquez tous les modules pendant ${economyConfig.microPassDurationHours}h (+${economyConfig.microPassCreditsGranted} crédits).`,
          successMessage: `${economyConfig.microPassLabel} activé !`,
        });
        await Promise.all([loadData(), onRefreshWorkspace()]);
        setNotice(`${economyConfig.microPassLabel} activé pour ${economyConfig.microPassDurationHours}h.`);
      } catch (err: any) {
        if (!isActionCancelled(err)) {
          setError(err?.message || 'Impossible d’activer le Micro-Pass.');
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    const amount =
      globalCurrency === 'XOF'
        ? Number(economyConfig.microPassPriceXof || 950)
        : globalCurrency === 'USD'
          ? Number(((economyConfig.microPassPriceEur || 1.5) * 1.1).toFixed(2))
          : Number(economyConfig.microPassPriceEur || 1.5);

    setCheckoutTarget({
      itemType: 'micro_pass',
      customAmount: amount,
      customLabel: economyConfig.microPassLabel,
      customCredits: Number(economyConfig.microPassCreditsGranted || 0),
      customDescription: `Déblocage complet des modules pendant ${economyConfig.microPassDurationHours}h + ${economyConfig.microPassCreditsGranted} crédits`,
    });
    setCheckoutModalOpen(true);
  }

  async function handleUploadProof(orderId: string, file: File) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('organizationId', organizationId);
      fd.append('file', file);
      await apiFetch(`/api/phase711/payments/${encodeURIComponent(orderId)}/upload-proof`, {
        method: 'POST',
        body: fd,
        confirmTitle: 'Déposer le justificatif bancaire',
        confirmDescription: `Confirmez l’envoi chiffré du fichier « ${file.name} » pour vérification.`,
        successMessage: 'Justificatif bancaire déposé dans votre coffre chiffré et transmis pour vérification.',
      });
      setNotice('Justificatif bancaire déposé dans votre coffre chiffré et transmis pour vérification.');
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de déposer la preuve de virement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpgradePlan(planTier: PlanTier) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ plan: PlanTierSpec }>('/api/phase711/plans/upgrade', {
        method: 'POST',
        body: JSON.stringify({ organizationId, planTier }),
      });
      setNotice(`Forfait mis à jour vers ${res.plan.name}.`);
      await Promise.all([loadData(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur changement de forfait.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ order: PaymentOrder; paymentUrl?: string }>(
        '/api/phase711/payments/create',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            rail,
            packId,
            currency,
            cryptoNetwork,
            cryptoTxHash: rail === 'crypto' ? cryptoTxHash.trim() : undefined,
          }),
        },
      );
      setCryptoTxHash('');
      trackSiteAction({
        eventType: 'checkout_initiated',
        actionLabel: `Ordre paiement ${res.order.referenceCode} (${rail})`,
        goalName: 'checkout_started',
        serviceName: 'payments',
      });
      setNotice(
        res.paymentUrl
          ? `Paiement initialisé (${res.order.referenceCode}). Lien FeexPay : ${res.paymentUrl}`
          : `Ordre ${res.order.referenceCode} créé (${res.order.status}). ${res.order.statusNotes || ''}`,
      );
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur création ordre de paiement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmOrderAdmin(orderId: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase711/payments/${orderId}/confirm-admin`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      trackSiteAction({
        eventType: 'payment_confirmed',
        actionLabel: `Paiement confirmé ${orderId}`,
        goalName: 'payment_confirmed',
        serviceName: 'payments',
      });
      setNotice('Paiement confirmé de manière idempotente : crédits permanents ajoutés au portefeuille.');
      await Promise.all([loadData(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de confirmer le paiement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadInvoicePdf(inv: InvoiceRecord) {
    setError(null);
    try {
      const url = `/api/phase711/invoices/${encodeURIComponent(
        inv.id,
      )}/pdf?organizationId=${encodeURIComponent(organizationId)}`;
      await downloadAuthenticatedBinary(url, `facture-${inv.invoiceNumber || inv.id}.pdf`);
      trackSiteAction({
        eventType: 'document_download',
        actionLabel: `Téléchargement facture ${inv.invoiceNumber || inv.id}`,
        serviceName: 'payments',
      });
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de télécharger le PDF scellé de la facture.');
    }
  }

  async function handleSimulateTwin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/phase711/twin/simulate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          name: scenarioName.trim() || 'Simulation',
          targetMissionVolume: targetMissions,
          simulatedHeadcountDelta: headcountDelta,
          language,
        }),
      });
      await loadData();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur simulation Jumeau Numérique.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 sm:space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 sm:pb-5">
        <div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
            {uiMode === 'simple'
              ? 'Recharger vos crédits et simuler votre organisation'
              : 'Paiements Multi-Rails (FeexPay / Crypto / Virement) & Jumeau Numérique'}
          </h1>
          <p className="mt-1 text-[11.5px] sm:text-sm text-slate-600 dark:text-slate-400 leading-snug">
            <span className="sm:hidden">Paiements vérifiés : FeexPay, virement ou crypto.</span>
            <span className="hidden sm:inline">
              Aucun crédit n’est jamais accordé sans preuve vérifiée : FeexPay par webhook signé, virement avec référence unique ou transaction crypto on-chain.
            </span>
          </p>
        </div>

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
          {[
            { id: 'plans' as const, label: `Forfaits & Abonnements (${plans.length})`, short: `Forfaits (${plans.length})` },
            { id: 'payments' as const, label: `Packs de Crédits (${data.packs.length})`, short: `Crédits (${data.packs.length})` },
            { id: 'twin' as const, label: 'Jumeau Numérique', short: 'Jumeau' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-semibold sm:font-medium rounded-lg sm:rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {notice && <p className="text-xs sm:text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-xs sm:text-sm text-red-600 dark:text-red-400">{error}</p>}

      {tab === 'payments' && (
        <div className="space-y-5 sm:space-y-6">
          <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 no-scrollbar md:grid md:grid-cols-3 md:gap-4 text-xs">
            {[
              {
                label: 'FeexPay (Mobile Money / Carte)',
                ok: data.paymentReadiness.feexpayConfigured,
                hint: 'Paiement mobile et carte bancaire',
                icon: CreditCard,
              },
              {
                label: 'Virement Bancaire (SEPA / UEMOA)',
                ok: data.paymentReadiness.bankTransferConfigured,
                hint: 'Validation sur justificatif bancaire',
                icon: Landmark,
              },
              {
                label: 'Crypto On-Chain (USDC / BTC / ETH)',
                ok: data.paymentReadiness.cryptoTreasuryConfigured,
                hint: 'Vérification de transaction vérifiée',
                icon: Coins,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="snap-start shrink-0 w-[72vw] max-w-[260px] md:w-auto md:max-w-none p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      {item.label}
                    </span>
                    <span className={item.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                      {item.ok ? 'Actif' : 'En attente'}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {item.hint}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Visual grid of ALL admin-configured credit packs */}
          {data.packs.length > 0 && (() => {
            const basePack = data.packs[0];
            const baseUnitEur = basePack
              ? Number(basePack.amountEur || 0) / Math.max(1, Number(basePack.credits || 1) + Number((basePack as any).bonusCredits || 0))
              : 0;
            const tierStyles = [
              { grad: 'from-slate-500 via-sky-500 to-cyan-500', iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400', glow: 'hover:shadow-[0_14px_34px_-12px_rgba(14,165,233,0.3)]' },
              { grad: 'from-cyan-500 via-sky-500 to-blue-600', iconBg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400', glow: 'hover:shadow-[0_14px_34px_-12px_rgba(6,182,212,0.35)]' },
              { grad: 'from-sky-500 via-indigo-500 to-violet-600', iconBg: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white', glow: 'shadow-[0_16px_40px_-14px_rgba(79,70,229,0.38)] hover:shadow-[0_20px_48px_-12px_rgba(14,165,233,0.48)]' },
              { grad: 'from-indigo-500 via-purple-500 to-fuchsia-500', iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400', glow: 'hover:shadow-[0_14px_34px_-12px_rgba(139,92,246,0.35)]' },
              { grad: 'from-emerald-500 via-teal-500 to-cyan-500', iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', glow: 'hover:shadow-[0_14px_34px_-12px_rgba(16,185,129,0.35)]' },
              { grad: 'from-amber-500 via-orange-500 to-rose-500', iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', glow: 'hover:shadow-[0_14px_34px_-12px_rgba(245,158,11,0.35)]' },
            ];

            return (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Tous les packs de crédits permanents disponibles ({data.packs.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Crédits sans date d’expiration · sélectionnez un pack pour régler par Mobile Money, Carte, Virement ou Crypto
                    </p>
                  </div>
                </div>

                <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-1 px-1 pb-2 thin-h-scrollbar md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4">
                  {data.packs.map((pk, idx) => {
                    const meta = pk as CreditPackSpec & { bonusCredits?: number; badge?: string };
                    const bonus = Number(meta.bonusCredits || 0);
                    const totalCredits = Number(pk.credits || 0) + bonus;
                    const unitEur = Number(pk.amountEur || 0) / Math.max(1, totalCredits);
                    const unitXof = Math.round(Number(pk.amountXof || 0) / Math.max(1, totalCredits));
                    const savingsPct = baseUnitEur > 0 ? Math.max(0, Math.round((1 - unitEur / baseUnitEur) * 100)) : 0;
                    const isSelected = packId === pk.id;
                    const styleCfg = tierStyles[idx % tierStyles.length];
                    const shortTitle = pk.label.split('·')[0]?.trim() || pk.label;

                    return (
                      <div
                        key={pk.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setPackId(pk.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPackId(pk.id);
                          }
                        }}
                        className={`snap-start shrink-0 w-[82vw] max-w-[300px] md:w-auto md:max-w-none group relative overflow-hidden p-4 sm:p-5 rounded-2xl border text-left cursor-pointer transition-all duration-300 md:hover:-translate-y-1 flex flex-col justify-between space-y-3.5 sm:space-y-4 ${
                          isSelected
                            ? `border-sky-600 dark:border-sky-400 bg-sky-50/70 dark:bg-sky-950/40 ring-2 ring-sky-500/40 animate-glow-pulse ${styleCfg.glow}`
                            : `border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400/80 ${styleCfg.glow}`
                        }`}
                      >
                        {/* Animated gradient top bar */}
                        <div
                          className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${styleCfg.grad} animate-gradient-shift ${
                            isSelected ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                          }`}
                        />

                        {/* Shimmer sweep overlay */}
                        <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity overflow-hidden">
                          <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/25 dark:via-white/10 to-transparent skew-x-[-20deg] animate-shimmer-sweep" />
                        </div>

                        <div className="relative z-10 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`p-2 rounded-xl transition-transform duration-300 group-hover:scale-110 shrink-0 ${styleCfg.iconBg}`}
                              >
                                <Zap className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                                  {shortTitle}
                                </h3>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                                  {pk.credits.toLocaleString('fr-FR')} cr. base
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              {meta.badge ? (
                                <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                                  {meta.badge}
                                </span>
                              ) : isSelected ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Actif
                                </span>
                              ) : null}
                              {bonus > 0 && (
                                <span className="text-[11px] font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400 animate-pulse">
                                  +{bonus.toLocaleString('fr-FR')} bonus
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-baseline justify-between gap-2 pt-1">
                            <div className="font-mono-tabular text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                              {formatCurrencyAmount(pk.amountEur, globalCurrency, language, pk.amountXof)}
                            </div>
                            <div className="text-right font-mono-tabular">
                              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                                +{totalCredits.toLocaleString('fr-FR')} cr.
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                ≈ {formatMicroCurrencyAmount(unitEur, globalCurrency, language)} / cr.
                              </div>
                            </div>
                          </div>

                          {/* Energetic power bar */}
                          <div className="space-y-1">
                            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r ${styleCfg.grad} transition-all duration-500`}
                                style={{ width: `${Math.min(100, Math.max(18, Math.round(((idx + 1) / Math.max(1, data.packs.length)) * 100)))}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 font-mono-tabular">
                              <span>Validité illimitée</span>
                              <span className={savingsPct > 0 ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''}>
                                {savingsPct > 0 ? `Économie ${savingsPct}% vs base` : 'Tarif standard'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPackId(pk.id);
                            trackSiteAction({
                              eventType: 'select_credit_pack',
                              actionLabel: `Sélection pack ${pk.label}`,
                              goalName: 'plan_intent',
                              serviceName: 'payments',
                            });
                            paymentFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className={`relative z-10 w-full py-2 px-3 rounded-xl text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 ${
                            isSelected
                              ? `bg-gradient-to-r ${styleCfg.grad} text-white shadow-sm`
                              : 'border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-800 dark:text-slate-200 group-hover:border-sky-500 group-hover:text-sky-700 dark:group-hover:text-sky-300'
                          }`}
                        >
                          <span>{isSelected ? 'Pack sélectionné · Régler ci-dessous' : 'Choisir ce pack'}</span>
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Targeted Credits for a Specific AI Model (No Subscription Required) */}
          {eligibleModels.length > 0 && (
            <div
              ref={targetedSectionRef}
              className="p-5 sm:p-6 rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-gradient-to-br from-indigo-50/60 via-white to-sky-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/25 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-400">
                    <Cpu className="w-4 h-4" />
                    <span>Crédits Ciblés pour un Modèle IA Précis (Sans Abonnement)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Restez sur le forfait Découverte gratuit et achetez des crédits dédiés uniquement au modèle professionnel de votre choix.
                  </p>
                </div>
                {freeAvailability && freeAvailability.modelCreditBalances.length > 0 && (
                  <div className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-400 font-semibold">
                    Solde ciblé actif : +{freeAvailability.modelCreditsTotal} cr.
                  </div>
                )}
              </div>

              {freeAvailability && freeAvailability.modelCreditBalances.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {freeAvailability.modelCreditBalances.map((bal) => (
                    <div
                      key={bal.modelCatalogId}
                      className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-mono-tabular"
                    >
                      <strong>{bal.displayName}</strong> · {bal.creditsRemaining.toFixed(1)} cr. restants
                    </div>
                  ))}
                </div>
              )}

              {(() => {
                const chosenModel =
                  eligibleModels.find((m) => m.id === selectedTargetedModelId) || eligibleModels[0];
                const chosenPack =
                  targetedPacks.find((p) => p.credits === selectedTargetedCredits) ||
                  targetedPacks[0] || { credits: 40, label: '40 crédits', discountPercent: 10 };
                const baseEur = chosenModel
                  ? Math.max(
                      0.5,
                      Number(
                        (
                          chosenPack.credits *
                          Math.max(0.01, chosenModel.eurPerCredit) *
                          (1 - chosenPack.discountPercent / 100)
                        ).toFixed(2),
                      ),
                    )
                  : 1.5;
                const priceXof = Math.max(500, Math.round(baseEur * 655.957));
                const displayAmount =
                  globalCurrency === 'EUR'
                    ? baseEur
                    : globalCurrency === 'USD'
                    ? Number((baseEur * 1.09).toFixed(2))
                    : priceXof;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                    <div className="lg:col-span-5 space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Modèle IA souhaité
                      </label>
                      <select
                        value={chosenModel?.id || ''}
                        onChange={(e) => setSelectedTargetedModelId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                      >
                        {eligibleModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName} (~{m.creditsPerMission} cr./mission)
                          </option>
                        ))}
                      </select>
                      {chosenModel?.strengthsSummary && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {chosenModel.strengthsSummary}
                        </p>
                      )}
                    </div>

                    <div className="lg:col-span-4 space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Volume de crédits dédiés
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {targetedPacks.map((tp) => {
                          const active = selectedTargetedCredits === tp.credits;
                          return (
                            <button
                              key={tp.credits}
                              type="button"
                              onClick={() => setSelectedTargetedCredits(tp.credits)}
                              className={`px-2 py-2 rounded-lg border text-center text-xs font-mono-tabular transition ${
                                active
                                  ? 'border-indigo-600 bg-indigo-600 text-white font-bold'
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {tp.credits} cr.
                              {tp.discountPercent > 0 && (
                                <span className="block text-[9px] opacity-85">-{tp.discountPercent}%</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-3 flex flex-col gap-1.5">
                      <div className="text-right font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                        Prix ciblé :{' '}
                        <strong className="text-sm text-slate-900 dark:text-slate-100">
                          {formatCurrencyAmount(baseEur, globalCurrency, language, priceXof)}
                        </strong>
                      </div>
                      <button
                        type="button"
                        disabled={!chosenModel}
                        onClick={() => {
                          if (!chosenModel) return;
                          setCheckoutTarget({
                            itemType: 'model_credits',
                            selectedModelCatalogId: chosenModel.id,
                            selectedModelName: chosenModel.displayName,
                            targetedCredits: chosenPack.credits,
                            customAmount: displayAmount,
                            customLabel: `Crédits ciblés · ${chosenModel.displayName}`,
                            customCredits: chosenPack.credits,
                            customDescription: `${chosenPack.credits} crédits dédiés exclusivement à ${chosenModel.displayName} (sans abonnement ni expiration).`,
                          });
                          setCheckoutModalOpen(true);
                        }}
                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Acheter pour ce modèle</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* General Unified Payment Form */}
          <div ref={paymentFormRef}>
            <GeneralPaymentForm
              organizationId={organizationId}
              defaultCurrency={globalCurrency === 'XOF' ? 'XOF' : globalCurrency === 'USD' ? 'USD' : 'EUR'}
              itemType="pack"
              selectedPackId={packId}
              packs={data.packs}
              plans={plans}
              feexpayInfo={data.feexpayInfo}
              paymentReadiness={data.paymentReadiness}
              treasury={data.treasury}
              onSuccess={async () => {
                trackSiteAction({
                  eventType: 'payment_submitted',
                  actionLabel: `Paiement pack ${packId}`,
                  goalName: 'conversion_completed',
                  serviceName: 'payments',
                });
                await Promise.all([loadData(), onRefreshWorkspace()]);
              }}
            />
          </div>

          <div className="space-y-6 pt-2">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ordres de paiement & vérifications ({data.paymentOrders.length})
              </h3>
              {data.paymentOrders.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucune commande enregistrée.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.paymentOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
                          {ord.referenceCode} · {ord.rail} · {ord.amount} {ord.currency} (+{ord.creditsToGrant} cr.)
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          Statut : {ord.status} {ord.statusNotes ? `— ${ord.statusNotes}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {ord.rail === 'bank_transfer' && ord.status !== 'confirmed' && (
                          <label className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer font-medium whitespace-nowrap">
                            {ord.proofR2AssetId ? 'Justificatif déposé' : 'Joindre un justificatif'}
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadProof(ord.id, f);
                              }}
                            />
                          </label>
                        )}
                        {isPlatformAdmin &&
                          (ord.status === 'pending_admin_verification' ||
                            ord.status === 'awaiting_verification') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleConfirmOrderAdmin(ord.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Valider réception réelle
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Factures PDF Scellées & Duplicatas ({invoices.length})
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Génération automatique + envoi duplicata PDF lors de la confirmation du paiement
              </span>
            </div>
            {invoices.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucune facture émise pour cette organisation pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
                        {inv.invoiceNumber} · {inv.totalAmount} {inv.currency} TTC ({inv.status})
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {inv.description} · HT {inv.subtotal} + {inv.taxName} {inv.taxRatePercent}%
                      </div>
                      {inv.duplicateEmailedAt && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" /> Duplicata PDF envoyé le{' '}
                          {new Date(inv.duplicateEmailedAt).toLocaleString('fr-FR')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoicePdf(inv)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 font-medium shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF Scellé
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'plans' && (() => {
        const planThemes: Record<
          string,
          {
            grad: string;
            glow: string;
            iconBg: string;
            orb: string;
            accentBorder: string;
            btnGrad: string;
          }
        > = {
          free: {
            grad: 'from-slate-500 via-sky-500 to-cyan-500',
            glow: 'hover:shadow-[0_14px_34px_-12px_rgba(14,165,233,0.3)]',
            iconBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
            orb: 'bg-sky-400/20',
            accentBorder: 'hover:border-sky-400/70',
            btnGrad: 'from-slate-800 via-slate-700 to-slate-900',
          },
          starter: {
            grad: 'from-cyan-500 via-sky-500 to-blue-600',
            glow: 'hover:shadow-[0_14px_34px_-12px_rgba(6,182,212,0.35)]',
            iconBg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
            orb: 'bg-cyan-400/20',
            accentBorder: 'hover:border-cyan-400/70',
            btnGrad: 'from-cyan-600 via-sky-600 to-blue-600',
          },
          pro: {
            grad: 'from-sky-500 via-indigo-500 to-violet-600',
            glow: 'shadow-[0_18px_45px_-12px_rgba(79,70,229,0.4)] hover:shadow-[0_22px_55px_-10px_rgba(14,165,233,0.52)]',
            iconBg: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm',
            orb: 'bg-indigo-500/25',
            accentBorder: 'border-sky-500/80 dark:border-sky-400/80',
            btnGrad: 'from-sky-600 via-indigo-600 to-violet-600',
          },
          business: {
            grad: 'from-indigo-500 via-purple-500 to-fuchsia-500',
            glow: 'hover:shadow-[0_14px_34px_-12px_rgba(139,92,246,0.38)]',
            iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
            orb: 'bg-purple-500/20',
            accentBorder: 'hover:border-indigo-400/70',
            btnGrad: 'from-indigo-600 via-purple-600 to-fuchsia-600',
          },
          business_plus: {
            grad: 'from-emerald-500 via-teal-500 to-cyan-500',
            glow: 'hover:shadow-[0_14px_34px_-12px_rgba(16,185,129,0.38)]',
            iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
            orb: 'bg-emerald-500/20',
            accentBorder: 'hover:border-emerald-400/70',
            btnGrad: 'from-emerald-600 via-teal-600 to-cyan-600',
          },
          enterprise: {
            grad: 'from-amber-500 via-orange-500 to-rose-500',
            glow: 'hover:shadow-[0_14px_34px_-12px_rgba(245,158,11,0.38)]',
            iconBg: 'bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-sm',
            orb: 'bg-amber-500/20',
            accentBorder: 'hover:border-amber-400/70',
            btnGrad: 'from-amber-600 via-orange-600 to-rose-600',
          },
        };
        const fallbackThemes = Object.values(planThemes);
        const gaugeWidthClasses = ['w-1/4', 'w-2/5', 'w-3/5', 'w-4/5', 'w-11/12', 'w-full'];

        return (
          <div className="space-y-5 studio-enter">
            {/* Free Tier Server Availability & Flexible Switch Banner */}
            {(freeAvailability?.isFreeTier || currentPlanTier === 'free') && !planRuntime?.microPassActive && (
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Server className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Mode Découverte (Gratuit) · Disponibilité Serveur
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                        freeAvailability?.availabilityLevel === 'unavailable'
                          ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                          : freeAvailability?.availabilityLevel === 'moderate' ||
                            freeAvailability?.availabilityLevel === 'busy'
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {freeAvailability?.availabilityLabel || 'Capacité serveur active'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                    {freeAvailability?.availabilityDetail ||
                      'L’accès gratuit ne comporte pas de dotation fixe de crédits mensuels et s’adapte à la disponibilité du serveur partagé.'}
                    {freeAvailability && freeAvailability.dailyCap > 0 && (
                      <span className="ml-2 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                        · Utilisation du jour : {freeAvailability.dailyUsed} / {freeAvailability.dailyCap} requêtes
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-2 shrink-0 pb-0.5">
                  {freeAvailability?.phoneStepUpRequired && (
                    <button
                      type="button"
                      onClick={() => setPhoneStepUpOpen(true)}
                      className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>Vérifier par SMS</span>
                    </button>
                  )}
                  {economyConfig?.microPassEnabled && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleActivateMicroPass}
                      className="px-3 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                      <span>Pass Journée 24h</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setTab('payments');
                      setTimeout(() => {
                        targetedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 120);
                    }}
                    className="px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Cpu className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">Crédits modèle</span>
                    <span className="hidden sm:inline">Crédits pour un modèle précis</span>
                  </button>
                </div>
              </div>
            )}

            {planRuntime?.microPassActive && (
              <div className="p-4 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-gradient-to-r from-emerald-50 via-teal-50/80 to-sky-50 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-sky-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold">{planRuntime.microPassLabel || 'Pass Journée Illimité'} actif</span>
                    {planRuntime.microPassExpiresAt && (
                      <span className="ml-2 text-emerald-700 dark:text-emerald-300">
                        · Accès complet jusqu’au{' '}
                        {new Date(planRuntime.microPassExpiresAt).toLocaleString('fr-FR')}
                      </span>
                    )}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold shrink-0">
                  Modules débloqués
                </span>
              </div>
            )}

            {planRuntime?.entitlements?.sponsorBannerEnabled && economyConfig?.sponsorCardEnabled && (
              <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-gradient-to-r from-indigo-50/90 via-white to-sky-50/90 dark:from-indigo-950/40 dark:via-slate-900 dark:to-sky-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    <Sparkles className="w-3 h-3" /> {economyConfig.sponsorCardBadge}
                  </span>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {economyConfig.sponsorCardTitle}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {(() => {
                      const paidPlans = plans
                        .filter((p) => Number(p.monthlyPriceEur || 0) > 0)
                        .sort((a, b) => Number(a.monthlyPriceEur) - Number(b.monthlyPriceEur));
                      const minPlan = paidPlans[0];
                      const formattedMin = formatCurrencyAmount(
                        minPlan?.monthlyPriceEur ?? planRuntime?.minPaidPlanPriceEur ?? 19,
                        globalCurrency,
                        language,
                        minPlan?.monthlyPriceXof ?? planRuntime?.minPaidPlanPriceXof,
                      );
                      return resolveSponsorCardText(economyConfig.sponsorCardText, formattedMin);
                    })()}
                  </p>
                </div>
                {economyConfig.sponsorCardUrl && (
                  <a
                    href={economyConfig.sponsorCardUrl}
                    onClick={(e) => {
                      if (economyConfig.sponsorCardUrl === '#tarifs') {
                        e.preventDefault();
                        setTab('payments');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <span>{economyConfig.sponsorCardCtaLabel || 'Découvrir'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {economyConfig && (economyConfig.microPassEnabled || economyConfig.earnedCreditsEnabled) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {economyConfig.microPassEnabled && (
                  <div className="p-5 rounded-2xl border border-sky-200 dark:border-sky-900/70 bg-gradient-to-br from-sky-50/70 via-white to-indigo-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/30 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400">
                          <Zap className="w-4 h-4" />
                          {economyConfig.microPassLabel} ({economyConfig.microPassDurationHours}h)
                        </span>
                        <span className="font-mono-tabular text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          {formatCurrencyAmount(
                            economyConfig.microPassPriceEur,
                            globalCurrency,
                            language,
                            economyConfig.microPassPriceXof,
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Débloquez immédiatement Coffre chiffré, Exports sans mention, SEO & Jumeau Numérique +{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          +{economyConfig.microPassCreditsGranted} crédits
                        </strong>{' '}
                        sans abonnement mensuel.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || Boolean(planRuntime?.microPassActive)}
                      onClick={handleActivateMicroPass}
                      className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {planRuntime?.microPassActive
                          ? 'Micro-Pass déjà actif sur votre espace'
                          : `Activer pour ${economyConfig.microPassDurationHours}h`}
                      </span>
                    </button>
                  </div>
                )}

                {economyConfig.earnedCreditsEnabled && (
                  <div className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/30 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <Gift className="w-4 h-4" />
                        <span>Crédits Gratuits au Mérite</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Débloquez des crédits bonus configurés par l’administrateur sans carte bancaire :
                      </p>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-nowrap gap-2">
                      {(
                        [
                          {
                            id: 'email_verified' as const,
                            label: 'E-mail vérifié',
                            shortLabel: 'E-mail',
                            amount: economyConfig.emailVerifiedBonus,
                          },
                          {
                            id: 'app_install' as const,
                            label: 'App PC / Mobile',
                            shortLabel: 'App PC/Mob.',
                            amount: economyConfig.appInstallBonus,
                          },
                        ] as const
                      )
                        .filter((b) => Number(b.amount || 0) > 0)
                        .map((bonus) => {
                          const claimed = Boolean(planRuntime?.claimedBonuses?.includes(bonus.id));
                          return (
                            <button
                              key={bonus.id}
                              type="button"
                              disabled={busy || claimed}
                              onClick={() => handleClaimEarnedBonus(bonus.id)}
                              className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 border transition-colors whitespace-nowrap shrink-0 min-w-0 ${
                                claimed
                                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-100/70 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 cursor-default'
                                  : 'border-emerald-500 bg-white dark:bg-slate-950 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate sm:hidden">
                                {bonus.shortLabel} (+{bonus.amount})
                              </span>
                              <span className="hidden sm:inline">
                                {bonus.label} (+{bonus.amount} cr.)
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {highlightedPlanId && (
              <div className="relative overflow-hidden p-3.5 rounded-2xl border border-emerald-400/60 dark:border-emerald-700 bg-gradient-to-r from-emerald-50/90 via-sky-50/80 to-emerald-50/90 dark:from-emerald-950/40 dark:via-sky-950/30 dark:to-emerald-950/40 flex items-center justify-between gap-3 text-xs shadow-sm">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-medium">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-pulse shrink-0" />
                  <span>
                    Forfait présélectionné depuis l’accueil :{' '}
                    <strong>{plans.find((p) => p.id === highlightedPlanId)?.name || highlightedPlanId}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHighlightedPlanId(null)}
                  className="text-sky-700 dark:text-sky-300 hover:underline font-medium shrink-0"
                >
                  Effacer la sélection
                </button>
              </div>
            )}

            {/* Modern horizontal rail controls on mobile/tablet */}
            {plans.length > 1 && (
              <div className="lg:hidden flex items-center justify-between gap-2 pt-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Forfaits · défilement auto &amp; manuel
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollPlansRail(-1)}
                    aria-label="Forfait précédent"
                    className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center active:scale-95"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollPlansRail(1)}
                    aria-label="Forfait suivant"
                    className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center active:scale-95"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div
              ref={plansRailRef}
              onPointerDown={() => setPlansRailPaused(true)}
              onMouseEnter={() => setPlansRailPaused(true)}
              onMouseLeave={() => setPlansRailPaused(false)}
              onScroll={(e) => {
                const el = e.currentTarget;
                const card = el.querySelector<HTMLElement>('[data-plan-slide]');
                if (!card) return;
                const idx = Math.round(el.scrollLeft / Math.max(1, card.offsetWidth + 12));
                if (idx !== activePlanSlide) setActivePlanSlide(Math.max(0, Math.min(plans.length - 1, idx)));
              }}
              className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-1 px-1 pb-2.5 thin-h-scrollbar lg:mx-0 lg:px-0 lg:pb-0 lg:overflow-visible lg:grid lg:grid-cols-3 lg:gap-5"
            >
              {plans.map((p, idx) => {
                const adminMeta = p as PlanTierSpec & { badge?: string; isPopular?: boolean };
                const isPreselected = highlightedPlanId === p.id;
                const isCurrentPlan = currentPlanTier === p.id;
                const isFreePlan = Number(p.monthlyPriceEur) === 0;
                const isPopular = Boolean(adminMeta.isPopular) || p.id === 'pro';
                const themeCfg = planThemes[p.id] || fallbackThemes[idx % fallbackThemes.length];
                const gaugeClass = gaugeWidthClasses[Math.min(gaugeWidthClasses.length - 1, idx)];
                const PlanIcon =
                  p.id === 'enterprise' ? Crown : p.id === 'business_plus' || p.id === 'business' ? Rocket : Zap;
                const ent = resolvePlanEntitlements(p);
                const displayOpts = getDisplayOptionsForPlan(p);
                const deviceLabel =
                  ent.companionDevicesMax < 0
                    ? 'Appareils illimités'
                    : ent.companionDevicesMax === 0
                      ? 'Sans compagnon'
                      : `${ent.companionDevicesMax} app.`;

                return (
                  <div
                    key={p.id}
                    data-plan-slide
                    className={`snap-start shrink-0 w-[83vw] max-w-[320px] lg:w-auto lg:max-w-none group relative overflow-hidden p-4 sm:p-5 rounded-2xl border bg-white dark:bg-slate-900 flex flex-col justify-between space-y-4 transition-all duration-300 lg:hover:-translate-y-1.5 studio-enter ${
                      isPreselected
                        ? `border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/35 animate-glow-pulse ${themeCfg.glow}`
                        : isPopular
                          ? `${themeCfg.accentBorder} ring-1 ring-sky-400/40 dark:ring-sky-500/40 animate-glow-pulse ${themeCfg.glow}`
                          : isCurrentPlan
                            ? `border-sky-500 dark:border-sky-400 ring-1 ring-sky-400/35 ${themeCfg.glow}`
                            : `border-slate-200 dark:border-slate-800 ${themeCfg.accentBorder} ${themeCfg.glow}`
                    }`}
                  >
                    {/* Animated gradient top accent bar */}
                    <div
                      className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${themeCfg.grad} animate-gradient-shift ${
                        isPreselected || isPopular || isCurrentPlan ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                      }`}
                    />

                    {/* Ambient living corner glow */}
                    <div
                      className={`pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl transition-all duration-500 ${themeCfg.orb} opacity-35 group-hover:opacity-80 group-hover:scale-125`}
                    />

                    {/* Shimmer sweep overlay on hover */}
                    <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity overflow-hidden">
                      <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/30 dark:via-white/10 to-transparent skew-x-[-20deg] animate-shimmer-sweep" />
                    </div>

                    <div className="relative z-10 space-y-3">
                      <div className="flex items-start justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`p-2 rounded-xl transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 shrink-0 ${themeCfg.iconBg}`}
                          >
                            <PlanIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                            </h3>
                            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                              {isFreePlan && Number(p.monthlyIncludedCredits || 0) === 0
                                ? 'Selon disponibilité serveur'
                                : `${Number(p.monthlyIncludedCredits || 0).toLocaleString('fr-FR')} cr./mois`}
                            </div>
                          </div>
                        </div>

                        {isPreselected ? (
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-xs shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                            Présélectionné
                          </span>
                        ) : isCurrentPlan ? (
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Forfait actuel
                          </span>
                        ) : (adminMeta.badge || isPopular) ? (
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-xs shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-ping" />
                            {adminMeta.badge || 'Recommandé'}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-baseline justify-between gap-2 pt-1">
                        <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
                          {formatCurrencyAmount(p.monthlyPriceEur, globalCurrency, language, p.monthlyPriceXof)}
                          <span className="text-xs font-normal text-slate-500"> / mois</span>
                        </div>
                        <span className="text-[11px] font-mono-tabular font-semibold text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                          {p.maxAgents} agents max
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {formatStorageQuotaLabel(ent.storageQuotaMb)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {deviceLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {ent.dailyMissionCap > 0 ? `${ent.dailyMissionCap} req./j` : 'Illimité'}
                        </span>
                      </div>

                      {/* Animated capacity power gauge */}
                      <div className="space-y-1">
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${themeCfg.grad} animate-gradient-shift transition-all duration-500 group-hover:brightness-110 ${gaugeClass}`}
                          />
                        </div>
                      </div>

                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
                        {displayOpts.map((opt) => (
                          <li
                            key={opt.id}
                            className={`flex items-start gap-2 transition-transform duration-200 group-hover:translate-x-0.5 ${
                              opt.enabled ? '' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {opt.enabled ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <X className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0 mt-0.5" />
                            )}
                            <span className={opt.enabled ? 'flex-1' : 'flex-1 line-through'}>
                              {opt.label}
                            </span>
                            {opt.valueBadge && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-semibold shrink-0">
                                {opt.valueBadge}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {isFreePlan ? (
                      <button
                        type="button"
                        disabled={busy || isCurrentPlan}
                        onClick={() => handleSelectFreePlan(p)}
                        className={`relative z-10 w-full py-2.5 px-3 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-all duration-200 ${
                          isCurrentPlan
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default'
                            : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 shadow-xs hover:shadow-md'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {isCurrentPlan ? `Forfait ${p.name} actif` : `Activer gratuitement (${p.name})`}
                        </span>
                        {!isCurrentPlan && (
                          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setHighlightedPlanId(p.id);
                          setCheckoutTarget({ itemType: 'plan', planId: p.id });
                          setCheckoutModalOpen(true);
                        }}
                        className={`relative z-10 w-full py-2.5 px-3 text-xs font-semibold rounded-xl disabled:opacity-50 text-white flex items-center justify-center gap-1.5 transition-all duration-200 shadow-sm hover:shadow-md bg-gradient-to-r animate-gradient-shift ${
                          isPreselected
                            ? 'from-emerald-600 via-teal-600 to-emerald-600'
                            : themeCfg.btnGrad
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>
                          {isCurrentPlan
                            ? `Renouveler le forfait ${p.name}`
                            : `Choisir & Payer le forfait ${p.name}`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {plans.length > 1 && (
              <div className="lg:hidden flex items-center justify-center gap-1.5">
                {plans.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={`Afficher le forfait ${p.name}`}
                    onClick={() => {
                      const el = plansRailRef.current;
                      const card = el?.querySelector<HTMLElement>('[data-plan-slide]');
                      if (!el || !card) return;
                      setPlansRailPaused(true);
                      el.scrollTo({ left: idx * (card.offsetWidth + 12), behavior: 'smooth' });
                    }}
                    className={`h-1.5 rounded-full transition-all ${
                      activePlanSlide === idx
                        ? 'w-5 bg-sky-600 dark:bg-sky-400'
                        : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {tab === 'twin' && (
        planRuntime && !planRuntime.entitlements?.digitalTwinAllowed ? (
          <div className="p-8 rounded-2xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 max-w-2xl mx-auto text-center space-y-4">
            <Lock className="w-10 h-10 mx-auto text-amber-500" />
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Jumeau Numérique réservé aux formules configurées par l’Admin
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Votre forfait actuel (« {planRuntime.planSpec?.name || currentPlanTier} ») n’inclut pas la simulation du Jumeau Numérique d’Entreprise et le débat Multi-Directeurs.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setTab('plans')}
                className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
              >
                Voir les forfaits compatibles
              </button>
              {economyConfig?.microPassEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('plans');
                    handleActivateMicroPass();
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs font-semibold"
                >
                  Débloquer avec {economyConfig.microPassLabel}
                </button>
              )}
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSimulateTwin}
            className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Simuler votre Jumeau Numérique d’Entreprise
              </h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nom du scénario
              </label>
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Volume cible missions / mois
                </label>
                <input
                  type="number"
                  min={1}
                  value={targetMissions}
                  onChange={(e) => setTargetMissions(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Variation agents (+/-)
                </label>
                <input
                  type="number"
                  value={headcountDelta}
                  onChange={(e) => setHeadcountDelta(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Exécuter la simulation sur les données réelles
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Scénarios simulés ({data.twinScenarios.length})
            </h3>
            {data.twinScenarios.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lancez une simulation pour détecter vos goulots de charge, besoins en crédits et validations humaines.
              </p>
            ) : (
              data.twinScenarios.map((sc) => (
                <div
                  key={sc.id}
                  className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {sc.name}
                    </span>
                    <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                      {sc.projectedWeeklyHours} h/sem · {sc.projectedMonthlyCredits} crédits est.
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{sc.advisorSummary}</p>
                  {sc.bottlenecks.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 space-y-1">
                      <div className="font-semibold inline-flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5" /> Points de vigilance détectés
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {sc.bottlenecks.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {sc.directorDebate && sc.directorDebate.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                        Débat Multi-Directeurs (CFO · CMO · CTO IA)
                      </div>
                      <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 no-scrollbar md:grid md:grid-cols-3 md:gap-2.5">
                        {sc.directorDebate.map((dir, i) => (
                          <div
                            key={`${dir.role}-${i}`}
                            className="snap-start shrink-0 w-[74vw] max-w-[260px] md:w-auto md:max-w-none p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {dir.directorName}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-sky-700 dark:text-sky-400">
                              {dir.role} · {dir.keyMetric}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                              {dir.stance}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
        )
      )}

      {/* General Payment Modal for Plans, Invoices, Micro-Pass & Custom Checkouts */}
      <GeneralPaymentModal
        isOpen={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        organizationId={organizationId}
        defaultCurrency={globalCurrency === 'XOF' ? 'XOF' : globalCurrency === 'USD' ? 'USD' : 'EUR'}
        itemType={checkoutTarget.itemType}
        selectedPackId={checkoutTarget.packId}
        selectedPlanId={checkoutTarget.planId}
        selectedInvoice={checkoutTarget.invoice}
        selectedModelCatalogId={checkoutTarget.selectedModelCatalogId}
        selectedModelName={checkoutTarget.selectedModelName}
        targetedCredits={checkoutTarget.targetedCredits}
        customAmount={checkoutTarget.customAmount}
        customLabel={checkoutTarget.customLabel}
        customCredits={checkoutTarget.customCredits}
        customDescription={checkoutTarget.customDescription}
        packs={data.packs}
        plans={plans}
        feexpayInfo={data.feexpayInfo}
        paymentReadiness={data.paymentReadiness}
        treasury={data.treasury}
        onSuccess={async () => {
          trackSiteAction({
            eventType: 'payment_confirmed',
            actionLabel: `Paiement validé (${checkoutTarget.itemType})`,
            goalName: 'payment_confirmed',
            serviceName: 'payments',
          });
          await Promise.all([loadData(), onRefreshWorkspace()]);
        }}
      />

      <PhoneStepUpModal
        open={phoneStepUpOpen}
        organizationId={organizationId}
        reason={freeAvailability?.phoneStepUpReason}
        onClose={() => setPhoneStepUpOpen(false)}
        onVerified={async (msg) => {
          setNotice(msg);
          await Promise.all([loadData(), onRefreshWorkspace()]);
        }}
      />
    </div>
  );
};
