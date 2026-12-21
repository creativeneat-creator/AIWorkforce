import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ModernDoubleRowRailProps {
  children: React.ReactNode;
  itemCount: number;
  columnWidthClass?: string;
  ariaLabel?: string;
  hintText?: string;
}

export const ModernDoubleRowRail: React.FC<ModernDoubleRowRailProps> = ({
  children,
  itemCount,
  columnWidthClass = 'auto-cols-[240px] sm:auto-cols-[310px] lg:auto-cols-[340px]',
  ariaLabel = 'Carrousel horizontal à deux lignes',
  hintText = 'Glissez horizontalement ou utilisez les flèches',
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const syncScrollMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(maxScroll - el.scrollLeft > 8);
    setScrollProgress(maxScroll > 0 ? Math.min(100, Math.round((el.scrollLeft / maxScroll) * 100)) : 100);
  }, []);

  useEffect(() => {
    syncScrollMetrics();
    const el = scrollRef.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncScrollMetrics) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', syncScrollMetrics);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', syncScrollMetrics);
    };
  }, [itemCount, syncScrollMetrics]);

  const scrollByStep = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction === 'right' ? step : -step,
      behavior: 'smooth',
    });
  };

  const handleTrackJump = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    el.scrollTo({ left: Math.round(maxScroll * ratio), behavior: 'smooth' });
  };

  const rowsClass = itemCount > 0 && itemCount <= 2 ? 'grid-rows-1' : 'grid-rows-2';

  return (
    <div className="relative group/rail space-y-2.5 sm:space-y-3" aria-label={ariaLabel}>
      <div className="relative">
        {/* Left fade + arrow */}
        {canScrollLeft && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-7 sm:w-10 bg-gradient-to-r from-white/95 dark:from-slate-900/95 to-transparent z-10 rounded-l-xl"
            />
            <button
              type="button"
              onClick={() => scrollByStep('left')}
              aria-label="Défiler vers la gauche"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-md hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 transition-all absolute left-2 top-1/2 -translate-y-1/2 z-20 backdrop-blur-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Right fade + arrow */}
        {canScrollRight && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-7 sm:w-10 bg-gradient-to-l from-white/95 dark:from-slate-900/95 to-transparent z-10 rounded-r-xl"
            />
            <button
              type="button"
              onClick={() => scrollByStep('right')}
              aria-label="Défiler vers la droite"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-md hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 transition-all absolute right-2 top-1/2 -translate-y-1/2 z-20 backdrop-blur-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* 2-Row Horizontal Grid */}
        <div
          ref={scrollRef}
          onScroll={syncScrollMetrics}
          className={`grid ${rowsClass} grid-flow-col ${columnWidthClass} gap-2.5 sm:gap-3.5 overflow-x-auto pb-2 px-0.5 snap-x snap-proximity scroll-smooth no-scrollbar sm:thin-h-scrollbar`}
        >
          {children}
        </div>
      </div>

      {/* Modern interactive scroll bar + manual controls */}
      {(canScrollLeft || canScrollRight) && (
        <div className="flex items-center justify-between gap-3 sm:gap-4 pt-0.5">
          <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-sky-500" />
            <span>{hintText}</span>
          </div>

          <div
            role="slider"
            aria-label="Position du défilement horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={scrollProgress}
            tabIndex={0}
            onClick={handleTrackJump}
            className="flex-1 max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 cursor-pointer overflow-hidden relative"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-150"
              style={{ width: `${Math.max(14, scrollProgress)}%` }}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!canScrollLeft}
              onClick={() => scrollByStep('left')}
              aria-label="Page précédente"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canScrollRight}
              onClick={() => scrollByStep('right')}
              aria-label="Page suivante"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
