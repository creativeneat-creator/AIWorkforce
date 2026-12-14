import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Loader2,
  Palette,
  RotateCcw,
  Search,
  Shirt,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type { AgentAvatarCustomization, AvatarRenderMode } from '../shared/types';
import {
  applyAvatarCustomization,
  AVATAR_ATTIRE_OPTIONS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_OUTFIT_PALETTES,
  AVATAR_SKIN_TONES,
  getWorldAvatarDataUrl,
  searchWorldAvatars,
  WORLD_AVATARS_CATALOG,
  type WorldAvatarItem,
} from '../shared/worldAvatarsCatalog';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { useBodyScrollLock } from '../lib/scrollLock';

interface WorldAvatarPickerModalProps {
  open: boolean;
  organizationId?: string;
  selectedAvatarId?: string;
  initialMode?: AvatarRenderMode;
  initialCustomization?: AgentAvatarCustomization;
  initialAgentName?: string;
  custom3dOverrides?: Record<string, string>;
  onSelect: (
    avatar: WorldAvatarItem,
    mode: AvatarRenderMode,
    resolvedUrl: string,
    customization?: AgentAvatarCustomization,
    customAgentName?: string,
  ) => void;
  onClose: () => void;
  title?: string;
}

const CONTINENTS = ['ALL', 'Afrique', 'Europe', 'Amériques', 'Asie', 'Océanie'] as const;

export const WorldAvatarPickerModal: React.FC<WorldAvatarPickerModalProps> = ({
  open,
  organizationId,
  selectedAvatarId,
  initialMode = 'realistic_3d',
  initialCustomization,
  initialAgentName = '',
  custom3dOverrides,
  onSelect,
  onClose,
  title = 'Choisir et personnaliser un avatar (3D Réaliste ou Cartoon · 540 profils)',
}) => {
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState<string>('ALL');
  const [renderMode, setRenderMode] = useState<AvatarRenderMode>(initialMode);
  const [fetchedOverrides, setFetchedOverrides] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState<'catalog' | 'customize'>('catalog');
  const [focusedAvatar, setFocusedAvatar] = useState<WorldAvatarItem>(
    () =>
      WORLD_AVATARS_CATALOG.find((a) => a.id === selectedAvatarId) || WORLD_AVATARS_CATALOG[0],
  );
  const [customization, setCustomization] = useState<AgentAvatarCustomization>(
    initialCustomization || {},
  );
  const [customAgentName, setCustomAgentName] = useState(initialAgentName);
  const [generating3d, setGenerating3d] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const pageSize = 12;

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    setRenderMode(initialMode);
    setCustomization(initialCustomization || {});
    setCustomAgentName(initialAgentName || '');
    setGenError(null);
    setActiveTab('catalog');
    const found = WORLD_AVATARS_CATALOG.find((a) => a.id === selectedAvatarId);
    if (found) setFocusedAvatar(found);
  }, [initialMode, initialCustomization, initialAgentName, selectedAvatarId, open]);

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

  const customizedPreviewItem = useMemo(
    () => applyAvatarCustomization(focusedAvatar, customization),
    [focusedAvatar, customization],
  );

  const previewUrl = useMemo(
    () => getWorldAvatarDataUrl(focusedAvatar, renderMode, effectiveOverrides, customization),
    [focusedAvatar, renderMode, effectiveOverrides, customization],
  );

  const cartoonPreviewUrl = useMemo(
    () => getWorldAvatarDataUrl(focusedAvatar, 'cartoon', effectiveOverrides, customization),
    [focusedAvatar, effectiveOverrides, customization],
  );

  async function handleGenerateCustom3d() {
    setGenerating3d(true);
    setGenError(null);
    try {
      const res = await apiFetch<{ imageUrl: string }>('/api/phase2/avatars/customize-3d', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          avatarId: focusedAvatar.id,
          agentName: customAgentName.trim() || focusedAvatar.name,
          role: focusedAvatar.role,
          countryName: focusedAvatar.countryName,
          skinTone: customizedPreviewItem.skinTone,
          culturalAttire: customizedPreviewItem.culturalAttire,
          hairStyle: customizedPreviewItem.hairStyle,
          hairColor: customizedPreviewItem.hairColor,
          palettePrimary: customizedPreviewItem.palettePrimary,
        }),
      });
      if (res?.imageUrl) {
        setRenderMode('realistic_3d');
        setCustomization((prev) => ({ ...prev, customImageUrl: res.imageUrl }));
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setGenError(
        err?.message || 'Rendu 3D sur-mesure indisponible pour le moment (mode Cartoon actif en direct).',
      );
    } finally {
      setGenerating3d(false);
    }
  }

  function handleConfirmSelection(targetItem: WorldAvatarItem, useCustomization: boolean) {
    const finalCustomization = useCustomization
      ? { ...customization, avatarId: targetItem.id, renderMode }
      : undefined;
    const finalUrl = getWorldAvatarDataUrl(
      targetItem,
      renderMode,
      effectiveOverrides,
      finalCustomization,
    );
    onSelect(
      targetItem,
      renderMode,
      finalUrl,
      finalCustomization,
      customAgentName.trim() || undefined,
    );
    onClose();
  }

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
        className="w-full max-w-5xl max-h-[90vh] my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden studio-enter"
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
                540 profils · Teints de peau, tenues professionnelles & nom d’agent personnalisables
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  activeTab === 'catalog'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Catalogue (540)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('customize')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  activeTab === 'customize'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Shirt className="w-3.5 h-3.5" />
                Teint, Habits & Nom
              </button>
            </div>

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

        {activeTab === 'catalog' ? (
          <>
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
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
                <button
                  type="button"
                  onClick={() => setActiveTab('customize')}
                  className="px-3 py-2 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Shirt className="w-3.5 h-3.5" />
                  Personnaliser teint & habits de l’avatar sélectionné
                </button>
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
                const active = focusedAvatar.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                      active
                        ? 'border-sky-600 ring-2 ring-sky-500/30 bg-sky-50/50 dark:bg-sky-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleConfirmSelection(item, false)}
                      className="text-left space-y-2"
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
                    </button>
                    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span className="truncate">{item.culturalAttire}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFocusedAvatar(item);
                          setCustomization((prev) => ({
                            ...prev,
                            customImageUrl: undefined,
                          }));
                          setActiveTab('customize');
                        }}
                        className="text-sky-700 dark:text-sky-400 font-semibold hover:underline shrink-0"
                      >
                        Habiller
                      </button>
                    </div>
                  </div>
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
          </>
        ) : (
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
            {/* Live Preview Column */}
            <div className="lg:col-span-4 space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3 text-center">
                <div className="flex items-center justify-center gap-4">
                  <div className="space-y-1">
                    <img
                      src={previewUrl}
                      alt={focusedAvatar.name}
                      className="w-24 h-24 rounded-full object-cover mx-auto border-2 border-sky-600 shadow-sm"
                    />
                    <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                      {renderMode === 'realistic_3d' ? 'Aperçu 3D Réaliste' : 'Aperçu Cartoon Direct'}
                    </div>
                  </div>
                  {renderMode === 'realistic_3d' && (
                    <div className="space-y-1">
                      <img
                        src={cartoonPreviewUrl}
                        alt="Aperçu vectoriel"
                        className="w-16 h-16 rounded-full object-cover mx-auto border border-slate-300 dark:border-slate-700"
                      />
                      <div className="text-[10px] text-slate-500">Modèle vectoriel</div>
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {customAgentName.trim() || focusedAvatar.name.replace(/\s*\([A-Z]{2}\)$/, '')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {focusedAvatar.countryName} · {customizedPreviewItem.culturalAttire}
                  </div>
                </div>

                {renderMode === 'realistic_3d' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <button
                      type="button"
                      disabled={generating3d}
                      onClick={handleGenerateCustom3d}
                      className="w-full py-2 px-3 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-sky-100 disabled:opacity-50"
                    >
                      {generating3d ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {generating3d
                        ? 'Création du portrait 3D...'
                        : 'Générer portrait 3D avec ce teint & tenue'}
                    </button>
                    {genError && <p className="text-[11px] text-amber-700 dark:text-amber-400">{genError}</p>}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ou basculez sur « Cartoon » pour un rendu instantané de chaque habit et teint (0 crédit).
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setCustomization({})}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <RotateCcw className="w-3 h-3" /> Réinitialiser teint & tenue d’origine
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-800 dark:text-slate-200">
                  Nom personnalisé de l’agent (modifiable à tout moment)
                </label>
                <input
                  type="text"
                  value={customAgentName}
                  onChange={(e) => setCustomAgentName(e.target.value)}
                  placeholder={focusedAvatar.name.replace(/\s*\([A-Z]{2}\)$/, '')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Customization Controls Column */}
            <div className="lg:col-span-8 space-y-5">
              {/* 1. Teint de peau */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  1. Teint de peau (12 nuances réalistes)
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
                  {AVATAR_SKIN_TONES.map((tone) => {
                    const selected = customizedPreviewItem.skinTone.toLowerCase() === tone.hex.toLowerCase();
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        title={tone.label}
                        onClick={() => {
                          setCustomization((prev) => ({
                            ...prev,
                            skinTone: tone.hex,
                            customImageUrl: undefined,
                          }));
                          if (renderMode === 'realistic_3d') setRenderMode('cartoon');
                        }}
                        className={`h-9 rounded-lg border transition-transform flex items-center justify-center ${
                          selected
                            ? 'ring-2 ring-sky-600 scale-105 border-white dark:border-slate-900'
                            : 'border-slate-300 dark:border-slate-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: tone.hex }}
                      >
                        {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Habits & Tenue professionnelle */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  2. Tenue & habits du métier
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {AVATAR_ATTIRE_OPTIONS.map((opt) => {
                    const active = customizedPreviewItem.attireType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCustomization((prev) => ({
                            ...prev,
                            attireType: opt.id,
                            culturalAttire: opt.culturalAttireLabel,
                            hairStyle: opt.id === 'hijab_pro' ? 'hijab' : prev.hairStyle,
                            customImageUrl: undefined,
                          }));
                          if (renderMode === 'realistic_3d') setRenderMode('cartoon');
                        }}
                        className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200 font-semibold'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Palette couleurs des vêtements */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  3. Couleur des habits
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {AVATAR_OUTFIT_PALETTES.map((pal) => {
                    const active =
                      customizedPreviewItem.palettePrimary.toLowerCase() === pal.primary.toLowerCase();
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => {
                          setCustomization((prev) => ({
                            ...prev,
                            palettePrimary: pal.primary,
                            paletteAccent: pal.accent,
                            customImageUrl: undefined,
                          }));
                          if (renderMode === 'realistic_3d') setRenderMode('cartoon');
                        }}
                        className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-left ${
                          active
                            ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 font-semibold'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-white/50"
                          style={{
                            background: `linear-gradient(135deg, ${pal.primary} 50%, ${pal.accent} 50%)`,
                          }}
                        />
                        <span className="truncate">{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Coiffure & Couleur de cheveux */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-900 dark:text-slate-100">
                    4. Coiffure
                  </label>
                  <select
                    value={customizedPreviewItem.hairStyle}
                    onChange={(e) => {
                      setCustomization((prev) => ({
                        ...prev,
                        hairStyle: e.target.value as AgentAvatarCustomization['hairStyle'],
                        customImageUrl: undefined,
                      }));
                      if (renderMode === 'realistic_3d') setRenderMode('cartoon');
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {AVATAR_HAIR_STYLES.map((hs) => (
                      <option key={hs.id} value={hs.id}>
                        {hs.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-900 dark:text-slate-100">
                    Couleur des cheveux
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {AVATAR_HAIR_COLORS.map((hc) => {
                      const active =
                        customizedPreviewItem.hairColor.toLowerCase() === hc.hex.toLowerCase();
                      return (
                        <button
                          key={hc.id}
                          type="button"
                          title={hc.label}
                          onClick={() => {
                            setCustomization((prev) => ({
                              ...prev,
                              hairColor: hc.hex,
                              customImageUrl: undefined,
                            }));
                            if (renderMode === 'realistic_3d') setRenderMode('cartoon');
                          }}
                          className={`w-8 h-8 rounded-full border transition-transform ${
                            active
                              ? 'ring-2 ring-sky-600 scale-110 border-white dark:border-slate-900'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                          style={{ backgroundColor: hc.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
                >
                  Retour au catalogue
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmSelection(focusedAvatar, true)}
                  className="px-5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-2"
                >
                  <UserCheck className="w-4 h-4" />
                  Appliquer cet avatar personnalisé
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
};
