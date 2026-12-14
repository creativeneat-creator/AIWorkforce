import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Globe2, Palette, Search, Sparkles, X } from 'lucide-react';
import type { AvatarRenderMode } from '../shared/types';
import {
  getWorldAvatarDataUrl,
  searchWorldAvatars,
  WORLD_AVATARS_CATALOG,
  type WorldAvatarItem,
} from '../shared/worldAvatarsCatalog';
import { apiFetch } from '../lib/supabaseClient';

interface WorldAvatarPickerModalProps {
  open: boolean;
  selectedAvatarId?: string;
  initialMode?: AvatarRenderMode;
  custom3dOverrides?: Record<string, string>;
  onSelect: (avatar: WorldAvatarItem, mode: AvatarRenderMode, resolvedUrl: string) => void;
  onClose: () => void;
  title?: string;
}

const CONTINENTS = ['ALL', 'Afrique', 'Europe', 'Amériques', 'Asie', 'Océanie'] as const;

export const WorldAvatarPickerModal: React.FC<WorldAvatarPickerModalProps> = ({
  open,
  selectedAvatarId,
  initialMode = 'realistic_3d',
  custom3dOverrides,
  onSelect,
  onClose,
  title = 'Choisir un avatar (3D Réaliste ou Cartoon · 540 profils)',
}) => {
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState<string>('ALL');
  const [renderMode, setRenderMode] = useState<AvatarRenderMode>(initialMode);
  const [fetchedOverrides, setFetchedOverrides] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    setRenderMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open || custom3dOverrides) return;
    let active = true;
    apiFetch<{ overrides?: Record<string, string> }>('/api/phase2/avatars-3d-library')
      .then((res) => {
        if (active && res?.overrides) setFetchedOverrides(res.overrides);
      })
      .catch(() => {
        // fallback cleanly to bundled 3D portraits
      });
    return () => {
      active = false;
    };
  }, [open, custom3dOverrides]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const effectiveOverrides = custom3dOverrides || fetchedOverrides;

  const matches = useMemo(
    () => searchWorldAvatars({ query, continent }),
    [query, continent],
  );

  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = matches.slice((safePage - 1) * pageSize, safePage * pageSize);

  if (!open) return null;

  const modalElement = (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden studio-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Globe2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {WORLD_AVATARS_CATALOG.length} portraits 3D réalistes + {WORLD_AVATARS_CATALOG.length} cartoons · Inclus (0 crédit)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setRenderMode('realistic_3d')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  renderMode === 'realistic_3d'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                3D Réaliste
              </button>
              <button
                type="button"
                onClick={() => setRenderMode('cartoon')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  renderMode === 'cartoon'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                Cartoon
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la sélection d'avatar"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher par pays, prénom, tenue ou métier (Bénin, France, Japon, BTP, Répétiteur...)"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {CONTINENTS.map((c) => {
                const active = continent === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setContinent(c);
                      setPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                      active
                        ? 'bg-sky-700 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {c === 'ALL' ? 'Tous continents' : c}
                  </button>
                );
              })}
            </div>
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              {matches.length} profils · {renderMode === 'realistic_3d' ? '3D Réaliste' : 'Cartoon'}
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {slice.map((item) => {
            const img = getWorldAvatarDataUrl(item, renderMode, effectiveOverrides);
            const active = selectedAvatarId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item, renderMode, img);
                  onClose();
                }}
                className={`text-left p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                  active
                    ? 'border-sky-600 ring-2 ring-sky-500/30 bg-sky-50/50 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={img}
                    alt={item.name}
                    className="w-12 h-12 rounded-full shrink-0 object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.name.replace(/\s*\([A-Z]{2}\)$/, '')}
                    </div>
                    <div className="text-[11px] text-sky-700 dark:text-sky-400 truncate">
                      {item.countryName} · {item.countryCode}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                  {item.role}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="truncate">{item.culturalAttire}</span>
                  {active && <Check className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono-tabular">
            Page {safePage} / {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Précédent
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
            >
              Suivant <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
};

