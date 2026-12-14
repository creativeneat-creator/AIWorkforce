import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  ByomProvider,
  ByomProviderConfig,
  PaymentOrder,
  SharedWorkforceResource,
  SupportTicket,
  UiMode,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
import { AdminSecurityConsole } from './AdminSecurityConsole';

// ==================== 1. BYOM VIEW (EXTERNAL ONLY — NO GEMINI KEY UI) ====================

export const BYOMView: React.FC<{ uiMode: UiMode; organizationId: string }> = ({
  uiMode,
  organizationId,
}) => {
  const [configs, setConfigs] = useState<ByomProviderConfig[]>([]);
  const [provider, setProvider] = useState<ByomProvider>('openai');
  const [label, setLabel] = useState('');
  const [modelName, setModelName] = useState('gpt-4o-mini');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadConfigs() {
    try {
      const res = await apiFetch<{ configs: ByomProviderConfig[] }>(
        `/api/phase711/byom?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setConfigs(res.configs || []);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadConfigs();
  }, [organizationId]);

  function handleProviderChange(next: ByomProvider) {
    setProvider(next);
    if (next === 'openai') setModelName('gpt-4o-mini');
    else if (next === 'anthropic') setModelName('claude-3-5-sonnet-latest');
    else if (next === 'mistral') setModelName('mistral-large-latest');
    else setModelName('llama3.1:8b');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !modelName.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase711/byom', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          provider,
          label: label.trim(),
          modelName: modelName.trim(),
          endpointUrl: endpointUrl.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          isDefault,
        }),
      });
      setLabel('');
      setApiKey('');
      setNotice('Modèle externe chiffré et enregistré avec succès.');
      await loadConfigs();
    } catch (err: any) {
      setError(err?.message || 'Erreur configuration fournisseur externe.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTest(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; details: string }>(`/api/phase711/byom/${id}/test`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      if (res.ok) setNotice(res.details);
      else setError(res.details);
      await loadConfigs();
    } catch (err: any) {
      setError(err?.message || 'Test échoué.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Connecter vos modèles IA externes'
            : 'Routeur IA Externe · OpenAI, Anthropic, Mistral & Serveurs privés'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Branchez vos propres accès OpenAI, Anthropic, Mistral ou serveurs privés compatibles. Vos clés sont chiffrées côté serveur et le moteur principal reste disponible à tout moment.
        </p>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h2 className="text-sm font-semibold">Ajouter un fournisseur externe</h2>
          </div>

          <select
            value={provider}
            onChange={(e) => handleProviderChange(e.target.value as ByomProvider)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="openai">OpenAI (API officielle)</option>
            <option value="anthropic">Anthropic (Claude)</option>
            <option value="mistral">Mistral AI</option>
            <option value="ollama_compatible">Ollama / Endpoint compatible OpenAI</option>
          </select>

          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nom de la connexion (ex. : OpenAI Production)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Identifiant du modèle"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
          />
          {provider === 'ollama_compatible' && (
            <input
              type="url"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder="https://mon-endpoint-ollama.example.com/v1/chat/completions"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          )}
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Clé API du fournisseur externe"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            Définir comme modèle externe prioritaire pour l’organisation
          </label>

          <button
            type="submit"
            disabled={busy || !label.trim() || !modelName.trim()}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold"
          >
            Enregistrer dans le coffre chiffré
          </button>
        </form>

        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h3 className="text-sm font-semibold">Fournisseurs configurés ({configs.length})</h3>
          {configs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aucun fournisseur externe configuré. Le moteur intégré gère actuellement toutes vos missions.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {configs.map((cfg) => (
                <div key={cfg.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      {cfg.label} · {cfg.provider}
                      {cfg.isDefault && <span className="text-sky-700 dark:text-sky-400">(Par défaut)</span>}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                      Modèle : {cfg.modelName} · Clé : {cfg.keyMasked || 'Non fournie'} · Statut : {cfg.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTest(cfg.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                  >
                    Tester en direct
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==================== 2. ADMIN BACK-OFFICE VIEW ====================

export const AdminBackOfficeView: React.FC<{
  organizationId: string;
  onRefreshWorkspace: () => Promise<void>;
}> = ({ organizationId, onRefreshWorkspace }) => {
  const [data, setData] = useState<{
    pendingResources: SharedWorkforceResource[];
    pendingPayments: PaymentOrder[];
    tickets: SupportTicket[];
  }>({ pendingResources: [], pendingPayments: [], tickets: [] });
  const [replyByTicket, setReplyByTicket] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Admin-only 3D avatar library generator state (0 user credits)
  const [avatar3dStats, setAvatar3dStats] = useState<{ generatedCount: number; totalCount: number }>({
    generatedCount: 0,
    totalCount: 540,
  });
  const [avatarContinent, setAvatarContinent] = useState<string>('ALL');
  const [avatarBatchCount, setAvatarBatchCount] = useState<number>(3);
  const [generating3dBatch, setGenerating3dBatch] = useState(false);
  const [newlyGenerated3d, setNewlyGenerated3d] = useState<
    { avatarId: string; name: string; imageUrl: string }[]
  >([]);

  async function loadAvatar3dStats() {
    try {
      const res = await apiFetch<{ generatedCount: number; totalCount: number }>(
        '/api/phase2/avatars-3d-library',
      );
      setAvatar3dStats({
        generatedCount: res.generatedCount || 0,
        totalCount: res.totalCount || 540,
      });
    } catch {
      // non-blocking
    }
  }

  async function loadOverview() {
    setError(null);
    try {
      const res = await apiFetch<{
        pendingResources: SharedWorkforceResource[];
        pendingPayments: PaymentOrder[];
        tickets: SupportTicket[];
      }>(`/api/phase711/admin/overview?organizationId=${encodeURIComponent(organizationId)}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Accès réservé aux administrateurs.');
    }
  }

  useEffect(() => {
    loadOverview();
    loadAvatar3dStats();
  }, [organizationId]);

  async function handleGenerate3dAvatarsBatch() {
    setGenerating3dBatch(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        newlyGenerated: { avatarId: string; name: string; imageUrl: string }[];
        generatedCount: number;
        totalCount: number;
        message: string;
      }>('/api/phase2/admin/generate-3d-avatars-batch', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          continent: avatarContinent,
          count: avatarBatchCount,
        }),
      });
      setAvatar3dStats({
        generatedCount: res.generatedCount || 0,
        totalCount: res.totalCount || 540,
      });
      if (Array.isArray(res.newlyGenerated) && res.newlyGenerated.length > 0) {
        setNewlyGenerated3d((prev) => [...res.newlyGenerated, ...prev].slice(0, 12));
      }
      setNotice(res.message);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la génération du lot de portraits 3D.');
    } finally {
      setGenerating3dBatch(false);
    }
  }

  async function handleModerate(id: string, decision: 'approved' | 'rejected') {
    setBusy(true);
    try {
      await apiFetch(`/api/phase711/network/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      setNotice(`Ressource ${decision === 'approved' ? 'approuvée' : 'refusée'}.`);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Erreur modération.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmPayment(id: string) {
    setBusy(true);
    try {
      await apiFetch(`/api/phase711/payments/${id}/confirm-admin`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Paiement vérifié et crédits ajoutés.');
      await Promise.all([loadOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      setError(err?.message || 'Erreur confirmation paiement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondTicket(id: string) {
    const adminResponse = (replyByTicket[id] || '').trim();
    if (!adminResponse) return;
    setBusy(true);
    try {
      await apiFetch(`/api/phase711/support/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, status: 'resolved', adminResponse }),
      });
      setNotice('Réponse enregistrée et ticket résolu.');
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Erreur réponse ticket.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-sky-700 dark:text-sky-400" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Administration · Back-Office Gouvernance, Paiements & Support
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Zone sécurisée réservée aux propriétaires et administrateurs de la plateforme.
        </p>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <AdminSecurityConsole
        organizationId={organizationId}
        onRefreshWorkspace={onRefreshWorkspace}
      />

      {/* Admin-only 3D Realistic Avatar Library Generator (Zero User Credits) */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Studio Avatars 3D Uniques (Admin · 0 crédit utilisateur)
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Les 540 avatars disposent déjà de visages 3D réalistes prêts à l’emploi et de 540 cartoons conservés. Générez ici des visages 3D individuels uniques supplémentaires via la clé serveur sans consommer de crédits client.
            </p>
          </div>
          <div className="text-xs font-mono-tabular px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 shrink-0 self-start lg:self-center">
            {avatar3dStats.generatedCount} / {avatar3dStats.totalCount} visages uniques générés
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-sky-600 transition-all duration-300"
            style={{
              width: `${Math.min(
                100,
                Math.round((avatar3dStats.generatedCount / Math.max(1, avatar3dStats.totalCount)) * 100),
              )}%`,
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={avatarContinent}
            onChange={(e) => setAvatarContinent(e.target.value)}
            aria-label="Filtrer par continent"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Tous les continents (540)</option>
            <option value="Afrique">Afrique</option>
            <option value="Europe">Europe</option>
            <option value="Amériques">Amériques</option>
            <option value="Asie">Asie</option>
            <option value="Océanie">Océanie</option>
          </select>

          <select
            value={avatarBatchCount}
            onChange={(e) => setAvatarBatchCount(Number(e.target.value))}
            aria-label="Taille du lot"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value={3}>3 portraits par lot</option>
            <option value={5}>5 portraits par lot</option>
          </select>

          <button
            type="button"
            disabled={generating3dBatch}
            onClick={handleGenerate3dAvatarsBatch}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-2"
          >
            {generating3dBatch ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Générer un lot 3D réaliste (0 cr. utilisateur)
          </button>
        </div>

        {newlyGenerated3d.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-2">
            {newlyGenerated3d.map((item) => (
              <div
                key={item.avatarId}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-center space-y-1.5"
              >
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-16 h-16 mx-auto rounded-full object-cover border border-slate-300 dark:border-slate-700"
                />
                <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">
                  {item.name}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-semibold">
            Modération Réseau Partagé ({data.pendingResources.length})
          </h2>
          {data.pendingResources.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune ressource en attente de modération.</p>
          ) : (
            data.pendingResources.map((r) => (
              <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                <div className="font-semibold">{r.title} · {r.domain}</div>
                <p className="text-slate-600 dark:text-slate-400">{r.description}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleModerate(r.id, 'approved')}
                    className="px-3 py-1 rounded bg-emerald-700 text-white inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approuver
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleModerate(r.id, 'rejected')}
                    className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Refuser
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-semibold">
            Paiements en attente de vérification ({data.pendingPayments.length})
          </h2>
          {data.pendingPayments.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun ordre de paiement en attente.</p>
          ) : (
            data.pendingPayments.map((o) => (
              <div key={o.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono-tabular font-semibold">
                    {o.referenceCode} · {o.amount} {o.currency} (+{o.creditsToGrant} cr.)
                  </div>
                  <div className="text-slate-500">{o.rail} · {o.status}</div>
                </div>
                <button
                  type="button"
                  disabled={busy || o.status === 'pending_gateway_setup'}
                  onClick={() => handleConfirmPayment(o.id)}
                  className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white whitespace-nowrap"
                >
                  Valider réception
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <h2 className="text-sm font-semibold">Tickets de support ({data.tickets.length})</h2>
        {data.tickets.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun ticket enregistré.</p>
        ) : (
          <div className="space-y-3">
            {data.tickets.map((t) => (
              <div key={t.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>{t.subject} ({t.category} · {t.priority})</span>
                  <span className="font-mono-tabular">{t.status}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{t.description}</p>
                {t.adminResponse && (
                  <p className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                    Réponse admin : {t.adminResponse}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyByTicket[t.id] || ''}
                    onChange={(e) => setReplyByTicket((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder="Réponse officielle..."
                    className="flex-1 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondTicket(t.id)}
                    className="px-3 py-1.5 rounded bg-sky-700 text-white font-medium"
                  >
                    Répondre & clôturer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== 3. HELP CENTER & SUPPORT TICKETS VIEW ====================

export const HelpAndSupportView: React.FC<{ uiMode: UiMode; organizationId: string }> = ({
  uiMode,
  organizationId,
}) => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('general');
  const [priority, setPriority] = useState<SupportTicket['priority']>('normal');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadTickets() {
    try {
      const res = await apiFetch<{ tickets: SupportTicket[] }>(
        `/api/phase711/support?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setTickets(res.tickets || []);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadTickets();
  }, [organizationId]);

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase711/support', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          subject: subject.trim(),
          category,
          priority,
          description: description.trim(),
        }),
      });
      setSubject('');
      setDescription('');
      setNotice('Votre demande de support a été transmise.');
      await loadTickets();
    } catch (err: any) {
      setError(err?.message || 'Impossible de créer le ticket.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple' ? 'Centre d’aide & Support' : 'Documentation Débutant, Sécurité & Tickets Support'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Guides pratiques pas à pas et assistance directe pour votre organisation.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {[
          {
            title: '1. Choisir un métier ou créer une équipe',
            body: 'Depuis le Tableau de bord ou le Studio des Agents & Équipes, sélectionnez un métier (Répétiteur avec explication pédagogique des cours, Assistant Enseignant, Équipe de tournage et de production, Marketing, Juridique...) ou décrivez votre structure complète.',
          },
          {
            title: '2. Garder le contrôle humain',
            body: 'Les actions sensibles (classes C, D, E : publication WordPress, notes officielles, suppressions) attendent toujours votre validation dans Missions & validations.',
          },
          {
            title: '3. Garder vos accès confidentiels',
            body: 'Vos identifiants, clés de connexion, justificatifs et documents PDF sont chiffrés côté serveur sans jamais être exposés dans le navigateur.',
          },
        ].map((card) => (
          <div key={card.title} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="font-semibold text-sm flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
              <HelpCircle className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
              {card.title}
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{card.body}</p>
          </div>
        ))}
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmitTicket}
          className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
        >
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h2 className="text-sm font-semibold">Ouvrir un ticket de support</h2>
          </div>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Objet de votre demande"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="general">Général</option>
              <option value="billing">Facturation & Crédits</option>
              <option value="security">Sécurité & Accès</option>
              <option value="technical">Technique / Sites web / Fichiers</option>
              <option value="education">Répétiteur & Enseignant</option>
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as SupportTicket['priority'])}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="low">Priorité basse</option>
              <option value="normal">Priorité normale</option>
              <option value="high">Priorité haute</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Décrivez votre question ou incident..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={busy || !subject.trim() || !description.trim()}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Envoyer le ticket
          </button>
        </form>

        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h3 className="text-sm font-semibold">Vos tickets ({tickets.length})</h3>
          {tickets.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun ticket soumis pour le moment.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-semibold">
                    <span>{t.subject}</span>
                    <span className="font-mono-tabular text-slate-500">{t.status}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{t.description}</p>
                  {t.adminResponse && (
                    <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                      Réponse équipe support : {t.adminResponse}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
