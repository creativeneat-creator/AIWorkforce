import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  FileText,
  Landmark,
  Loader2,
  Mail,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import type {
  CreditPackSpec,
  CreditWallet,
  DigitalTwinScenario,
  InvoiceRecord,
  PaymentGatewayReadiness,
  PaymentOrder,
  PaymentRail,
  PlanTier,
  PlanTierSpec,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import {
  apiFetch,
  downloadAuthenticatedBinary,
  isActionCancelled,
} from '../lib/supabaseClient';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { GeneralPaymentForm, type PaymentItemType } from './GeneralPaymentForm';
import { GeneralPaymentModal } from './GeneralPaymentModal';
import type { FeexPayGatewayInfo } from '../shared/types';
import { trackSiteAction } from '../lib/siteTracker';

interface PaymentsAndTwinProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  organizationId: string;
  currentPlanTier?: string;
  wallet: CreditWallet;
  isPlatformAdmin?: boolean;
  preselectedPlanId?: string | null;
  onClearPreselectedPlan?: () => void;
  onRefreshWorkspace: () => Promise<void>;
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
  wallet,
  isPlatformAdmin = false,
  preselectedPlanId = null,
  onClearPreselectedPlan,
  onRefreshWorkspace,
}) => {
  const [tab, setTab] = useState<'plans' | 'payments' | 'twin'>('plans');
  const [highlightedPlanId, setHighlightedPlanId] = useState<string | null>(preselectedPlanId || null);
  const [plans, setPlans] = useState<PlanTierSpec[]>([]);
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
  }>({ itemType: 'plan' });

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paymentFormRef = useRef<HTMLDivElement | null>(null);

  async function loadData() {
    try {
      const [res, planRes, invRes] = await Promise.all([
        apiFetch<Phase711PayTwinPayload>(
          `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ plans: PlanTierSpec[] }>('/api/phase711/plans'),
        apiFetch<{ invoices: InvoiceRecord[] }>(
          `/api/phase711/invoices?organizationId=${encodeURIComponent(organizationId)}`,
        ),
      ]);
      setData(res);
      setPlans(planRes.plans || []);
      setInvoices(invRes.invoices || []);
      if (res.packs?.length > 0 && !res.packs.some((p) => p.id === packId)) {
        setPackId(res.packs[0].id);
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
        confirmDescription: `Confirmez le passage sur le forfait gratuit ${plan.name} (${plan.maxAgents} agents, ${plan.monthlyIncludedCredits} crédits/mois).`,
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
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Recharger vos crédits et simuler votre organisation'
              : 'Paiements Multi-Rails (FeexPay / Crypto / Virement) & Jumeau Numérique'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Aucun crédit n’est jamais accordé sans preuve vérifiée : FeexPay par webhook signé, virement avec référence unique ou transaction crypto on-chain.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
          {[
            { id: 'plans' as const, label: `Forfaits & Abonnements (${plans.length})` },
            { id: 'payments' as const, label: `Packs de Crédits (${data.packs.length})` },
            { id: 'twin' as const, label: 'Jumeau Numérique' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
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
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5"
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

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                        className={`group relative overflow-hidden p-5 rounded-2xl border text-left cursor-pointer transition-all duration-300 transform hover:-translate-y-1 flex flex-col justify-between space-y-4 ${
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
                                ≈ {globalCurrency === 'XOF' ? `${unitXof} FCFA` : `${unitEur.toFixed(3)} €`} / cr.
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

      {tab === 'plans' && (
        <div className="space-y-4">
          {highlightedPlanId && (
            <div className="p-3.5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200 font-medium">
                <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((p) => {
              const adminMeta = p as PlanTierSpec & { badge?: string; isPopular?: boolean };
              const isPreselected = highlightedPlanId === p.id;
              const isCurrentPlan = currentPlanTier === p.id;
              const isFreePlan = Number(p.monthlyPriceEur) === 0;

              return (
                <div
                  key={p.id}
                  className={`p-5 rounded-xl border bg-white dark:bg-slate-900 flex flex-col justify-between space-y-4 transition ${
                    isPreselected
                      ? 'border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/30 shadow-md'
                      : adminMeta.isPopular
                        ? 'border-sky-400 dark:border-sky-600 ring-1 ring-sky-200 dark:ring-sky-800'
                        : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </h3>
                        {isPreselected ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
                            Présélectionné
                          </span>
                        ) : isCurrentPlan ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 shrink-0">
                            Forfait actuel
                          </span>
                        ) : (adminMeta.badge || adminMeta.isPopular) ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 shrink-0">
                            {adminMeta.badge || 'Populaire'}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
                        {Number(p.monthlyIncludedCredits || 0).toLocaleString('fr-FR')} cr./mois
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                        {formatCurrencyAmount(p.monthlyPriceEur, globalCurrency, language, p.monthlyPriceXof)}
                        <span className="text-xs font-normal text-slate-500"> / mois</span>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        {p.maxAgents} agents max
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pt-2">
                      {p.highlights.map((h) => (
                        <li key={h}>• {h}</li>
                      ))}
                    </ul>
                  </div>

                  {isFreePlan ? (
                    <button
                      type="button"
                      disabled={busy || isCurrentPlan}
                      onClick={() => handleSelectFreePlan(p)}
                      className={`w-full py-2.5 px-3 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
                        isCurrentPlan
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default'
                          : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isCurrentPlan ? `Forfait ${p.name} actif` : `Activer gratuitement (${p.name})`}
                      </span>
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
                      className={`w-full py-2.5 px-3 text-xs font-semibold rounded-lg disabled:opacity-50 text-white flex items-center justify-center gap-1.5 transition shadow-xs ${
                        isPreselected
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-sky-700 hover:bg-sky-800'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>
                        {isCurrentPlan
                          ? `Renouveler le forfait ${p.name}`
                          : `Choisir & Payer le forfait ${p.name}`}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'twin' && (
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
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {sc.directorDebate.map((dir, i) => (
                          <div
                            key={`${dir.role}-${i}`}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1"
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
      )}

      {/* General Payment Modal for Plans, Invoices & Custom Checkouts */}
      <GeneralPaymentModal
        isOpen={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        organizationId={organizationId}
        defaultCurrency={globalCurrency === 'XOF' ? 'XOF' : globalCurrency === 'USD' ? 'USD' : 'EUR'}
        itemType={checkoutTarget.itemType}
        selectedPackId={checkoutTarget.packId}
        selectedPlanId={checkoutTarget.planId}
        selectedInvoice={checkoutTarget.invoice}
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
    </div>
  );
};
