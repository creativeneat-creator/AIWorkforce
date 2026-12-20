import React, { useEffect, useMemo, useState } from 'react';
import { CreditCard, Tag, Wallet } from 'lucide-react';
import {
  DEFAULT_STUDIO_PRICING_MATRIX,
  computeEffectiveTierCost,
  convertXofWithMatrix,
  formatStudioCurrency,
  type StudioDomainId,
  type StudioMicroPack,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';
import { apiFetch } from '../lib/supabaseClient';
import { GeneralPaymentModal } from './GeneralPaymentModal';

export interface StudioMicroPacksBarProps {
  organizationId: string;
  domain: StudioDomainId;
  currency?: 'XOF' | 'EUR' | 'USD';
  matrix?: StudioPricingMatrix | null;
  onRefreshWorkspace?: () => Promise<void> | void;
}

export const StudioMicroPacksBar: React.FC<StudioMicroPacksBarProps> = ({
  organizationId,
  domain,
  currency = 'XOF',
  matrix: externalMatrix,
  onRefreshWorkspace,
}) => {
  const [loadedMatrix, setLoadedMatrix] = useState<StudioPricingMatrix>(
    externalMatrix || DEFAULT_STUDIO_PRICING_MATRIX,
  );
  const [activeCurrency, setActiveCurrency] = useState<'XOF' | 'EUR' | 'USD'>(currency);
  const [selectedPack, setSelectedPack] = useState<StudioMicroPack | null>(null);

  useEffect(() => {
    setActiveCurrency(currency);
  }, [currency]);

  useEffect(() => {
    if (externalMatrix) {
      setLoadedMatrix(externalMatrix);
      return;
    }
    let alive = true;
    void apiFetch<{ pricing: StudioPricingMatrix }>('/api/studios/pricing')
      .then((res) => {
        if (alive && res?.pricing) setLoadedMatrix(res.pricing);
      })
      .catch(() => {
        // Keep safe defaults on transient network error
      });
    return () => {
      alive = false;
    };
  }, [externalMatrix]);

  const activeMatrix = externalMatrix || loadedMatrix;
  const studio = activeMatrix.studios[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
  const visiblePacks = useMemo(
    () =>
      activeMatrix.microPacks.filter(
        (p) => p.isActive && (p.domains.length === 0 || p.domains.includes(domain)),
      ),
    [activeMatrix.microPacks, domain],
  );

  const tier1Cost = computeEffectiveTierCost(studio, 'tier1');
  const tier2Cost = computeEffectiveTierCost(studio, 'tier2');
  const hasPromo = studio.promoDiscountPercent > 0;

  return (
    <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Micro-packs Atelier · Carte bancaire & Mobile Money
            </h3>
            {hasPromo && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                <Tag className="w-3 h-3" />
                {studio.promoLabel || `Promo -${studio.promoDiscountPercent}%`}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Visa, Mastercard, MTN MoMo, Moov Money, Celtiis Cash, Wave, Orange Money, Virement & Crypto · tarifs gérés par l’Admin.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 self-start sm:self-auto">
          {(['XOF', 'EUR', 'USD'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setActiveCurrency(cur)}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer ${
                activeCurrency === cur
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {cur === 'XOF' ? 'FCFA' : cur}
            </button>
          ))}
        </div>
      </div>

      {visiblePacks.length === 0 ? (
        <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
          Aucun micro-pack actif pour cet atelier pour le moment. Les outils Palier 0 restent utilisables gratuitement à 0 crédit.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {visiblePacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => setSelectedPack(pack)}
              className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors space-y-1.5 group cursor-pointer"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {pack.label}
                </span>
                <span className="text-xs font-bold font-mono-tabular text-amber-700 dark:text-amber-400 whitespace-nowrap">
                  {formatStudioCurrency(pack.priceXof, activeCurrency, activeMatrix, pack)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                {pack.credits} crédits ·{' '}
                {activeCurrency === 'XOF'
                  ? `~${(pack.priceEur || convertXofWithMatrix(pack.priceXof, 'EUR', activeMatrix)).toFixed(2)} €`
                  : `${Math.round(pack.priceXof).toLocaleString('fr-FR')} FCFA`}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                {pack.highlight}
              </p>
              <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-amber-300 group-hover:underline">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                Payer par Carte ou Mobile Money
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
        <span>
          Palier 0 gratuit (0 cr.) : {studio.tier0Label}.
        </span>
        <span>
          Éco : <strong>{tier1Cost} cr.</strong> · HD/Expert : <strong>{tier2Cost} cr.</strong>
        </span>
      </div>

      <GeneralPaymentModal
        isOpen={Boolean(selectedPack)}
        onClose={() => setSelectedPack(null)}
        organizationId={organizationId}
        defaultCurrency={activeCurrency}
        itemType="custom"
        customAmount={
          selectedPack
            ? activeCurrency === 'EUR' && selectedPack.priceEur > 0
              ? selectedPack.priceEur
              : activeCurrency === 'USD' && selectedPack.priceUsd > 0
                ? selectedPack.priceUsd
                : convertXofWithMatrix(selectedPack.priceXof, activeCurrency, activeMatrix)
            : undefined
        }
        customLabel={selectedPack?.label}
        customCredits={selectedPack?.credits}
        customDescription={
          selectedPack
            ? `${selectedPack.highlight} — Paiement sécurisé par Carte bancaire (Visa, Mastercard), Mobile Money (MTN, Moov, Celtiis, Wave, Orange), Virement ou Crypto.`
            : undefined
        }
        onSuccess={() => {
          setSelectedPack(null);
          if (onRefreshWorkspace) {
            void onRefreshWorkspace();
          }
        }}
      />
    </div>
  );
};
