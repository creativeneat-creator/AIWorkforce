import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Loader2,
  Palette,
  Search,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import type {
  AgentAvatarCustomization,
  AgentRecord,
  AvatarProfile,
  AvatarRenderMode,
  UiMode,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import {
  AVATAR_ATTIRE_OPTIONS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_OUTFIT_PALETTES,
  AVATAR_SKIN_TONES,
  WORLD_AVATARS_CATALOG,
  getWorldAvatarDataUrl,
  searchWorldAvatars,
  type WorldAvatarItem,
} from '../shared/worldAvatarsCatalog';
import imgExecClassic from '../assets/images/avatar_exec_classic_1797192275768.jpg';
import imgCreativeStudio from '../assets/images/avatar_creative_studio_1797192275289.jpg';
import imgGlobalHeritage from '../assets/images/avatar_global_heritage_1797192277674.jpg';
import imgTutorPedagogy from '../assets/images/avatar_tutor_pedagogy_1797192276921.jpg';

interface AvatarStudioProps {
  uiMode: UiMode;
  organizationId: string;
  agents: AgentRecord[];
}

const PRESET_AVATARS = [
  {
    label: 'Direction Classique',
    visualStyle: 'professional' as const,
    palettePrimary: '#0F4C81',
    paletteAccent: '#38BDF8',
    culturalAttire: 'costume-formel',
    voicePersona: 'posé-clair',
    imageUrl: imgExecClassic,
  },
  {
    label: 'Studio Créatif 2D',
    visualStyle: '2D' as const,
    palettePrimary: '#0369A1',
    paletteAccent: '#0EA5E9',
    culturalAttire: 'atelier-creatif',
    voicePersona: 'dynamique',
    imageUrl: imgCreativeStudio,
  },
  {
    label: 'Tenue Traditionnelle Élégante',
    visualStyle: 'stylized' as const,
    palettePrimary: '#1E3A8A',
    paletteAccent: '#F59E0B',
    culturalAttire: 'tenue-traditionnelle-elegante',
    voicePersona: 'chaleureux-structuré',
    imageUrl: imgGlobalHeritage,
  },
  {
    label: 'Pédagogie & Tutorat 3D',
    visualStyle: '3D' as const,
    palettePrimary: '#0F766E',
    paletteAccent: '#2DD4BF',
    culturalAttire: 'foulard-sobre',
    voicePersona: 'patient-pédagogique',
    imageUrl: imgTutorPedagogy,
  },
];

export const AvatarStudioView: React.FC<AvatarStudioProps> = ({
  uiMode,
  organizationId,
  agents,
}) => {
  const [avatars, setAvatars] = useState<AvatarProfile[]>([]);
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [displayName, setDisplayName] = useState('');
  const [visualStyle, setVisualStyle] = useState<AvatarProfile['visualStyle']>('professional');
  const [palettePrimary, setPalettePrimary] = useState('#0F4C81');
  const [paletteAccent, setPaletteAccent] = useState('#38BDF8');
  const [culturalAttire, setCulturalAttire] = useState('professionnel-neutre');
  const [voicePersona, setVoicePersona] = useState('clair-professionnel');
  const [languagesInput, setLanguagesInput] = useState('fr, en');
  const [traitsInput, setTraitsInput] = useState('Rigoureux, Bienveillant');
  const [professionalIdentity, setProfessionalIdentity] = useState('');
  const [skinTone, setSkinTone] = useState('#C68B59');
  const [attireType, setAttireType] =
    useState<NonNullable<AgentAvatarCustomization['attireType']>>('suit');
  const [hairStyle, setHairStyle] =
    useState<NonNullable<AgentAvatarCustomization['hairStyle']>>('short');
  const [hairColor, setHairColor] = useState('#18181B');
  const [selectedBaseAvatar, setSelectedBaseAvatar] = useState<WorldAvatarItem>(
    WORLD_AVATARS_CATALOG[0],
  );
  const [imageUrl, setImageUrl] = useState<string>(imgExecClassic);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // 500+ World Avatars Catalog State (3D Réaliste + Cartoon)
  const [worldSearch, setWorldSearch] = useState('');
  const [selectedContinent, setSelectedContinent] = useState<string>('ALL');
  const [avatarRenderMode, setAvatarRenderMode] = useState<AvatarRenderMode>('realistic_3d');
  const [custom3dOverrides, setCustom3dOverrides] = useState<Record<string, string>>({});
  const [worldPage, setWorldPage] = useState(1);
  const WORLD_PAGE_SIZE = 12;

  const [generatingPhoto3d, setGeneratingPhoto3d] = useState(false);

  const filteredWorldAvatars = searchWorldAvatars({
    query: worldSearch,
    continent: selectedContinent,
  });

  const totalWorldPages = Math.ceil(filteredWorldAvatars.length / WORLD_PAGE_SIZE) || 1;
  const currentWorldAvatars = filteredWorldAvatars.slice(
    (worldPage - 1) * WORLD_PAGE_SIZE,
    worldPage * WORLD_PAGE_SIZE,
  );

  function refreshLiveCartoonUrl(
    overrides?: Partial<AgentAvatarCustomization> & { forceMode?: AvatarRenderMode; forceVisualStyle?: AvatarProfile['visualStyle'] },
  ) {
    const nextCust: AgentAvatarCustomization = {
      skinTone: overrides?.skinTone ?? skinTone,
      attireType: overrides?.attireType ?? attireType,
      hairStyle: overrides?.hairStyle ?? hairStyle,
      hairColor: overrides?.hairColor ?? hairColor,
      palettePrimary: overrides?.palettePrimary ?? palettePrimary,
      paletteAccent: overrides?.paletteAccent ?? paletteAccent,
      culturalAttire: overrides?.culturalAttire ?? culturalAttire,
    };
    const nextStyle = overrides?.forceVisualStyle ?? visualStyle;
    const effectiveMode: AvatarRenderMode =
      overrides?.forceMode ??
      (nextStyle === '2D'
        ? 'cartoon'
        : nextStyle === '3D' || nextStyle === 'professional'
          ? 'realistic_3d'
          : avatarRenderMode);
    const nextUrl = getWorldAvatarDataUrl(
      selectedBaseAvatar,
      effectiveMode,
      custom3dOverrides,
      nextCust,
    );
    setAvatarRenderMode(effectiveMode);
    setVisualStyle(effectiveMode === 'realistic_3d' ? '3D' : '2D');
    setImageUrl(nextUrl);
  }

  async function handleGeneratePhotorealistic3d() {
    setGeneratingPhoto3d(true);
    setSavedMsg(null);
    try {
      const res = await apiFetch<{ imageUrl: string }>('/api/phase2/avatars/customize-3d', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          avatarId: selectedBaseAvatar.id,
          agentName: displayName.trim() || selectedBaseAvatar.name,
          role: professionalIdentity.trim() || selectedBaseAvatar.role,
          countryName: selectedBaseAvatar.countryName,
          skinTone,
          culturalAttire,
          hairStyle,
          hairColor,
          palettePrimary,
        }),
      });
      if (res?.imageUrl) {
        setAvatarRenderMode('realistic_3d');
        setVisualStyle('3D');
        setImageUrl(res.imageUrl);
        setSavedMsg('Portrait 3D photoréaliste généré en studio.');
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setSavedMsg(err?.message || 'Génération photoréaliste indisponible (mode Studio 3D actif).');
    } finally {
      setGeneratingPhoto3d(false);
    }
  }

  function applyWorldAvatar(item: WorldAvatarItem) {
    const rawName = item.name.replace(/\s*\([A-Z]{2}\)$/, '');
    setSelectedBaseAvatar(item);
    setDisplayName(rawName);
    setVisualStyle(avatarRenderMode === 'realistic_3d' ? '3D' : item.visualStyle);
    setPalettePrimary(item.palettePrimary);
    setPaletteAccent(item.paletteAccent);
    setCulturalAttire(item.culturalAttire);
    setSkinTone(item.skinTone);
    setAttireType(item.attireType);
    setHairStyle((item.hairStyle === 'wavy' ? 'curly' : item.hairStyle) as NonNullable<AgentAvatarCustomization['hairStyle']>);
    setHairColor(item.hairColor);
    setVoicePersona(item.voicePersona);
    setLanguagesInput(item.spokenLanguages.join(', '));
    setProfessionalIdentity(item.role);
    const url = getWorldAvatarDataUrl(item, avatarRenderMode, custom3dOverrides);
    setImageUrl(url);
    setSavedMsg(
      `Avatar ${avatarRenderMode === 'realistic_3d' ? '3D réaliste' : 'cartoon'} sélectionné : ${rawName} (${item.countryName} · ${item.role}).`,
    );
  }

  async function loadAvatars() {
    try {
      const [res, lib3d] = await Promise.all([
        apiFetch<{ avatars: AvatarProfile[] }>(
          `/api/phase2/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ overrides?: Record<string, string> }>('/api/phase2/avatars-3d-library').catch(
          () => ({ overrides: {} }),
        ),
      ]);
      setAvatars(res.avatars || []);
      if (lib3d?.overrides) setCustom3dOverrides(lib3d.overrides);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadAvatars();
  }, [organizationId]);

  useEffect(() => {
    if (!agentId && agents[0]) setAgentId(agents[0].id);
  }, [agents, agentId]);

  function applyPreset(preset: (typeof PRESET_AVATARS)[number]) {
    setVisualStyle(preset.visualStyle);
    setPalettePrimary(preset.palettePrimary);
    setPaletteAccent(preset.paletteAccent);
    setCulturalAttire(preset.culturalAttire);
    setVoicePersona(preset.voicePersona);
    setImageUrl(preset.imageUrl);
  }

  async function handleSaveAvatar(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiFetch('/api/phase2/avatars', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: agentId || null,
          displayName: displayName.trim(),
          visualStyle,
          palettePrimary,
          paletteAccent,
          culturalAttire,
          skinTone,
          attireType,
          hairStyle,
          hairColor,
          voicePersona,
          spokenLanguages: languagesInput.split(',').map((s) => s.trim()).filter(Boolean),
          personalityTraits: traitsInput.split(',').map((s) => s.trim()).filter(Boolean),
          professionalIdentity: professionalIdentity.trim(),
          imageUrl: imageUrl.trim() || null,
        }),
      });
      setDisplayName('');
      setSavedMsg('Profil d’avatar enregistré et associé.');
      await loadAvatars();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setSavedMsg(err?.message || 'Erreur lors de l’enregistrement de l’avatar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Personnaliser l’apparence et la voix de vos agents'
            : 'Global Inclusive Avatar Studio'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Bibliothèque mondiale inclusive d’avatars 2D, 3D, professionnels et stylisés. Les attributs culturels ou vestimentaires sont strictement volontaires et n’infèrent jamais d’identité ou de croyance.
        </p>
      </div>

      {/* Presets with real portraits */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PRESET_AVATARS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyPreset(preset)}
            className={`p-4 rounded-xl border text-left space-y-2.5 transition-colors bg-white dark:bg-slate-900 ${
              imageUrl === preset.imageUrl
                ? 'border-sky-600 ring-1 ring-sky-600'
                : 'border-slate-200 dark:border-slate-800 hover:border-sky-600'
            }`}
          >
            <img
              src={preset.imageUrl}
              alt={preset.label}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {preset.label}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Style {preset.visualStyle} · Voix {preset.voicePersona}
            </div>
          </button>
        ))}
      </div>

      {/* 500+ World Avatars Catalog (3D Réaliste & Cartoon) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                Bibliothèque Mondiale : {WORLD_AVATARS_CATALOG.length} Portraits 3D Réalistes + {WORLD_AVATARS_CATALOG.length} Cartoons
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Basculez librement entre les visages humains 3D réalistes et les avatars cartoon illustrés · Inclus sans dépenser vos crédits
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setAvatarRenderMode('realistic_3d')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  avatarRenderMode === 'realistic_3d'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                3D Réaliste ({WORLD_AVATARS_CATALOG.length})
              </button>
              <button
                type="button"
                onClick={() => setAvatarRenderMode('cartoon')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  avatarRenderMode === 'cartoon'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                Cartoon ({WORLD_AVATARS_CATALOG.length})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={worldSearch}
                onChange={(e) => {
                  setWorldSearch(e.target.value);
                  setWorldPage(1);
                }}
                placeholder="Chercher (Bénin, France, BTP...)"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Continents filter tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'ALL', label: 'Tous les continents' },
            { id: 'Afrique', label: 'Afrique' },
            { id: 'Europe', label: 'Europe' },
            { id: 'Amériques', label: 'Amériques' },
            { id: 'Asie', label: 'Asie' },
            { id: 'Océanie', label: 'Océanie' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedContinent(tab.id);
                setWorldPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors font-medium ${
                selectedContinent === tab.id
                  ? 'bg-sky-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <span className="text-xs text-slate-400 dark:text-slate-500 self-center ml-auto font-mono-tabular shrink-0">
            {filteredWorldAvatars.length} avatars ({avatarRenderMode === 'realistic_3d' ? '3D Réaliste' : 'Cartoon'})
          </span>
        </div>

        {/* Avatars Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {currentWorldAvatars.map((item) => {
            const dataUrl = getWorldAvatarDataUrl(item, avatarRenderMode, custom3dOverrides);
            const isSelected = imageUrl === dataUrl;
            return (
              <div
                key={item.id}
                onClick={() => applyWorldAvatar(item)}
                className={`group p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col justify-between items-center ${
                  isSelected
                    ? 'border-sky-600 ring-2 ring-sky-500/30 bg-sky-50/50 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-sky-400 dark:hover:border-sky-700'
                }`}
              >
                <div className="relative mb-2">
                  <img
                    src={dataUrl}
                    alt={item.name}
                    className="w-16 h-16 rounded-full object-cover shadow-sm mx-auto group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="w-full space-y-1">
                  <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
                    {item.name.replace(/\s*\([A-Z]{2}\)$/, '')}
                  </div>
                  <div className="text-[10px] text-sky-700 dark:text-sky-400 font-medium truncate">
                    {item.countryName} · {item.continent}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-tight">
                    {item.role}
                  </div>
                  <div className="text-[9px] text-slate-400 dark:text-slate-500 truncate pt-0.5">
                    {item.culturalAttire}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    applyWorldAvatar(item);
                  }}
                  className={`mt-2.5 w-full py-1 text-[11px] font-medium rounded-lg transition-colors flex items-center justify-center gap-1 ${
                    isSelected
                      ? 'bg-sky-700 text-white font-semibold'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="w-3 h-3" /> Sélectionné
                    </>
                  ) : (
                    'Choisir'
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Pagination bar */}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Affichage de {(worldPage - 1) * WORLD_PAGE_SIZE + 1} à{' '}
            {Math.min(worldPage * WORLD_PAGE_SIZE, filteredWorldAvatars.length)} sur{' '}
            {filteredWorldAvatars.length} avatars
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={worldPage <= 1}
              onClick={() => setWorldPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Précédent
            </button>
            <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
              Page {worldPage} / {totalWorldPages}
            </span>
            <button
              type="button"
              disabled={worldPage >= totalWorldPages}
              onClick={() => setWorldPage((p) => Math.min(totalWorldPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              Suivant <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveAvatar}
          className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Créer ou personnaliser un avatar
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nom d’affichage de l’avatar
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex. : Amara Diallo"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Agent associé
              </label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Bibliothèque d’organisation</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Format visuel
              </label>
              <select
                value={visualStyle}
                onChange={(e) => {
                  const nextStyle = e.target.value as AvatarProfile['visualStyle'];
                  setVisualStyle(nextStyle);
                  if (nextStyle === '2D') {
                    refreshLiveCartoonUrl({ forceMode: 'cartoon', forceVisualStyle: '2D' });
                  } else if (nextStyle === '3D' || nextStyle === 'professional') {
                    refreshLiveCartoonUrl({ forceMode: 'realistic_3d', forceVisualStyle: nextStyle });
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="professional">Portrait professionnel</option>
                <option value="2D">Avatar 2D</option>
                <option value="3D">Avatar 3D</option>
                <option value="stylized">Humain stylisé</option>
                <option value="monogram">Monogramme sobre</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tenue & habits du métier
              </label>
              <select
                value={attireType}
                onChange={(e) => {
                  const nextType = e.target.value as NonNullable<AgentAvatarCustomization['attireType']>;
                  const opt = AVATAR_ATTIRE_OPTIONS.find((a) => a.id === nextType);
                  setAttireType(nextType);
                  const nextCultural = opt?.culturalAttireLabel || culturalAttire;
                  setCulturalAttire(nextCultural);
                  refreshLiveCartoonUrl({ attireType: nextType, culturalAttire: nextCultural });
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {AVATAR_ATTIRE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Coiffure
              </label>
              <select
                value={hairStyle}
                onChange={(e) => {
                  const nextHair = e.target.value as NonNullable<AgentAvatarCustomization['hairStyle']>;
                  setHairStyle(nextHair);
                  refreshLiveCartoonUrl({ hairStyle: nextHair });
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {AVATAR_HAIR_STYLES.map((hs) => (
                  <option key={hs.id} value={hs.id}>
                    {hs.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Teint de peau
              </label>
              <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                {AVATAR_SKIN_TONES.map((tone) => {
                  const active = skinTone.toLowerCase() === tone.hex.toLowerCase();
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      title={tone.label}
                      onClick={() => {
                        setSkinTone(tone.hex);
                        refreshLiveCartoonUrl({ skinTone: tone.hex });
                      }}
                      className={`h-7 rounded-md border flex items-center justify-center ${
                        active ? 'ring-2 ring-sky-600 border-white dark:border-slate-900' : 'border-slate-300 dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: tone.hex }}
                    >
                      {active && <Check className="w-3 h-3 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Couleur des habits
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_OUTFIT_PALETTES.map((pal) => {
                    const active = palettePrimary.toLowerCase() === pal.primary.toLowerCase();
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        title={pal.label}
                        onClick={() => {
                          setPalettePrimary(pal.primary);
                          setPaletteAccent(pal.accent);
                          refreshLiveCartoonUrl({ palettePrimary: pal.primary, paletteAccent: pal.accent });
                        }}
                        className={`px-2 py-1 rounded border text-[11px] inline-flex items-center gap-1.5 ${
                          active ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/30 font-semibold' : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ background: `linear-gradient(135deg, ${pal.primary} 50%, ${pal.accent} 50%)` }}
                        />
                        {pal.label.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Couleur des cheveux
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {AVATAR_HAIR_COLORS.map((hc) => {
                    const active = hairColor.toLowerCase() === hc.hex.toLowerCase();
                    return (
                      <button
                        key={hc.id}
                        type="button"
                        title={hc.label}
                        onClick={() => {
                          setHairColor(hc.hex);
                          refreshLiveCartoonUrl({ hairColor: hc.hex });
                        }}
                        className={`w-6 h-6 rounded-full border ${
                          active ? 'ring-2 ring-sky-600 border-white dark:border-slate-900' : 'border-slate-300 dark:border-slate-700'
                        }`}
                        style={{ backgroundColor: hc.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Voix & tonalité
              </label>
              <input
                type="text"
                value={voicePersona}
                onChange={(e) => setVoicePersona(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Langues parlées
              </label>
              <input
                type="text"
                value={languagesInput}
                onChange={(e) => setLanguagesInput(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Traits de personnalité
              </label>
              <input
                type="text"
                value={traitsInput}
                onChange={(e) => setTraitsInput(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Identité professionnelle
              </label>
              <input
                type="text"
                value={professionalIdentity}
                onChange={(e) => setProfessionalIdentity(e.target.value)}
                placeholder="Ex. : Directrice Conseil Communication"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              URL du portrait / avatar personnalisé (optionnel)
            </label>
            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... ou sélectionnez un modèle ci-dessus"
              className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="text-xs text-emerald-700 dark:text-emerald-400">{savedMsg}</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingPhoto3d}
                onClick={handleGeneratePhotorealistic3d}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {generatingPhoto3d ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {generatingPhoto3d ? 'Synthèse 3D...' : 'Générer portrait photoréaliste (AI)'}
              </button>
              <button
                type="submit"
                disabled={saving || !displayName.trim()}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
              >
                {saving ? 'Enregistrement...' : 'Enregistrer l’avatar'}
              </button>
            </div>
          </div>
        </form>

        {/* Preview + Library */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={displayName || 'Aperçu avatar'}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div
                className="w-20 h-20 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: palettePrimary }}
              >
                <UserCircle2 className="w-10 h-10" />
              </div>
            )}
            <div>
              <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {displayName || 'Aperçu en direct'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {visualStyle} · {culturalAttire} · {voicePersona}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {professionalIdentity || 'Identité professionnelle personnalisable'}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Avatars enregistrés ({avatars.length})
            </h3>
            {avatars.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucun avatar personnalisé enregistré pour l’instant.
              </p>
            ) : (
              <div className="space-y-2.5">
                {avatars.map((av) => (
                  <div
                    key={av.id}
                    className="flex items-center gap-3 text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    {av.imageUrl ? (
                      <img
                        src={av.imageUrl}
                        alt={av.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: av.palettePrimary }}
                      >
                        <UserCircle2 className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {av.displayName}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {av.visualStyle} · {av.culturalAttire} · {av.spokenLanguages.join(', ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
