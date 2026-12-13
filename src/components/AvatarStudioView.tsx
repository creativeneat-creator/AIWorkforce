import React, { useEffect, useState } from 'react';
import { UserCircle2 } from 'lucide-react';
import type { AgentRecord, AvatarProfile, UiMode } from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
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
  const [imageUrl, setImageUrl] = useState<string>(imgExecClassic);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function loadAvatars() {
    try {
      const res = await apiFetch<{ avatars: AvatarProfile[] }>(
        `/api/phase2/state?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setAvatars(res.avatars || []);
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
                onChange={(e) => setVisualStyle(e.target.value as AvatarProfile['visualStyle'])}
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
                Style vestimentaire / culturel (volontaire)
              </label>
              <select
                value={culturalAttire}
                onChange={(e) => setCulturalAttire(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="professionnel-neutre">Professionnel neutre</option>
                <option value="costume-formel">Costume / Tailleur formel</option>
                <option value="tenue-traditionnelle-elegante">Tenue traditionnelle élégante</option>
                <option value="foulard-sobre">Foulard professionnel sobre</option>
                <option value="atelier-creatif">Tenue studio créatif</option>
              </select>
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

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-emerald-700 dark:text-emerald-400">{savedMsg}</span>
            <button
              type="submit"
              disabled={saving || !displayName.trim()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer l’avatar'}
            </button>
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
