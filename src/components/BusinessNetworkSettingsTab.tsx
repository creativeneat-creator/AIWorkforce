import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/supabaseClient';
import {
  BUSINESS_NETWORK_CATEGORIES,
  isSafePublicAssetUrl,
  normalizeSlug,
  type BusinessShowcaseItem,
  type DemandUrgency,
  type PublicBusinessProfile,
  type PublicDemandItem,
} from '../shared/businessNetwork';
import type { Organization } from '../shared/types';
import { WhatsAdsStorefrontButton } from './WhatsAdsStorefrontButton';

interface BusinessNetworkSettingsTabProps {
  organization: Organization;
  prefillDemandQuery?: string;
  onOpenProPage?: (slug: string) => void;
  onOpenExplorer?: () => void;
}

export const BusinessNetworkSettingsTab: React.FC<BusinessNetworkSettingsTabProps> = ({
  organization,
  prefillDemandQuery = '',
  onOpenProPage,
  onOpenExplorer,
}) => {
  const [subTab, setSubTab] = useState<'profile' | 'demands'>(prefillDemandQuery ? 'demands' : 'profile');
  const [profile, setProfile] = useState<PublicBusinessProfile | null>(null);
  const [candidates, setCandidates] = useState<BusinessShowcaseItem[]>([]);
  const [demands, setDemands] = useState<PublicDemandItem[]>([]);
  const [demandScope, setDemandScope] = useState<'open' | 'mine'>(prefillDemandQuery ? 'mine' : 'open');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [professionsInput, setProfessionsInput] = useState('');

  // New anonymized demand form
  const [demTitle, setDemTitle] = useState(prefillDemandQuery ? prefillDemandQuery.slice(0, 90) : '');
  const [demDesc, setDemDesc] = useState(prefillDemandQuery || '');
  const [demCity, setDemCity] = useState('');
  const [demBudget, setDemBudget] = useState('');
  const [demCategory, setDemCategory] = useState<string>(BUSINESS_NETWORK_CATEGORIES[0]);
  const [demUrgency, setDemUrgency] = useState<DemandUrgency>('normal');
  const [postingDemand, setPostingDemand] = useState(false);

  // Offer draft per demand
  const [respondingDemandId, setRespondingDemandId] = useState<string | null>(null);
  const [offerMsg, setOfferMsg] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [offerDelay, setOfferDelay] = useState('Sous 24-48h');
  const [sendingOffer, setSendingOffer] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = `?organizationId=${encodeURIComponent(organization.id)}`;
      const [profRes, candRes, demRes] = await Promise.all([
        apiFetch<{ profile: PublicBusinessProfile }>(`/api/network/profile${qs}`),
        apiFetch<{ candidates: BusinessShowcaseItem[] }>(`/api/network/showcase-candidates${qs}`).catch(
          () => ({ candidates: [] }),
        ),
        apiFetch<{ demands: PublicDemandItem[] }>(
          `/api/network/demands${qs}&mine=${demandScope === 'mine' ? 'true' : 'false'}`,
        ),
      ]);
      setProfile(profRes.profile);
      setProfessionsInput((profRes.profile.professions || []).join(', '));
      setCandidates(candRes.candidates || []);
      setDemands(demRes.demands || []);
    } catch (err: any) {
      setError(err?.message || 'Erreur chargement visibilité réseau.');
    } finally {
      setLoading(false);
    }
  }, [organization.id, demandScope]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const professions = professionsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ profile: PublicBusinessProfile }>('/api/network/profile', {
        method: 'PUT',
        body: JSON.stringify({
          organizationId: organization.id,
          profile: {
            ...profile,
            professions,
          },
        }),
      });
      setProfile(res.profile);
      setNotice(
        res.profile.isPublic
          ? `Vitrine publiée sur /pro/${res.profile.slug}`
          : 'Paramètres enregistrés (profil gardé privé).',
      );
    } catch (err: any) {
      setError(err?.message || 'Impossible de sauvegarder la vitrine.');
    } finally {
      setSaving(false);
    }
  }

  function toggleCategory(cat: string) {
    if (!profile) return;
    const exists = profile.categories.includes(cat);
    const next = exists ? profile.categories.filter((c) => c !== cat) : [...profile.categories, cat].slice(0, 5);
    setProfile({ ...profile, categories: next });
  }

  function toggleShowcaseCandidate(item: BusinessShowcaseItem) {
    if (!profile) return;
    const exists = profile.showcaseItems.some((s) => s.id === item.id);
    const next = exists
      ? profile.showcaseItems.filter((s) => s.id !== item.id)
      : [...profile.showcaseItems, item].slice(0, 8);
    setProfile({ ...profile, showcaseItems: next });
  }

  async function handleCreateDemand(e: React.FormEvent) {
    e.preventDefault();
    setPostingDemand(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/network/demands', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: organization.id,
          title: demTitle.trim(),
          description: demDesc.trim(),
          country: organization.country || 'BJ',
          city: demCity.trim(),
          budgetLabel: demBudget.trim() || 'À préciser',
          category: demCategory,
          urgency: demUrgency,
        }),
      });
      setDemTitle('');
      setDemDesc('');
      setDemBudget('');
      setNotice('Demande anonyme publiée. Les entreprises qualifiées peuvent maintenant vous envoyer une offre.');
      setDemandScope('mine');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Impossible de publier la demande.');
    } finally {
      setPostingDemand(false);
    }
  }

  async function handleSendOffer(demandId: string) {
    setSendingOffer(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/network/demands/${encodeURIComponent(demandId)}/respond`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId: organization.id,
          message: offerMsg.trim(),
          estimatedPriceLabel: offerPrice.trim() || undefined,
          estimatedDelay: offerDelay.trim() || undefined,
          generatedByAgent: false,
        }),
      });
      setRespondingDemandId(null);
      setOfferMsg('');
      setOfferPrice('');
      setNotice('Proposition envoyée. Vos coordonnées ne seront partagées qu’en cas d’acceptation.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Envoi impossible.');
    } finally {
      setSendingOffer(false);
    }
  }

  async function handleOfferDecision(demandId: string, offerId: string, status: 'accepted' | 'declined') {
    setError(null);
    try {
      await apiFetch(
        `/api/network/demands/${encodeURIComponent(demandId)}/offers/${encodeURIComponent(offerId)}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId: organization.id, status }),
        },
      );
      setNotice(status === 'accepted' ? 'Offre acceptée. Les coordonnées publiques sont désormais visibles.' : 'Offre refusée.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Action impossible.');
    }
  }

  async function handleCloseDemand(demandId: string, status: 'closed' | 'open') {
    setError(null);
    try {
      await apiFetch(`/api/network/demands/${encodeURIComponent(demandId)}/status`, {
        method: 'POST',
        body: JSON.stringify({ organizationId: organization.id, status }),
      });
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Mise à jour impossible.');
    }
  }

  if (loading && !profile) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        Chargement de la visibilité réseau...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setSubTab('profile')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'profile'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Ma Vitrine Publique
          </button>
          <button
            type="button"
            onClick={() => setSubTab('demands')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'demands'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Bourse de Demandes
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {profile?.isPublic && onOpenProPage && (
            <button
              type="button"
              onClick={() => onOpenProPage(profile.slug)}
              className="font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
            >
              Voir /pro/{profile.slug}
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
          {onOpenExplorer && (
            <button
              type="button"
              onClick={onOpenExplorer}
              className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
            >
              Ouvrir Explorer
            </button>
          )}
        </div>
      </div>

      {notice && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>
      )}
      {error && (
        <p className="text-xs font-medium text-red-700 dark:text-red-400">{error}</p>
      )}

      {subTab === 'profile' && profile && (
        <form onSubmit={handleSaveProfile} className="space-y-6">
          {/* Opt-in master toggle */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rendre mon entreprise visible & ouverte aux demandes
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl">
                Désactivé par défaut. Une fois activé, votre vitrine apparaît dans le Spotlight (Ctrl+K), dans Explorer et devient indexable par Google via /pro/{profile.slug}.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0 select-none">
              <input
                type="checkbox"
                checked={profile.isPublic}
                onChange={(e) => setProfile({ ...profile, isPublic: e.target.checked })}
                className="w-4 h-4 accent-sky-600"
              />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {profile.isPublic ? 'Publique' : 'Privée'}
              </span>
            </label>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Vitrine commerciale WhatsAds (Vitrines Locales)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl">
                Synchronisez cette fiche entreprise avec une vraie Vitrine Locale WhatsAds pour recevoir des clics WhatsApp et des commandes confirmées [WA-XXXX].
              </p>
            </div>
            <WhatsAdsStorefrontButton
              organizationId={organization.id}
              geniisBusinessId={organization.id}
              businessName={profile.displayName || organization.name}
              category={profile.categories?.[0] || organization.sector}
              tagline={profile.headline}
              description={profile.description}
              countryCode={profile.country || organization.country}
              city={profile.city}
              whatsappPhone={profile.publicPhone}
              callPhone={profile.publicPhone}
              coverImageUrl={profile.showcaseItems?.[0]?.imageUrl}
              currency={organization.currency}
              className="shrink-0"
            />
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Nom affiché</span>
              <input
                type="text"
                value={profile.displayName}
                onChange={(e) => setProfile({ ...profile, displayName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Adresse publique (/pro/...)</span>
              <input
                type="text"
                value={profile.slug}
                onChange={(e) => setProfile({ ...profile, slug: normalizeSlug(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </label>

            <label className="space-y-1 md:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Accroche courte</span>
              <input
                type="text"
                value={profile.headline}
                onChange={(e) => setProfile({ ...profile, headline: e.target.value })}
                placeholder="Ex. : Entreprise de peinture, carrelage & rénovation intérieure à Cotonou"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 md:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Présentation</span>
              <textarea
                rows={3}
                value={profile.description}
                onChange={(e) => setProfile({ ...profile, description: e.target.value })}
                placeholder="Décrivez vos spécialités, délais habituels et zones d’intervention..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Ville</span>
              <input
                type="text"
                value={profile.city}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                placeholder="Cotonou, Abidjan, Dakar, Paris..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Fourchette tarifaire indicative</span>
              <input
                type="text"
                value={profile.pricingHint || ''}
                onChange={(e) => setProfile({ ...profile, pricingHint: e.target.value })}
                placeholder="Ex. : À partir de 25 000 FCFA / sur devis"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 md:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Métiers / Mots-clés (séparés par virgule)</span>
              <input
                type="text"
                value={professionsInput}
                onChange={(e) => setProfessionsInput(e.target.value)}
                placeholder="Peintre, Carreleur, Maçon, Menuisier..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Téléphone public (optionnel)</span>
              <input
                type="text"
                value={profile.publicPhone || ''}
                onChange={(e) => setProfile({ ...profile, publicPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">E-mail public (optionnel)</span>
              <input
                type="email"
                value={profile.publicEmail || ''}
                onChange={(e) => setProfile({ ...profile, publicEmail: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            <div className="md:col-span-2 space-y-2 pt-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Catégories (max 5)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BUSINESS_NETWORK_CATEGORIES.map((cat) => {
                  const selected = profile.categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                        selected
                          ? 'bg-slate-900 dark:bg-sky-600 text-white border-transparent font-medium'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3D Showcase picker from real saved projects */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Réalisations 3D à exposer ({profile.showcaseItems.length}/8)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sélectionnez vos vrais projets sauvegardés (BTP, Peinture, Menuiserie, Packaging…) pour alimenter votre vitrine.
              </p>
            </div>
            {candidates.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucun projet 3D sauvegardé pour l’instant dans cette organisation. Enregistrez un projet dans vos studios 3D pour pouvoir l’exposer ici.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {candidates.map((item) => {
                  const selected = profile.showcaseItems.some((s) => s.id === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleShowcaseCandidate(item)}
                      className={`text-left p-3 rounded-lg border transition-colors flex flex-col gap-1.5 ${
                        selected
                          ? 'border-sky-600 bg-sky-50/50 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      {item.imageUrl && isSafePublicAssetUrl(item.imageUrl) && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-24 object-cover rounded-md"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {item.summary}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Enregistrer la vitrine
            </button>
          </div>
        </form>
      )}

      {subTab === 'demands' && (
        <div className="space-y-8">
          {/* Publish an anonymized request */}
          <form
            onSubmit={handleCreateDemand}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Publier une demande anonyme (les pros viennent à vous)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={demTitle}
                onChange={(e) => setDemTitle(e.target.value)}
                placeholder="Titre court (ex. : Carrelage salon 60 m²)"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={demCategory}
                onChange={(e) => setDemCategory(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {BUSINESS_NETWORK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={demCity}
                onChange={(e) => setDemCity(e.target.value)}
                placeholder="Ville (ex. : Cotonou, Abidjan)"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={demBudget}
                  onChange={(e) => setDemBudget(e.target.value)}
                  placeholder="Budget (ex. : 250 000 FCFA)"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <select
                  value={demUrgency}
                  onChange={(e) => setDemUrgency(e.target.value as DemandUrgency)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                  <option value="flexible">Flexible</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={demDesc}
                onChange={(e) => setDemDesc(e.target.value)}
                placeholder="Précisez le besoin, les dimensions, le délai souhaité (ne mettez pas de numéro privé ici)."
                className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={postingDemand}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white font-semibold inline-flex items-center gap-1.5"
              >
                {postingDemand ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Publier en anonyme
              </button>
            </div>
          </form>

          {/* List demands */}
          <div className="space-y-4">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
              <button
                type="button"
                onClick={() => setDemandScope('open')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  demandScope === 'open'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Opportunités ouvertes
              </button>
              <button
                type="button"
                onClick={() => setDemandScope('mine')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  demandScope === 'mine'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Mes demandes & offres reçues
              </button>
            </div>

            {demands.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                {demandScope === 'mine'
                  ? 'Vous n’avez pas encore publié de demande.'
                  : 'Aucune demande ouverte pour l’instant.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                {demands.map((dem) => (
                  <div key={dem.id} className="py-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {dem.title}
                        </h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-1.5">
                          <span>{dem.city ? `${dem.city}, ${dem.country}` : dem.country}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dem.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dem.budgetLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dem.responseCount} offre{dem.responseCount > 1 ? 's' : ''}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dem.status === 'open' ? 'Ouverte' : dem.status === 'matched' ? 'Attribuée' : 'Fermée'}</span>
                        </div>
                      </div>

                      {dem.isMine && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleCloseDemand(dem.id, dem.status === 'open' ? 'closed' : 'open')
                          }
                          className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {dem.status === 'open' ? 'Clôturer' : 'Rouvrir'}
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                      {dem.description}
                    </p>

                    {/* Respond action for other organizations */}
                    {!dem.isMine && dem.status === 'open' && !dem.hasResponded && (
                      respondingDemandId === dem.id ? (
                        <div className="pt-2 space-y-2 max-w-xl text-xs">
                          <textarea
                            rows={2}
                            value={offerMsg}
                            onChange={(e) => setOfferMsg(e.target.value)}
                            placeholder="Votre proposition (approche, disponibilité, garanties)..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={offerPrice}
                              onChange={(e) => setOfferPrice(e.target.value)}
                              placeholder="Prix estimé"
                              className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                            <input
                              type="text"
                              value={offerDelay}
                              onChange={(e) => setOfferDelay(e.target.value)}
                              placeholder="Délai"
                              className="flex-1 min-w-[120px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              disabled={sendingOffer || offerMsg.trim().length < 6}
                              onClick={() => void handleSendOffer(dem.id)}
                              className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              Envoyer
                            </button>
                            <button
                              type="button"
                              onClick={() => setRespondingDemandId(null)}
                              className="px-3 py-1.5 text-slate-500"
                            >
                              Annuler
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRespondingDemandId(dem.id)}
                          className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                        >
                          Envoyer une proposition
                        </button>
                      )
                    )}

                    {!dem.isMine && dem.hasResponded && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">
                        Vous avez déjà envoyé une proposition sur cette demande.
                      </p>
                    )}

                    {/* Offers received for requester */}
                    {dem.isMine && dem.offers && dem.offers.length > 0 && (
                      <div className="pt-2 space-y-2 max-w-2xl">
                        {dem.offers.map((off) => (
                          <div
                            key={off.id}
                            className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {off.providerName}
                                <span className="font-normal text-slate-500 dark:text-slate-400 ml-2">
                                  {off.estimatedPriceLabel} · {off.estimatedDelay}
                                </span>
                              </span>
                              {off.status === 'pending' ? (
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => void handleOfferDecision(dem.id, off.id, 'accepted')}
                                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                                  >
                                    Accepter
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleOfferDecision(dem.id, off.id, 'declined')}
                                    className="text-slate-500 hover:underline"
                                  >
                                    Refuser
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-500">
                                  {off.status === 'accepted' ? 'Acceptée' : 'Refusée'}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-600 dark:text-slate-300">{off.message}</p>
                            {off.contactRevealed && (
                              <div className="pt-1 text-emerald-700 dark:text-emerald-400 flex flex-wrap gap-3">
                                {off.contactRevealed.phone && <span>Tél. : {off.contactRevealed.phone}</span>}
                                {off.contactRevealed.email && <span>E-mail : {off.contactRevealed.email}</span>}
                                {off.contactRevealed.slug && onOpenProPage && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenProPage(off.contactRevealed!.slug!)}
                                    className="underline"
                                  >
                                    Voir /pro/{off.contactRevealed.slug}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
