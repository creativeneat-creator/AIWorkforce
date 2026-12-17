import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import type {
  CreditPackSpec,
  FeexPayGatewayInfo,
  InvoiceRecord,
  PaymentGatewayReadiness,
  PaymentOrder,
  PaymentRail,
  PlanTierSpec,
  SupportedCurrency,
} from '../shared/types';
import { apiFetch, downloadAuthenticatedBinary, isActionCancelled } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';

export type PaymentItemType =
  | 'pack'
  | 'plan'
  | 'invoice'
  | 'micro_pass'
  | 'model_credits'
  | 'revenue_hunter_addon'
  | 'custom';
export type PaymentMethodId = 'mobile_money' | 'card' | 'bank_transfer' | 'crypto';

interface GeneralPaymentFormProps {
  organizationId: string;
  userEmail?: string | null;
  userName?: string | null;
  defaultCurrency?: 'XOF' | 'EUR' | 'USD';
  itemType?: PaymentItemType;
  selectedPackId?: string;
  selectedPlanId?: string;
  selectedInvoice?: InvoiceRecord;
  selectedModelCatalogId?: string;
  selectedModelName?: string;
  targetedCredits?: number;
  customAmount?: number;
  customLabel?: string;
  customCredits?: number;
  customDescription?: string;
  packs?: CreditPackSpec[];
  plans?: PlanTierSpec[];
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
  onSuccess?: (order: PaymentOrder) => void;
  onCancel?: () => void;
  isModal?: boolean;
}

const AFRICAN_COUNTRIES = [
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯', prefix: '+229', operators: ['MTN', 'Moov Money', 'Celtiis Cash'] },
  { code: 'CI', name: 'Côte d’Ivoire', flag: '🇨🇮', prefix: '+225', operators: ['Orange Money', 'MTN MoMo', 'Moov Money', 'Wave'] },
  { code: 'TG', name: 'Togo', flag: '🇹🇬', prefix: '+228', operators: ['Togocom T-Money', 'Moov Money'] },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳', prefix: '+221', operators: ['Orange Money', 'Wave', 'Free Money'] },
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', prefix: '+226', operators: ['Orange Money', 'Moov Money'] },
  { code: 'CG', name: 'Congo Brazzaville', flag: '🇨🇬', prefix: '+242', operators: ['MTN MoMo', 'Airtel Money'] },
  { code: 'ML', name: 'Mali', flag: '🇲🇱', prefix: '+223', operators: ['Orange Money', 'Moov Money'] },
  { code: 'OTHER', name: 'Autre pays', flag: '🌍', prefix: '+', operators: ['Tous opérateurs compatibles'] },
];

const OPERATOR_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  MTN: { bg: 'bg-amber-100 dark:bg-amber-950/60', text: 'text-amber-900 dark:text-amber-200', border: 'border-amber-400' },
  'MTN MoMo': { bg: 'bg-amber-100 dark:bg-amber-950/60', text: 'text-amber-900 dark:text-amber-200', border: 'border-amber-400' },
  Moov: { bg: 'bg-blue-100 dark:bg-blue-950/60', text: 'text-blue-900 dark:text-blue-200', border: 'border-blue-400' },
  'Moov Money': { bg: 'bg-blue-100 dark:bg-blue-950/60', text: 'text-blue-900 dark:text-blue-200', border: 'border-blue-400' },
  'Celtiis Cash': { bg: 'bg-emerald-100 dark:bg-emerald-950/60', text: 'text-emerald-900 dark:text-emerald-200', border: 'border-emerald-400' },
  'Orange Money': { bg: 'bg-orange-100 dark:bg-orange-950/60', text: 'text-orange-900 dark:text-orange-200', border: 'border-orange-400' },
  Wave: { bg: 'bg-sky-100 dark:bg-sky-950/60', text: 'text-sky-900 dark:text-sky-200', border: 'border-sky-400' },
  'Free Money': { bg: 'bg-rose-100 dark:bg-rose-950/60', text: 'text-rose-900 dark:text-rose-200', border: 'border-rose-400' },
  'Togocom T-Money': { bg: 'bg-amber-100 dark:bg-amber-950/60', text: 'text-amber-900 dark:text-amber-200', border: 'border-amber-400' },
  'Airtel Money': { bg: 'bg-red-100 dark:bg-red-950/60', text: 'text-red-900 dark:text-red-200', border: 'border-red-400' },
};

export const GeneralPaymentForm: React.FC<GeneralPaymentFormProps> = ({
  organizationId,
  userEmail,
  userName,
  defaultCurrency = 'XOF',
  itemType = 'pack',
  selectedPackId = 'pack_250',
  selectedPlanId,
  selectedInvoice,
  selectedModelCatalogId,
  selectedModelName,
  targetedCredits,
  customAmount,
  customLabel,
  customCredits,
  customDescription,
  packs = [],
  plans = [],
  feexpayInfo,
  paymentReadiness,
  treasury,
  onSuccess,
  onCancel,
  isModal = false,
}) => {
  // Method selection
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('mobile_money');
  const [currency, setCurrency] = useState<'XOF' | 'EUR' | 'USD'>(defaultCurrency);

  // Item selection
  const [currentItemType, setCurrentItemType] = useState<PaymentItemType>(itemType);
  const [packId, setPackId] = useState(selectedPackId);
  const [planId, setPlanId] = useState(selectedPlanId || plans[0]?.id || 'starter');

  useEffect(() => {
    setCurrentItemType(itemType);
  }, [itemType]);

  useEffect(() => {
    if (selectedPackId) setPackId(selectedPackId);
  }, [selectedPackId]);

  useEffect(() => {
    if (selectedPlanId) setPlanId(selectedPlanId);
  }, [selectedPlanId]);

  // Customer contact info
  const [payerName, setPayerName] = useState(userName || '');
  const [payerEmail, setPayerEmail] = useState(userEmail || '');

  // FeexPay Mobile Money specific state
  const [selectedCountryCode, setSelectedCountryCode] = useState('BJ');
  const [selectedOperator, setSelectedOperator] = useState('MTN');
  const [mobileNumber, setMobileNumber] = useState('');

  // FeexPay Card specific state
  const [cardHolderName, setCardHolderName] = useState(userName || '');

  // Bank transfer specific state
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [bankProofFile, setBankProofFile] = useState<File | null>(null);

  // Crypto specific state
  const [cryptoNetwork, setCryptoNetwork] = useState('Polygon USDC');
  const [cryptoTxHash, setCryptoTxHash] = useState('');

  // Processing & Live Status state
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);
  const [feexpayPaymentUrl, setFeexpayPaymentUrl] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'UNKNOWN'>('PENDING');
  const [pollingActive, setPollingActive] = useState(false);

  const countryInfo = useMemo(() => {
    return AFRICAN_COUNTRIES.find((c) => c.code === selectedCountryCode) || AFRICAN_COUNTRIES[0];
  }, [selectedCountryCode]);

  useEffect(() => {
    if (countryInfo.operators.length > 0 && !countryInfo.operators.includes(selectedOperator)) {
      setSelectedOperator(countryInfo.operators[0]);
    }
  }, [countryInfo, selectedOperator]);

  // Compute pricing
  const orderDetails = useMemo(() => {
    if (currentItemType === 'plan') {
      const plan = plans.find((p) => p.id === planId) || plans[0];
      const title = plan ? `Forfait ${plan.name}` : 'Abonnement Plateforme';
      let amount = 0;
      if (currency === 'EUR') amount = Number(plan?.monthlyPriceEur ?? 0);
      else if (currency === 'USD') amount = Number(plan?.monthlyPriceUsd ?? Math.round(Number(plan?.monthlyPriceEur ?? 0) * 1.09));
      else amount = Number(plan?.monthlyPriceXof ?? 0);
      return {
        title,
        description: `Abonnement mensuel · ${plan?.maxAgents || 15} agents IA inclus`,
        credits: plan?.monthlyIncludedCredits ?? 50,
        amount,
        currency,
      };
    }

    if (currentItemType === 'invoice' && selectedInvoice) {
      return {
        title: `Facture ${selectedInvoice.invoiceNumber || selectedInvoice.id}`,
        description: selectedInvoice.description || 'Règlement de facture',
        credits: 0,
        amount: Number(selectedInvoice.totalAmount || selectedInvoice.subtotal || 10),
        currency: (selectedInvoice.currency || currency) as 'XOF' | 'EUR' | 'USD',
      };
    }

    if (currentItemType === 'micro_pass') {
      return {
        title: customLabel || 'Pass Journée Illimité 24h',
        description: customDescription || 'Déblocage complet temporaire des modules & crédits bonus',
        credits: customCredits || 0,
        amount: customAmount ?? (currency === 'XOF' ? 950 : 1.5),
        currency,
      };
    }

    if (currentItemType === 'revenue_hunter_addon') {
      return {
        title: customLabel || 'Agent Chasseur Clients & Veille (Option autonome)',
        description:
          customDescription ||
          'Activation autonome de l’Agent Chasseur de Clients & Veille Concurrentielle (Mobile Money, Carte bancaire, Virement, Crypto)',
        credits: 0,
        amount: customAmount ?? (currency === 'XOF' ? 9500 : currency === 'USD' ? 16 : 15),
        currency,
      };
    }

    if (currentItemType === 'model_credits') {
      const cr = targetedCredits ?? customCredits ?? 15;
      return {
        title: customLabel || `Crédits ciblés · ${selectedModelName || 'Modèle IA'}`,
        description:
          customDescription ||
          `${cr} crédits dédiés uniquement au modèle sélectionné, sans abonnement ni expiration.`,
        credits: cr,
        amount: customAmount ?? (currency === 'XOF' ? 500 : 1),
        currency,
      };
    }

    if (currentItemType === 'custom' && customAmount) {
      return {
        title: customLabel || 'Paiement Personnalisé',
        description: customDescription || 'Prestation ou recharge sur mesure',
        credits: customCredits || 0,
        amount: customAmount,
        currency,
      };
    }

    // Default: Credit pack
    const pack = packs.find((p) => p.id === packId) || packs[0];
    const title = pack?.label || 'Pack de crédits permanents';
    let amount = 22000;
    if (currency === 'EUR') amount = Number(pack?.amountEur || 34);
    else if (currency === 'USD') amount = Math.round(Number(pack?.amountEur || 34) * 1.09);
    else amount = Number(pack?.amountXof || 22000);
    const credits = (pack?.credits || 250) + Number((pack as any)?.bonusCredits || 0);

    return {
      title,
      description: `${credits} crédits permanents (sans expiration)`,
      credits,
      amount,
      currency,
    };
  }, [
    currentItemType,
    planId,
    plans,
    selectedInvoice,
    selectedModelName,
    targetedCredits,
    customAmount,
    customLabel,
    customCredits,
    customDescription,
    packId,
    packs,
    currency,
  ]);

  // Copy helper
  async function handleCopy(text: string, fieldId: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldId);
      setTimeout(() => setCopiedField(null), 2000);
      emitGlobalToast({ type: 'info', title: 'Copié dans le presse-papiers', message: text });
    } catch {
      // ignore
    }
  }

  // Poll FeexPay payment status
  useEffect(() => {
    if (!pollingActive || !activeOrder?.referenceCode) return;
    let cancelled = false;
    let attempts = 0;

    const interval = setInterval(async () => {
      attempts += 1;
      if (attempts > 30 || cancelled) {
        clearInterval(interval);
        setPollingActive(false);
        return;
      }

      try {
        const res = await apiFetch<{
          ok: boolean;
          orderStatus: string;
          feexpayStatus: 'SUCCESSFUL' | 'PENDING' | 'FAILED' | 'UNKNOWN';
          confirmed: boolean;
        }>(`/api/phase711/payments/feexpay-status/${encodeURIComponent(activeOrder.referenceCode)}`, {
          skipConfirm: true,
        });

        if (cancelled) return;

        if (res.feexpayStatus) {
          setLiveStatus(res.feexpayStatus);
        }

        if (res.confirmed || res.feexpayStatus === 'SUCCESSFUL') {
          clearInterval(interval);
          setPollingActive(false);
          setActiveOrder((prev) => (prev ? { ...prev, status: 'confirmed' } : null));
          emitGlobalToast({
            type: 'success',
            title: 'Paiement confirmé par FeexPay !',
            message: `Votre commande ${activeOrder.referenceCode} a été validée avec succès.`,
          });
          if (onSuccess && activeOrder) {
            onSuccess({ ...activeOrder, status: 'confirmed' });
          }
        } else if (res.feexpayStatus === 'FAILED') {
          clearInterval(interval);
          setPollingActive(false);
        }
      } catch {
        // Retry silently
      }
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [pollingActive, activeOrder?.referenceCode, activeOrder, onSuccess]);

  async function handleManualStatusCheck() {
    if (!activeOrder?.referenceCode) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        orderStatus: string;
        feexpayStatus: 'SUCCESSFUL' | 'PENDING' | 'FAILED' | 'UNKNOWN';
        confirmed: boolean;
        message?: string;
      }>(`/api/phase711/payments/feexpay-status/${encodeURIComponent(activeOrder.referenceCode)}`, {
        skipConfirm: true,
      });
      setLiveStatus(res.feexpayStatus || 'PENDING');
      if (res.confirmed || res.feexpayStatus === 'SUCCESSFUL') {
        setActiveOrder((prev) => (prev ? { ...prev, status: 'confirmed' } : null));
        emitGlobalToast({
          type: 'success',
          title: 'Paiement FeexPay validé !',
          message: 'Crédits et forfait immédiatement activés.',
        });
        if (onSuccess && activeOrder) onSuccess({ ...activeOrder, status: 'confirmed' });
      } else {
        emitGlobalToast({
          type: 'info',
          title: 'Statut FeexPay actuel',
          message:
            res.feexpayStatus === 'PENDING'
              ? 'En attente de validation sur votre mobile.'
              : res.message || 'Transaction en cours de traitement.',
        });
      }
    } catch (err: any) {
      emitGlobalToast({
        type: 'warning',
        title: 'Vérification en cours',
        message: err?.message || 'Réessayez dans quelques instants.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const isFeexPay = selectedMethod === 'mobile_money' || selectedMethod === 'card';
    const subRail = selectedMethod === 'card' ? 'card' : 'mobile_money';
    const rail: PaymentRail = isFeexPay
      ? 'feexpay'
      : selectedMethod === 'bank_transfer'
        ? 'bank_transfer'
        : 'crypto';

    let normalizedPhone = mobileNumber.trim();
    if (selectedMethod === 'mobile_money') {
      if (!normalizedPhone) {
        setError('Veuillez saisir votre numéro de téléphone Mobile Money.');
        setBusy(false);
        return;
      }
      if (!normalizedPhone.startsWith('+') && countryInfo.prefix !== '+') {
        normalizedPhone = `${countryInfo.prefix}${normalizedPhone.replace(/^0+/, '')}`;
      }
    }

    try {
      const payload: Record<string, any> = {
        organizationId,
        rail,
        subRail,
        itemType: currentItemType,
        currency: orderDetails.currency,
        customerName: (selectedMethod === 'card' ? cardHolderName : payerName).trim() || userName || 'Client Workforce',
        customerEmail: payerEmail.trim() || userEmail || 'client@workforce.ai',
      };

      if (currentItemType === 'plan') {
        payload.planTier = planId;
      } else if (currentItemType === 'invoice' && selectedInvoice) {
        payload.invoiceId = selectedInvoice.id;
      } else if (currentItemType === 'model_credits') {
        payload.modelCatalogId = selectedModelCatalogId;
        payload.creditsAmount = targetedCredits ?? customCredits ?? orderDetails.credits;
      } else if (currentItemType === 'pack') {
        payload.packId = packId;
      }

      if (selectedMethod === 'mobile_money') {
        payload.phoneNumber = normalizedPhone;
        payload.countryCode = selectedCountryCode;
        payload.operator = selectedOperator;
      }

      if (selectedMethod === 'crypto') {
        payload.cryptoNetwork = cryptoNetwork;
        payload.cryptoTxHash = cryptoTxHash.trim();
      }

      const res = await apiFetch<{
        order: PaymentOrder;
        paymentUrl?: string;
        transactionId?: string;
        isSandbox?: boolean;
        message?: string;
      }>('/api/phase711/payments/create', {
        method: 'POST',
        body: JSON.stringify(payload),
        confirmTitle: `Confirmer le paiement (${orderDetails.amount} ${orderDetails.currency})`,
        confirmDescription: `Règlement via ${
          selectedMethod === 'mobile_money'
            ? `FeexPay Mobile Money (${selectedOperator})`
            : selectedMethod === 'card'
              ? 'FeexPay Carte Bancaire (Visa/Mastercard)'
              : selectedMethod === 'bank_transfer'
                ? 'Virement Bancaire'
                : 'Crypto on-chain'
        }.`,
        successMessage: 'Commande initialisée.',
      });

      setActiveOrder(res.order);
      setFeexpayPaymentUrl(res.paymentUrl || null);

      if (isFeexPay) {
        setLiveStatus('PENDING');
        setPollingActive(true);
        if (selectedMethod === 'card' && res.paymentUrl) {
          const link = document.createElement('a');
          link.href = res.paymentUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
        }
      }

      // If user provided a bank proof immediately
      if (selectedMethod === 'bank_transfer' && bankProofFile && res.order?.id) {
        const fd = new FormData();
        fd.append('organizationId', organizationId);
        fd.append('file', bankProofFile);
        await apiFetch(`/api/phase711/payments/${encodeURIComponent(res.order.id)}/upload-proof`, {
          method: 'POST',
          body: fd,
          skipConfirm: true,
        }).catch(() => undefined);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’initialisation du paiement.');
    } finally {
      setBusy(false);
    }
  }

  const isFeexPayConfigured = Boolean(
    paymentReadiness?.feexpayConfigured || feexpayInfo?.isConfigured,
  );
  const isFeexPaySandbox = Boolean(
    paymentReadiness?.feexpayIsSandbox || feexpayInfo?.isSandbox,
  );

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl ${
        isModal ? 'max-w-4xl w-full' : 'w-full'
      }`}
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>Passerelle Générale de Paiement Sécurisé</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold border border-emerald-300 dark:border-emerald-800">
                Chiffrement 256 bits
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mobile Money & Carte propulsés par FeexPay v2 · Virement bancaire · Crypto on-chain
            </p>
          </div>
        </div>

        {isModal && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Main Grid: 2 columns (Form + Order Summary) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left Column: Payment Form */}
        <div className="lg:col-span-7 p-6 space-y-5">
          {/* Method Selector Tabs */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Choisissez votre mode de paiement
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                {
                  id: 'mobile_money' as const,
                  label: 'Mobile Money',
                  badge: 'FeexPay',
                  badgeColor: 'bg-amber-500 text-slate-950',
                  icon: Smartphone,
                  desc: 'MTN, Moov, Wave, Orange',
                },
                {
                  id: 'card' as const,
                  label: 'Carte Bancaire',
                  badge: 'FeexPay',
                  badgeColor: 'bg-sky-600 text-white',
                  icon: CreditCard,
                  desc: 'Visa, Mastercard',
                },
                {
                  id: 'bank_transfer' as const,
                  label: 'Virement',
                  badge: 'SEPA / UEMOA',
                  badgeColor: 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300',
                  icon: Landmark,
                  desc: 'IBAN & SWIFT',
                },
                {
                  id: 'crypto' as const,
                  label: 'Crypto',
                  badge: 'On-Chain',
                  badgeColor: 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300',
                  icon: Coins,
                  desc: 'USDC, USDT, BTC',
                },
              ].map((m) => {
                const Icon = m.icon;
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMethod(m.id);
                      setError(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition relative flex flex-col justify-between ${
                      active
                        ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30 ring-1 ring-sky-600'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <Icon className={`w-4 h-4 ${active ? 'text-sky-600' : 'text-slate-500'}`} />
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded font-mono ${m.badgeColor}`}>
                        {m.badge}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {m.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {m.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* DYNAMIC METHOD DETAILS */}

          {/* 1. FEEXPAY MOBILE MONEY */}
          {selectedMethod === 'mobile_money' && (
            <div className="p-4 rounded-xl border border-amber-300/80 dark:border-amber-900/50 bg-gradient-to-b from-amber-50/50 via-white to-amber-50/20 dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-950 space-y-4">
              {/* FeexPay Header & Credentials badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 dark:border-amber-900/40 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs shadow-xs">
                    FP
                  </span>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <span>FeexPay Mobile Money</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                        v2 API REST
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bénin · Togo · Côte d’Ivoire · Sénégal · Burkina · Congo · Mali
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                  {isFeexPayConfigured ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold font-mono">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {feexpayInfo?.shopId ? `Shop: ${feexpayInfo.shopId}` : 'Passerelle Active'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Mode initialisation FeexPay
                    </span>
                  )}
                  {isFeexPaySandbox && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 text-[10px] font-mono">
                      Sandbox Test
                    </span>
                  )}
                </div>
              </div>

              {/* Country & Operator selectors */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Pays & Réseau Mobile Money
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {AFRICAN_COUNTRIES.map((c) => {
                      const active = selectedCountryCode === c.code;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setSelectedCountryCode(c.code);
                            setSelectedOperator(c.operators[0]);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-left text-xs font-medium transition flex items-center gap-1.5 ${
                            active
                              ? 'border-amber-500 bg-amber-100/60 dark:bg-amber-950/40 text-slate-900 dark:text-slate-100 font-semibold'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <span className="text-sm">{c.flag}</span>
                          <span className="truncate">{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Operators in country */}
                <div className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
                    Opérateur détecté ({countryInfo.name})
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {countryInfo.operators.map((op) => {
                      const active = selectedOperator === op;
                      const style = OPERATOR_COLORS[op] || {
                        bg: 'bg-slate-100 dark:bg-slate-800',
                        text: 'text-slate-800 dark:text-slate-200',
                        border: 'border-slate-300',
                      };
                      return (
                        <button
                          key={op}
                          type="button"
                          onClick={() => setSelectedOperator(op)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                            active
                              ? `${style.bg} ${style.text} ${style.border} ring-1 ring-amber-500`
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {op}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Phone Number Input */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                    <span>Numéro de téléphone Mobile Money *</span>
                    <span className="text-[10px] text-slate-500 font-mono-tabular">
                      Indicatif : {countryInfo.prefix}
                    </span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 font-mono text-xs font-semibold text-slate-500 select-none">
                      {countryInfo.prefix}
                    </span>
                    <input
                      type="tel"
                      required
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      placeholder="01 97 00 00 00"
                      className="w-full pl-14 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs font-semibold"
                    />
                  </div>
                </div>

                {/* Instructions Box */}
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                    <span>Procédure de validation USSD</span>
                  </div>
                  <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                    Dès que vous cliquerez sur le bouton ci-dessous, une demande d’autorisation apparaîtra sur votre mobile. Vous composerez simplement votre code secret pour valider le paiement sans aucuns frais cachés.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 2. FEEXPAY CARTE BANCAIRE */}
          {selectedMethod === 'card' && (
            <div className="p-4 rounded-xl border border-sky-300/80 dark:border-sky-900/50 bg-gradient-to-b from-sky-50/50 via-white to-sky-50/20 dark:from-sky-950/20 dark:via-slate-900 dark:to-slate-950 space-y-4">
              {/* FeexPay Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/80 dark:border-sky-900/40 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <span>FeexPay Carte Bancaire</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200">
                        PCI-DSS Level 1
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Visa · Mastercard · Cartes Internationales & Régionales UEMOA
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold font-mono">
                    <ShieldCheck className="w-3.5 h-3.5" /> 3D-Secure Actif
                  </span>
                </div>
              </div>

              {/* Realistic Interactive Card Mockup */}
              <div className="relative h-44 rounded-2xl bg-gradient-to-tr from-slate-900 via-sky-950 to-indigo-900 text-white p-5 flex flex-col justify-between shadow-lg overflow-hidden border border-sky-500/30">
                <div className="absolute right-0 top-0 w-48 h-48 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />

                <div className="flex items-center justify-between">
                  <div className="w-9 h-7 rounded-md bg-gradient-to-br from-amber-300 via-yellow-200 to-amber-500 shadow-inner flex items-center justify-center">
                    <div className="w-7 h-5 border border-amber-800/40 rounded-xs" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono tracking-widest text-sky-200 font-bold">
                      FEEXPAY SECURE
                    </span>
                    <span className="text-lg font-bold italic tracking-tighter text-white">
                      VISA / MC
                    </span>
                  </div>
                </div>

                <div className="font-mono text-base tracking-widest text-slate-200 font-semibold">
                  •••• •••• •••• ••••
                </div>

                <div className="flex items-end justify-between text-xs">
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-slate-400">Titulaire</div>
                    <div className="font-semibold uppercase tracking-wide truncate max-w-[200px]">
                      {cardHolderName || payerName || 'NOM DU PORTIFICATEUR'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] uppercase tracking-wider text-slate-400">Sécurité</div>
                    <div className="font-mono text-[11px] text-emerald-300 flex items-center gap-1 justify-end">
                      <Lock className="w-3 h-3" /> 256-bit SSL
                    </div>
                  </div>
                </div>
              </div>

              {/* Cardholder Input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Nom inscrit sur la carte *
                  </label>
                  <input
                    type="text"
                    required
                    value={cardHolderName}
                    onChange={(e) => setCardHolderName(e.target.value)}
                    placeholder="ex : JEAN DUPONT"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Email pour reçu bancaire *
                  </label>
                  <input
                    type="email"
                    required
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="jean.dupont@entreprise.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              {/* FeexPay PCI notice */}
              <div className="p-3 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/50 text-[11px] text-sky-900 dark:text-sky-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Conformément à la norme internationale <strong>PCI-DSS Level 1</strong>, vos coordonnées de carte bancaire (numéro, CVV, expiration) sont chiffrées de bout en bout et saisies sur la passerelle sécurisée FeexPay. Aucune donnée bancaire sensible n’est enregistrée sur nos serveurs.
                </p>
              </div>
            </div>
          )}

          {/* 3. VIREMENT BANCAIRE */}
          {selectedMethod === 'bank_transfer' && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="font-bold flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-sky-600" />
                  <span>Coordonnées bancaires officielles (SEPA / UEMOA)</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">Trésorerie Plateforme</span>
              </div>

              <div className="space-y-2 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Bénéficiaire :</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {treasury?.bankAccountHolder || 'Universal AI Workforce · Groupe Genuis'}
                  </span>
                </div>
                {treasury?.bankName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Banque :</span>
                    <span className="font-semibold">{treasury.bankName}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">IBAN / Compte :</span>
                  <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                    <span>{treasury?.bankIbanMasked || 'FR76 •••• •••• •••• 4291'}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(treasury?.bankIbanMasked || '', 'iban')}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700"
                    >
                      {copiedField === 'iban' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                {treasury?.bankBic && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">BIC / SWIFT :</span>
                    <div className="flex items-center gap-1.5 font-mono font-bold">
                      <span>{treasury.bankBic}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(treasury.bankBic || '', 'bic')}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700"
                      >
                        {copiedField === 'bic' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Upload Proof */}
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Preuve de virement (facultatif mais accélère la validation)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg"
                    onChange={(e) => setBankProofFile(e.target.files?.[0] || null)}
                    className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-sky-50 dark:file:bg-sky-950 file:text-sky-700 dark:file:text-sky-300 file:font-semibold"
                  />
                  {bankProofFile && (
                    <span className="text-[11px] text-emerald-600 font-medium truncate">
                      {bankProofFile.name}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4. CRYPTO ON-CHAIN */}
          {selectedMethod === 'crypto' && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="font-bold flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-purple-600" />
                  <span>Règlement Crypto on-chain vérifié</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">Polygon / Base USDC</span>
              </div>

              <div className="space-y-2 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <label className="text-slate-500 text-[11px]">Réseau blockchain :</label>
                  <select
                    value={cryptoNetwork}
                    onChange={(e) => setCryptoNetwork(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                  >
                    <option value="Polygon USDC">Polygon (USDC) — Frais minimes (~0.01$)</option>
                    <option value="Base USDC">Base (USDC) — Rapide & Économique</option>
                    <option value="Ethereum USDC/USDT">Ethereum (USDC / USDT)</option>
                    <option value="Solana USDC">Solana (USDC)</option>
                    <option value="Bitcoin">Bitcoin (BTC)</option>
                  </select>
                </div>

                <div className="space-y-1 pt-1">
                  <label className="text-slate-500 text-[11px]">Adresse de trésorerie vérifiée :</label>
                  <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[11px] break-all">
                    <span>
                      {treasury?.cryptoAddress || '0x71C...49A2 (En attente d’activation)'}
                    </span>
                    {treasury?.cryptoAddress && (
                      <button
                        type="button"
                        onClick={() => handleCopy(treasury.cryptoAddress || '', 'crypto')}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 shrink-0"
                      >
                        {copiedField === 'crypto' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Hash de transaction on-chain (txHash) *
                  </label>
                  <input
                    type="text"
                    required
                    value={cryptoTxHash}
                    onChange={(e) => setCryptoTxHash(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Action Button */}
          {!activeOrder && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSubmitPayment}
              className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-sky-600 via-sky-700 to-indigo-700 hover:from-sky-500 hover:to-indigo-600 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : selectedMethod === 'mobile_money' ? (
                <Smartphone className="w-4 h-4" />
              ) : selectedMethod === 'card' ? (
                <CreditCard className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>
                {selectedMethod === 'mobile_money'
                  ? `Payer via FeexPay Mobile Money (${orderDetails.amount.toLocaleString()} ${orderDetails.currency})`
                  : selectedMethod === 'card'
                    ? `Payer par Carte via FeexPay (${orderDetails.amount.toLocaleString()} ${orderDetails.currency})`
                    : selectedMethod === 'bank_transfer'
                      ? `Enregistrer le virement (${orderDetails.amount.toLocaleString()} ${orderDetails.currency})`
                      : `Soumettre le txHash (${orderDetails.amount.toLocaleString()} ${orderDetails.currency})`}
              </span>
            </button>
          )}

          {/* Live FeexPay Order Status Block */}
          {activeOrder && (
            <div className="p-4 rounded-xl border border-sky-400/80 bg-sky-50/60 dark:bg-sky-950/40 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                  <Clock className="w-4 h-4 text-sky-600 animate-pulse" />
                  <span>Commande {activeOrder.referenceCode}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                    liveStatus === 'SUCCESSFUL' || activeOrder.status === 'confirmed'
                      ? 'bg-emerald-600 text-white'
                      : liveStatus === 'FAILED'
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {liveStatus === 'SUCCESSFUL' || activeOrder.status === 'confirmed'
                    ? 'Confirmé / Réussi'
                    : liveStatus === 'FAILED'
                      ? 'Échoué'
                      : 'En attente de validation USSD / 3D-Secure'}
                </span>
              </div>

              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeOrder.statusNotes ||
                  'Votre transaction est en cours de traitement sécurisé via FeexPay. Dès validation de votre code PIN, vos crédits seront accordés.'}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {feexpayPaymentUrl && (
                  <a
                    href={feexpayPaymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ouvrir la page sécurisée FeexPay</span>
                  </a>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleManualStatusCheck}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-semibold"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Vérifier le statut en direct</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Order Summary & Currency */}
        <div className="lg:col-span-5 p-6 space-y-5 bg-slate-50/50 dark:bg-slate-950/30">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Récapitulatif de la commande
            </h3>
            {/* Currency Switcher */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-xs font-semibold">
              {(['XOF', 'EUR', 'USD'] as const).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setCurrency(curr)}
                  className={`px-2 py-1 rounded-md transition ${
                    currency === curr
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>

          {/* Item Selector if Pack */}
          {currentItemType === 'pack' && packs.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Formule de crédits permanents
              </label>
              <select
                value={packId}
                onChange={(e) => setPackId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
              >
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                    {(p as any).bonusCredits ? ` (+${(p as any).bonusCredits} bonus)` : ''} —{' '}
                    {currency === 'EUR'
                      ? `${p.amountEur} EUR`
                      : currency === 'USD'
                        ? `${Math.round(p.amountEur * 1.09)} USD`
                        : `${p.amountXof.toLocaleString('fr-FR')} FCFA`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Item Selector if Plan */}
          {currentItemType === 'plan' && plans.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Choix du forfait
              </label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
              >
                {plans.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    Forfait {pl.name} —{' '}
                    {currency === 'EUR'
                      ? `${pl.monthlyPriceEur} EUR/mois`
                      : currency === 'USD'
                        ? `${pl.monthlyPriceUsd ?? Math.round(pl.monthlyPriceEur * 1.09)} USD/mois`
                        : `${pl.monthlyPriceXof.toLocaleString('fr-FR')} FCFA/mois`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Details Card */}
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {orderDetails.title}
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {orderDetails.amount.toLocaleString()} {orderDetails.currency}
              </span>
            </div>

            <p className="text-slate-500 text-[11px] leading-relaxed">
              {orderDetails.description}
            </p>

            {orderDetails.credits > 0 && (
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Crédits accordés :</span>
                <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  +{orderDetails.credits} crédits
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>TVA / Taxes :</span>
              <span className="font-mono">Incluses</span>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-bold text-slate-900 dark:text-slate-100">
              <span>Total à régler :</span>
              <span className="font-mono text-base text-sky-700 dark:text-sky-400">
                {orderDetails.amount.toLocaleString()} {orderDetails.currency}
              </span>
            </div>
          </div>

          {/* Trust Guarantees */}
          <div className="space-y-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Paiement agréé FeexPay certifié PCI-DSS Level 1.</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Attribution instantanée dès confirmation réseau.</span>
            </div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Facture scellée et reçu téléchargeable immédiatement.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
