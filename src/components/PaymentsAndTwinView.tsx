import React, { useEffect, useState } from 'react';
import {
  Activity,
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
} from 'lucide-react';
import type {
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

interface PaymentsAndTwinProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  organizationId: string;
  wallet: CreditWallet;
  isPlatformAdmin?: boolean;
  onRefreshWorkspace: () => Promise<void>;
}

interface CreditPackSpec {
  id: string;
  label: string;
  credits: number;
  bonusCredits?: number;
  amountXof: number;
  amountEur: number;
  badge?: string;
}

interface Phase711PayTwinPayload {
  paymentOrders: PaymentOrder[];
  paymentReadiness: PaymentGatewayReadiness;
  treasury: {
    bankAccountHolder: string | null;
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
  wallet,
  isPlatformAdmin = false,
  onRefreshWorkspace,
}) => {
  const [tab, setTab] = useState<'payments' | 'plans' | 'twin'>('payments');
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

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
            { id: 'payments' as const, label: 'Paiements & Crédits' },
            { id: 'plans' as const, label: 'Abonnements' },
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreatePayment}
              className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Acheter des crédits permanents
                </h2>
                <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                  Solde : {(wallet.purchasedCredits + wallet.monthlyIncludedCredits).toFixed(1)}
                </span>
              </div>

              <select
                value={packId}
                onChange={(e) => setPackId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {data.packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                    {p.bonusCredits && p.bonusCredits > 0 ? ` (+${p.bonusCredits} bonus)` : ''} —{' '}
                    {currency === 'EUR' ? `${p.amountEur} EUR` : `${p.amountXof} XOF`}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={rail}
                  onChange={(e) => setRail(e.target.value as PaymentRail)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="feexpay">FeexPay (Mobile Money / Carte)</option>
                  <option value="bank_transfer">Virement bancaire</option>
                  <option value="crypto">Crypto on-chain</option>
                </select>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'XOF' | 'EUR')}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="XOF">XOF (FCFA)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>

              {rail === 'bank_transfer' && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300">
                  {data.treasury.bankIbanMasked ? (
                    <>
                      <div>Titulaire : {data.treasury.bankAccountHolder || 'Trésorerie'}</div>
                      <div className="font-mono-tabular">IBAN : {data.treasury.bankIbanMasked}</div>
                    </>
                  ) : (
                    <span>Les coordonnées bancaires de facturation sont en cours d’activation par l’administration.</span>
                  )}
                </div>
              )}

              {rail === 'crypto' && (
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300">
                    {data.treasury.cryptoAddress ? (
                      <>
                        <div>Réseau : {data.treasury.cryptoNetwork}</div>
                        <div className="font-mono-tabular break-all">{data.treasury.cryptoAddress}</div>
                      </>
                    ) : (
                      <span>L’adresse de trésorerie vérifiée sera affichée après activation administrateur.</span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={cryptoNetwork}
                    onChange={(e) => setCryptoNetwork(e.target.value)}
                    placeholder="Réseau (Polygon USDC, Base, BTC...)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={cryptoTxHash}
                    onChange={(e) => setCryptoTxHash(e.target.value)}
                    placeholder="Hash de transaction on-chain (0x...)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
              >
                Créer l’ordre de paiement
              </button>
            </form>

            <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {plans.map((p) => {
            const adminMeta = p as PlanTierSpec & { badge?: string; isPopular?: boolean };
            return (
              <div
                key={p.id}
                className={`p-5 rounded-xl border bg-white dark:bg-slate-900 flex flex-col justify-between space-y-4 ${
                  adminMeta.isPopular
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
                      {(adminMeta.badge || adminMeta.isPopular) && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 shrink-0">
                          {adminMeta.badge || 'Populaire'}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
                      {p.monthlyIncludedCredits} cr./mois
                    </span>
                  </div>
                  <div className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                    {formatCurrencyAmount(p.monthlyPriceEur, globalCurrency, language, p.monthlyPriceXof)}
                    <span className="text-xs font-normal text-slate-500"> / mois</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pt-2">
                    {p.highlights.map((h) => (
                      <li key={h}>• {h}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleUpgradePlan(p.id)}
                  className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
                >
                  Activer le forfait {p.name}
                </button>
              </div>
            );
          })}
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
    </div>
  );
};
