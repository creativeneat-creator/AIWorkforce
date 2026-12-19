import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  Loader2,
  Palette,
  Scissors,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { DeskDeliverableFile, DeskSmartDelegationInfo } from '../shared/types';

interface SmartDelegationCardProps {
  smartDelegation: DeskSmartDelegationInfo;
  deliverableFiles?: DeskDeliverableFile[];
  busy?: boolean;
  onGenerateHdImage?: () => void;
  onResolveCodeDelegation?: (decision: 'execute_code' | 'theory_only') => void;
  onOpenUpgradeOrCredits?: () => void;
  onOpenFashionAtelier?: (tab?: 'styliste_3d' | 'catalogue_10k' | 'metrage_patron' | 'visagisme' | 'compcard') => void;
}

export const SmartDelegationCard: React.FC<SmartDelegationCardProps> = ({
  smartDelegation,
  deliverableFiles,
  busy = false,
  onGenerateHdImage,
  onResolveCodeDelegation,
  onOpenUpgradeOrCredits,
  onOpenFashionAtelier,
}) => {
  const svgDataUrl = smartDelegation.svgMarkup
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(smartDelegation.svgMarkup)}`
    : null;

  const pngFiles = (deliverableFiles || []).filter(
    (f) => f.format === 'png' || (f.mimeType && f.mimeType.startsWith('image/')),
  );

  const handleDownloadSvg = () => {
    if (!smartDelegation.svgMarkup) return;
    const blob = new Blob([smartDelegation.svgMarkup], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(smartDelegation.title || 'schema-geniis')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 42)}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mt-2.5 space-y-2.5 text-xs">
      {/* Inline Studio PNG Preview (Proposition 1 or upgraded Option B) */}
      {pngFiles.length > 0 && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200">
              <Palette className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Coopération d’équipe · {smartDelegation.delegatedAgentName || 'Studio Graphique IA'}
            </span>
            {typeof smartDelegation.creditCost === 'number' && smartDelegation.creditCost > 0 && (
              <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {smartDelegation.creditCost} crédits
              </span>
            )}
          </div>
          {pngFiles.map((pf) => (
            <div key={pf.id} className="space-y-1.5">
              <img
                src={pf.viewUrl}
                alt={smartDelegation.title || pf.filename}
                className="w-full max-h-72 object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          ))}
        </div>
      )}

      {/* Proposition 2 Option A: Free Sandboxed SVG Vector Diagram */}
      {svgDataUrl && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/60 dark:bg-sky-950/25 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-900 dark:text-sky-200">
              <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              {smartDelegation.isFreePlan
                ? 'Schéma vectoriel SVG (Gratuit · Option A)'
                : 'Schéma vectoriel SVG'}
            </span>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="px-2.5 py-1 rounded-md border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-slate-800 text-sky-800 dark:text-sky-200 font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              Télécharger SVG
            </button>
          </div>
          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
            <img
              src={svgDataUrl}
              alt={smartDelegation.title || 'Schéma vectoriel'}
              className="w-full h-auto max-h-80 object-contain block"
            />
          </div>
        </div>
      )}

      {/* Proposition 2 Option B: Optional HD Upgrade Button */}
      {smartDelegation.hdAvailable && smartDelegation.status !== 'completed' && onGenerateHdImage && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-800 dark:text-slate-200 font-medium">
              Besoin d’un rendu photoréaliste HD par le Studio Graphique IA ?
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={onGenerateHdImage}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-sky-700 to-indigo-700 hover:from-sky-800 hover:to-indigo-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Palette className="w-3.5 h-3.5" />
              )}
              Générer l’image HD photoréaliste · {smartDelegation.creditCost ?? 2} crédits
            </button>
          </div>
          {smartDelegation.insufficientCreditsNotice && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-amber-900 dark:text-amber-200">
              <span>{smartDelegation.insufficientCreditsNotice}</span>
              {onOpenUpgradeOrCredits && (
                <button
                  type="button"
                  onClick={onOpenUpgradeOrCredits}
                  className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Zap className="w-3 h-3" />
                  Pass 24h / Crédits
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Proposition 3: Just-In-Time Consent for Complex Code Execution */}
      {smartDelegation.kind === 'code_execution' && smartDelegation.status === 'proposal' && onResolveCodeDelegation && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200">
            <Code2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Validation préalable · {smartDelegation.delegatedAgentName || 'Pôle Ingénierie IA'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onResolveCodeDelegation('execute_code')}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Oui, exécuter ({smartDelegation.creditCost ?? 1} crédit)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onResolveCodeDelegation('theory_only')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-800 dark:text-slate-100 font-semibold inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              M’expliquer seulement le principe théorique (Gratuit)
            </button>
          </div>
          {smartDelegation.insufficientCreditsNotice && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-amber-900 dark:text-amber-200">
              <span>{smartDelegation.insufficientCreditsNotice}</span>
              {onOpenUpgradeOrCredits && (
                <button
                  type="button"
                  onClick={onOpenUpgradeOrCredits}
                  className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Zap className="w-3 h-3" />
                  Recharger crédits
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Completed Code Delegation Badge */}
      {smartDelegation.kind === 'code_execution' && smartDelegation.status === 'completed' && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {smartDelegation.theoryOnlyChosen
            ? 'Explication théorique choisie · 0 crédit supplémentaire'
            : `Exécuté par ${smartDelegation.delegatedAgentName || 'Pôle Ingénierie IA'} · ${smartDelegation.creditCost ?? 1} crédit`}
        </div>
      )}
      {/* Direct shortcut to 3D Fashion & Beauty Atelier */}
      {smartDelegation.openFashionAtelier && onOpenFashionAtelier && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-800 dark:text-slate-200 font-medium">
            Manipulez votre pagne en 3D à 360°, calculez le métrage (0 cr.) ou exportez le patron SVG.
          </span>
          <button
            type="button"
            onClick={() => onOpenFashionAtelier(smartDelegation.fashionAtelierTab || 'styliste_3d')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Scissors className="w-3.5 h-3.5" />
            Ouvrir Atelier Mode 3D & Pagne
          </button>
        </div>
      )}
    </div>
  );
};
