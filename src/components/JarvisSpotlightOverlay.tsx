import React, { useEffect, useState } from 'react';
import { ChevronRight, Sparkles, X } from 'lucide-react';
import type { NavSectionId } from '../shared/types';

export interface JarvisSpotlightStep {
  selector: string;
  title: string;
  instruction: string;
  section?: NavSectionId;
}

interface JarvisSpotlightOverlayProps {
  steps: JarvisSpotlightStep[];
  activeIndex: number;
  onNext: () => void;
  onClose: () => void;
  onNavigate?: (section: NavSectionId) => void;
}

export const JarvisSpotlightOverlay: React.FC<JarvisSpotlightOverlayProps> = ({
  steps,
  activeIndex,
  onNext,
  onClose,
  onNavigate,
}) => {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const currentStep = steps[activeIndex];

  useEffect(() => {
    if (!currentStep) {
      setRect(null);
      return;
    }

    if (currentStep.section && onNavigate) {
      onNavigate(currentStep.section);
    }

    let cancelled = false;
    const locate = () => {
      if (cancelled) return;
      const el = document.querySelector(currentStep.selector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        setRect(el.getBoundingClientRect());
      } else {
        setRect(null);
      }
    };

    const t1 = window.setTimeout(locate, 140);
    const t2 = window.setTimeout(locate, 420);
    window.addEventListener('resize', locate);
    window.addEventListener('scroll', locate, true);

    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', locate);
      window.removeEventListener('scroll', locate, true);
    };
  }, [currentStep, activeIndex]);

  if (!currentStep) return null;

  const isLast = activeIndex >= steps.length - 1;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const cardWidth = Math.min(340, vw - 32);
  let cardTop = 96;
  let cardLeft = Math.max(16, (vw - cardWidth) / 2);

  if (rect) {
    const spaceBelow = vh - rect.bottom;
    cardTop =
      spaceBelow >= 190
        ? Math.min(vh - 180, rect.bottom + 14)
        : Math.max(16, rect.top - 178);
    cardLeft = Math.max(16, Math.min(vw - cardWidth - 16, rect.left));
  }

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-auto"
      role="dialog"
      aria-label="Guide visuel interactif Jarvis"
    >
      <div
        className="absolute inset-0 bg-slate-950/55 transition-opacity"
        onClick={onClose}
      />

      {rect && (
        <div
          className="fixed rounded-xl ring-4 ring-sky-400/90 bg-transparent shadow-2xl pointer-events-none transition-all duration-200"
          style={{
            top: Math.max(4, rect.top - 4),
            left: Math.max(4, rect.left - 4),
            width: Math.max(24, rect.width + 8),
            height: Math.max(24, rect.height + 8),
          }}
        />
      )}

      <div
        className="fixed rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl p-4 space-y-3"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400 tabular-nums">
                Repère guidé {activeIndex + 1} / {steps.length}
              </div>
              <h4 className="text-sm font-bold truncate">{currentStep.title}</h4>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le guide"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {currentStep.instruction}
        </p>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            Ignorer
          </button>
          <button
            type="button"
            onClick={isLast ? onClose : onNext}
            className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <span>{isLast ? 'Terminer' : 'Étape suivante'}</span>
            {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
