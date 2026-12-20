import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  HelpCircle,
  ImagePlus,
  LifeBuoy,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AdminSupportTicketView,
  AgentRecord,
  HelpArticleSpec,
  PaymentOrder,
  ProfessionDefinition,
  SharedWorkforceResource,
  SupportedLanguage,
  SupportTicket,
  SupportTicketAttachment,
  UiMode,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import { compressImageUnderLimit, MAX_TICKET_IMAGE_BYTES } from '../lib/imageCompression';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { AdminSecurityConsole } from './AdminSecurityConsole';
import { AdminAiCatalogPanel } from './AdminAiCatalogPanel';
import { AiHubAndModelsView, type AiHubAndModelsViewProps } from './AiHubAndModelsView';
import { SupportTicketAttachmentsList } from './SupportTicketAttachmentsList';

export { AiHubAndModelsView };

// ==================== 1. AI HUB & MODELS VIEW (OFFICIAL CATALOG, BYOM, CHARTS & ADMIN) ====================

export const BYOMView: React.FC<AiHubAndModelsViewProps> = (props) => {
  return <AiHubAndModelsView {...props} />;
};

// ==================== 2. ADMIN BACK-OFFICE VIEW ====================

export const AdminBackOfficeView: React.FC<{
  organizationId: string;
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
  onRefreshWorkspace: () => Promise<void>;
}> = ({ organizationId, currency = 'EUR', language = 'fr', onRefreshWorkspace }) => {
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
      if (isActionCancelled(err)) return;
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
      if (isActionCancelled(err)) return;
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
      if (isActionCancelled(err)) return;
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
      if (isActionCancelled(err)) return;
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

      <AdminAiCatalogPanel
        organizationId={organizationId}
        currency={currency}
        language={language}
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
                  <span>
                    {t.subject} ({SUPPORT_CATEGORY_LABELS[t.category] || t.category}
                    {t.professionTarget ? ` · ${t.professionTarget}` : ''} · {t.priority})
                  </span>
                  <span className="font-mono-tabular">{t.status}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{t.description}</p>
                <SupportTicketAttachmentsList
                  organizationId={t.organizationId}
                  attachments={t.attachments}
                />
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

const SUPPORT_CATEGORY_LABELS: Record<string, string> = {
  general: 'Général',
  billing: 'Facturation & Crédits',
  security: 'Sécurité & Accès',
  technical: 'Technique / Sites web / Fichiers',
  profession: 'Métier',
  education: 'Métier',
};

interface UploadedDraftImage {
  attachment: SupportTicketAttachment;
  localPreviewUrl: string;
}

export const HelpAndSupportView: React.FC<{
  uiMode: UiMode;
  organizationId: string;
  agents?: AgentRecord[];
  professions?: ProfessionDefinition[];
}> = ({ uiMode, organizationId, agents = [], professions = [] }) => {
  const [tickets, setTickets] = useState<AdminSupportTicketView[]>([]);
  const [helpArticles, setHelpArticles] = useState<HelpArticleSpec[]>([]);
  const [replyByTicketId, setReplyByTicketId] = useState<Record<string, string>>({});
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [expandedTicketIds, setExpandedTicketIds] = useState<string[]>([]);
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketReadFilter, setTicketReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved' | 'closed'>('all');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('general');
  const [professionTargetType, setProfessionTargetType] =
    useState<'agent' | 'profession' | 'poste' | 'other'>('agent');
  const [selectedProfessionValue, setSelectedProfessionValue] = useState('');
  const [customProfessionTarget, setCustomProfessionTarget] = useState('');
  const [professionSearch, setProfessionSearch] = useState('');
  const [catalogJobTitles, setCatalogJobTitles] = useState<Array<{ title: string; department: string }>>([]);
  const [priority, setPriority] = useState<SupportTicket['priority']>('normal');
  const [description, setDescription] = useState('');
  const [draftImages, setDraftImages] = useState<UploadedDraftImage[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    draftUrlsRef.current = draftImages.map((d) => d.localPreviewUrl);
  }, [draftImages]);

  useEffect(() => {
    return () => {
      for (const u of draftUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  useEffect(() => {
    if (category === 'profession' && catalogJobTitles.length === 0) {
      import('../shared/unifiedWorkforceCatalog')
        .then((mod) => {
          setCatalogJobTitles(
            (mod.UNIFIED_JOB_POSITIONS || []).map((p) => ({
              title: p.title,
              department: p.department,
            })),
          );
        })
        .catch(() => {
          // keep org agents & professions available
        });
    }
  }, [category, catalogJobTitles.length]);

  const professionOptions = useMemo(() => {
    const q = professionSearch.trim().toLowerCase();
    const agentOpts = agents.map((a) => ({
      value: `agent::${a.name} — ${a.roleTitle}`,
      label: `${a.name} — ${a.roleTitle}`,
      type: 'agent' as const,
      group: 'Vos agents IA actifs',
    }));
    const orgProfOpts = professions.map((p) => ({
      value: `profession::${p.title}`,
      label: `${p.title}${p.domain ? ` (${p.domain})` : ''}`,
      type: 'profession' as const,
      group: 'Postes & métiers de votre organisation',
    }));
    const existingLower = new Set([
      ...agents.map((a) => a.roleTitle.toLowerCase()),
      ...professions.map((p) => p.title.toLowerCase()),
    ]);
    const catalogOpts = catalogJobTitles
      .filter((c) => !existingLower.has(c.title.toLowerCase()))
      .map((c) => ({
        value: `poste::${c.title}`,
        label: `${c.title} · ${c.department}`,
        type: 'poste' as const,
        group: 'Catalogue des métiers & postes',
      }));

    const filterFn = (item: { label: string }) => !q || item.label.toLowerCase().includes(q);
    return {
      agentOpts: agentOpts.filter(filterFn),
      orgProfOpts: orgProfOpts.filter(filterFn),
      catalogOpts: catalogOpts.filter(filterFn),
    };
  }, [agents, professions, catalogJobTitles, professionSearch]);

  const resolvedProfessionTarget = useMemo(() => {
    if (category !== 'profession') return '';
    if (selectedProfessionValue === '__custom__') {
      return customProfessionTarget.trim();
    }
    const idx = selectedProfessionValue.indexOf('::');
    return idx >= 0 ? selectedProfessionValue.slice(idx + 2).trim() : selectedProfessionValue.trim();
  }, [category, selectedProfessionValue, customProfessionTarget]);

  async function loadTickets() {
    try {
      const res = await apiFetch<{
        tickets: AdminSupportTicketView[];
        helpArticles?: HelpArticleSpec[];
      }>(`/api/phase711/support?organizationId=${encodeURIComponent(organizationId)}`);
      setTickets(res.tickets || []);
      if (Array.isArray(res.helpArticles)) {
        setHelpArticles(res.helpArticles);
      }
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadTickets();
  }, [organizationId]);

  async function handleSelectImages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 4 - draftImages.length);
    if (remainingSlots === 0) {
      setError('Maximum 4 images jointes par ticket.');
      return;
    }

    const batch = files.slice(0, remainingSlots);
    setUploadingImage(true);
    setError(null);
    setNotice(null);

    try {
      const uploadedItems: UploadedDraftImage[] = [];
      for (const rawFile of batch) {
        const compressed = await compressImageUnderLimit(rawFile, MAX_TICKET_IMAGE_BYTES);
        const formData = new FormData();
        formData.append('organizationId', organizationId);
        formData.append('originalBytes', String(compressed.originalBytes));
        formData.append('file', compressed.file, compressed.file.name);

        const res = await apiFetch<{ attachment: SupportTicketAttachment }>(
          '/api/phase711/support/upload-image',
          {
            method: 'POST',
            body: formData,
            skipConfirm: true,
          },
        );
        const localPreviewUrl = URL.createObjectURL(compressed.file);
        uploadedItems.push({
          attachment: res.attachment,
          localPreviewUrl,
        });
      }

      setDraftImages((prev) => [...prev, ...uploadedItems]);
      setNotice(
        `${uploadedItems.length} image${uploadedItems.length > 1 ? 's' : ''} compressée${uploadedItems.length > 1 ? 's' : ''} (≤ 90 Ko) et prête${uploadedItems.length > 1 ? 's' : ''} pour l’envoi.`,
      );
    } catch (err: any) {
      setError(err?.message || 'Impossible de compresser ou téléverser une image.');
    } finally {
      setUploadingImage(false);
    }
  }

  function handleRemoveDraftImage(id: string) {
    setDraftImages((prev) => {
      const target = prev.find((item) => item.attachment.id === id);
      if (target) URL.revokeObjectURL(target.localPreviewUrl);
      return prev.filter((item) => item.attachment.id !== id);
    });
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    if (category === 'profession' && !resolvedProfessionTarget) {
      setError('Veuillez choisir le métier, le poste ou l’agent concerné.');
      return;
    }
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
          professionTarget: category === 'profession' ? resolvedProfessionTarget : undefined,
          professionTargetType: category === 'profession' ? professionTargetType : undefined,
          priority,
          description: description.trim(),
          attachments: draftImages.map((d) => d.attachment),
        }),
      });
      setSubject('');
      setDescription('');
      setSelectedProfessionValue('');
      setCustomProfessionTarget('');
      setProfessionSearch('');
      setDraftImages((prev) => {
        for (const item of prev) URL.revokeObjectURL(item.localPreviewUrl);
        return [];
      });
      setNotice('Votre demande de support a été transmise.');
      await loadTickets();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de créer le ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUserReply(ticketId: string) {
    const content = (replyByTicketId[ticketId] || '').trim();
    if (!content) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase711/support/${encodeURIComponent(ticketId)}/user-reply`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, content }),
        confirmTitle: 'Envoyer votre réponse au support',
        confirmDescription: 'Confirmez l’ajout de ce message complémentaire sur votre ticket.',
        successMessage: 'Message transmis à l’équipe support.',
      });
      setReplyByTicketId((prev) => ({ ...prev, [ticketId]: '' }));
      setNotice('Votre réponse a bien été ajoutée au ticket.');
      await loadTickets();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’envoyer votre message.');
    } finally {
      setBusy(false);
    }
  }

  const unreadUserCount = useMemo(
    () => tickets.filter((t) => t.isReadByUser === false).length,
    [tickets],
  );

  const filteredUserTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      const isRead = t.isReadByUser !== false;
      if (ticketReadFilter === 'unread' && isRead) return false;
      if (ticketReadFilter === 'read' && !isRead) return false;
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      if (q) {
        const hay = `${t.subject} ${t.description} ${t.professionTarget || ''} ${SUPPORT_CATEGORY_LABELS[t.category] || t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, ticketSearch, ticketReadFilter, ticketStatusFilter]);

  useEffect(() => {
    const ids = new Set(tickets.map((t) => t.id));
    setSelectedTicketIds((prev) => prev.filter((id) => ids.has(id)));
  }, [tickets]);

  async function markUserTicketsReadState(ticketIds: string[], isRead: boolean) {
    if (ticketIds.length === 0) return;
    setTickets((prev) =>
      prev.map((item) =>
        ticketIds.includes(item.id) ? { ...item, isReadByUser: isRead } : item,
      ),
    );
    try {
      await apiFetch('/api/phase711/support/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          ticketIds,
          action: isRead ? 'mark_read' : 'mark_unread',
        }),
        skipConfirm: true,
      });
    } catch {
      await loadTickets();
    }
  }

  function handleToggleExpandTicket(ticket: AdminSupportTicketView) {
    const isExpanded = expandedTicketIds.includes(ticket.id);
    if (isExpanded) {
      setExpandedTicketIds((prev) => prev.filter((id) => id !== ticket.id));
    } else {
      setExpandedTicketIds((prev) => [...prev, ticket.id]);
      if (ticket.isReadByUser === false) {
        void markUserTicketsReadState([ticket.id], true);
      }
    }
  }

  function toggleUserTicketSelect(ticketId: string) {
    setSelectedTicketIds((prev) =>
      prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId],
    );
  }

  const allUserFilteredSelected =
    filteredUserTickets.length > 0 &&
    filteredUserTickets.every((t) => selectedTicketIds.includes(t.id));

  function toggleUserSelectAll() {
    if (allUserFilteredSelected) {
      const visible = new Set(filteredUserTickets.map((t) => t.id));
      setSelectedTicketIds((prev) => prev.filter((id) => !visible.has(id)));
    } else {
      setSelectedTicketIds(
        Array.from(new Set([...selectedTicketIds, ...filteredUserTickets.map((t) => t.id)])),
      );
    }
  }

  async function handleUserBulkAction(action: 'mark_read' | 'mark_unread' | 'close' | 'reopen') {
    if (selectedTicketIds.length === 0) return;
    const isReadToggle = action === 'mark_read' || action === 'mark_unread';
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/phase711/support/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          ticketIds: selectedTicketIds,
          action,
        }),
        skipConfirm: isReadToggle,
        confirmTitle:
          action === 'close'
            ? `Clôturer ${selectedTicketIds.length} ticket(s)`
            : `Réouvrir ${selectedTicketIds.length} ticket(s)`,
        confirmDescription: 'Cette action sera synchronisée avec l’équipe support.',
        successMessage: `${selectedTicketIds.length} ticket(s) mis à jour.`,
      });
      if (isReadToggle) {
        emitGlobalToast({
          type: 'success',
          title: action === 'mark_read' ? 'Tickets marqués comme lus' : 'Tickets marqués comme non lus',
          message: `${selectedTicketIds.length} ticket(s) mis à jour.`,
        });
      }
      await loadTickets();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur action groupée.');
    } finally {
      setBusy(false);
    }
  }

  const displayedArticles =
    helpArticles.length > 0
      ? helpArticles
      : [
          {
            id: 'fallback-1',
            title: '1. Choisir un métier ou créer une équipe',
            category: 'Démarrage',
            body: 'Depuis le Tableau de bord ou le Studio des Agents & Équipes, sélectionnez un métier (Finance, Juridique, Ressources Humaines, Production, Marketing...) ou décrivez votre structure complète.',
          },
          {
            id: 'fallback-2',
            title: '2. Garder le contrôle humain',
            category: 'Gouvernance',
            body: 'Les actions sensibles (classes C, D, E : publication WordPress, notes officielles, suppressions) attendent toujours votre validation dans Missions & validations.',
          },
          {
            id: 'fallback-3',
            title: '3. Garder vos accès confidentiels',
            category: 'Sécurité',
            body: 'Vos identifiants, clés de connexion, justificatifs et documents PDF sont chiffrés côté serveur sans jamais être exposés dans le navigateur.',
          },
        ];

  const isSubmitDisabled =
    busy ||
    uploadingImage ||
    !subject.trim() ||
    !description.trim() ||
    (category === 'profession' && !resolvedProfessionTarget);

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
        {displayedArticles.map((card) => (
          <div key={card.id} className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-sm flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                <HelpCircle className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                {card.title}
              </div>
              {card.category && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                  {card.category}
                </span>
              )}
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">{card.body}</p>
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
              onChange={(e) => {
                const nextCat = e.target.value as SupportTicket['category'];
                setCategory(nextCat);
                if (nextCat !== 'profession') {
                  setSelectedProfessionValue('');
                  setCustomProfessionTarget('');
                }
              }}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="general">Général</option>
              <option value="billing">Facturation & Crédits</option>
              <option value="security">Sécurité & Accès</option>
              <option value="technical">Technique / Sites web / Fichiers</option>
              <option value="profession">Métier</option>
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

          {category === 'profession' && (
            <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/20 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900 dark:text-sky-200">
                <Briefcase className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                <span>Choisissez le métier, le poste ou l’agent concerné *</span>
              </div>
              <input
                type="text"
                value={professionSearch}
                onChange={(e) => setProfessionSearch(e.target.value)}
                placeholder="Filtrer par nom d’agent, poste ou métier..."
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                required
                value={selectedProfessionValue}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedProfessionValue(val);
                  if (val === '__custom__') {
                    setProfessionTargetType('other');
                  } else if (val.startsWith('agent::')) {
                    setProfessionTargetType('agent');
                  } else if (val.startsWith('profession::')) {
                    setProfessionTargetType('profession');
                  } else {
                    setProfessionTargetType('poste');
                  }
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">-- Sélectionnez un métier, un poste ou un agent --</option>
                {professionOptions.agentOpts.length > 0 && (
                  <optgroup label="Vos agents IA déployés">
                    {professionOptions.agentOpts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {professionOptions.orgProfOpts.length > 0 && (
                  <optgroup label="Postes & métiers de votre organisation">
                    {professionOptions.orgProfOpts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {professionOptions.catalogOpts.length > 0 && (
                  <optgroup label="Catalogue des métiers & postes">
                    {professionOptions.catalogOpts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__custom__">Autre métier, poste ou agent (préciser)...</option>
              </select>

              {selectedProfessionValue === '__custom__' && (
                <input
                  type="text"
                  required
                  value={customProfessionTarget}
                  onChange={(e) => setCustomProfessionTarget(e.target.value)}
                  placeholder="Indiquez le nom du métier, poste ou agent..."
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              )}
            </div>
          )}

          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Décrivez votre question ou incident..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />

          <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                Images jointes ({draftImages.length}/4 · max 90 Ko chacune)
              </div>
              <button
                type="button"
                disabled={uploadingImage || draftImages.length >= 4}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 disabled:opacity-50 text-[11px] font-semibold inline-flex items-center gap-1.5"
              >
                {uploadingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                )}
                <span>{uploadingImage ? 'Compression & envoi...' : 'Ajouter une image'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                onChange={handleSelectImages}
                className="hidden"
              />
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Compression automatique sous 90 Ko avant l’envoi sécurisé vers Cloudflare R2.
            </p>

            {draftImages.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {draftImages.map(({ attachment, localPreviewUrl }) => {
                  const finalKb = Math.max(1, Math.round(attachment.sizeBytes / 1024));
                  const origKb = attachment.originalBytes
                    ? Math.max(1, Math.round(attachment.originalBytes / 1024))
                    : finalKb;
                  return (
                    <div
                      key={attachment.id}
                      className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    >
                      <img
                        src={localPreviewUrl}
                        alt={attachment.filename}
                        className="w-10 h-10 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium truncate">{attachment.filename}</div>
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                          <span className="font-mono-tabular">
                            {origKb > finalKb ? `${origKb} Ko → ${finalKb} Ko` : `${finalKb} Ko`}
                          </span>
                          {attachment.storageProvider === 'cloudflare_r2' && (
                            <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                              · <Cloud className="w-2.5 h-2.5" /> R2
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftImage(attachment.id)}
                        className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-600"
                        title="Retirer cette image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitDisabled}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Envoyer le ticket
          </button>
        </form>

        <div className="lg:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">Vos tickets ({tickets.length})</h3>
              {unreadUserCount > 0 && (
                <span className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-semibold font-mono-tabular">
                  {unreadUserCount} non lu{unreadUserCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadTickets()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3 h-3" /> Actualiser
            </button>
          </div>

          {/* User Ticket Filters */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
                placeholder="Rechercher un ticket..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'unread', label: `Non lus (${unreadUserCount})` },
                  { id: 'read', label: 'Lus' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTicketReadFilter(opt.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                    ticketReadFilter === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtrer par statut"
              value={ticketStatusFilter}
              onChange={(e) => setTicketStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="all">Tous statuts</option>
              <option value="open">Ouvert</option>
              <option value="in_progress">En cours</option>
              <option value="resolved">Résolu</option>
              <option value="closed">Fermé</option>
            </select>
          </div>

          {/* Multi-select Bulk Actions */}
          {tickets.length > 0 && (
            <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allUserFilteredSelected}
                  onChange={toggleUserSelectAll}
                  className="rounded border-slate-300"
                />
                <span>Tout sélectionner ({filteredUserTickets.length})</span>
              </label>

              {selectedTicketIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    {selectedTicketIds.length} sél.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUserBulkAction('mark_read')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-medium"
                  >
                    <MailOpen className="w-3 h-3 text-emerald-600" /> Lu
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUserBulkAction('mark_unread')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-medium"
                  >
                    <Mail className="w-3 h-3 text-sky-600" /> Non lu
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUserBulkAction('close')}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-medium"
                  >
                    Clôturer
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUserBulkAction('reopen')}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-medium"
                  >
                    Réouvrir
                  </button>
                </div>
              )}
            </div>
          )}

          {filteredUserTickets.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {tickets.length === 0
                ? 'Aucun ticket soumis pour le moment.'
                : 'Aucun ticket ne correspond à vos filtres.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-[580px] overflow-y-auto">
              {filteredUserTickets.map((t) => {
                const publicReplies = (t.replies || []).filter((r) => !r.isInternalNote);
                const isUnread = t.isReadByUser === false;
                const isExpanded = expandedTicketIds.includes(t.id);
                const isChecked = selectedTicketIds.includes(t.id);
                const attachCount = t.attachments?.length || 0;

                return (
                  <div
                    key={t.id}
                    className={`text-xs transition-colors ${
                      isUnread
                        ? 'bg-sky-50/40 dark:bg-sky-950/20'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div
                      onClick={() => handleToggleExpandTicket(t)}
                      className="flex items-start gap-2.5 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleUserTicketSelect(t.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Sélectionner ${t.subject}`}
                        className="mt-0.5 rounded border-slate-300 shrink-0"
                      />

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isUnread && (
                              <span
                                className="w-2 h-2 rounded-full bg-sky-600 shrink-0"
                                title="Non lu"
                              />
                            )}
                            <span
                              className={`truncate ${
                                isUnread
                                  ? 'font-bold text-slate-950 dark:text-white'
                                  : 'font-semibold text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {t.subject}
                            </span>
                            {isUnread && (
                              <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                                · Non lu
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {attachCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-tabular text-sky-700 dark:text-sky-400">
                                <Paperclip className="w-3 h-3" /> {attachCount}
                              </span>
                            )}
                            <span className="font-mono-tabular px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold">
                              {t.status}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void markUserTicketsReadState([t.id], isUnread);
                              }}
                              title={isUnread ? 'Marquer comme lu' : 'Marquer comme non lu'}
                              className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500"
                            >
                              {isUnread ? (
                                <MailOpen className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Mail className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                          <span>
                            {SUPPORT_CATEGORY_LABELS[t.category] || t.category}
                            {t.professionTarget ? ` · ${t.professionTarget}` : ''}
                          </span>
                          <span>· Priorité {t.priority}</span>
                          <span className="font-mono-tabular">
                            · {new Date(t.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {publicReplies.length > 0 && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              · {publicReplies.length} réponse{publicReplies.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/60">
                        <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line">{t.description}</p>
                        <SupportTicketAttachmentsList
                          organizationId={t.organizationId}
                          attachments={t.attachments}
                        />
                        {t.adminResponse && publicReplies.length === 0 && (
                          <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                            Réponse équipe support : {t.adminResponse}
                          </div>
                        )}
                        {publicReplies.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {publicReplies.map((rep) => (
                              <div
                                key={rep.id}
                                className={`p-2.5 rounded-lg ${
                                  rep.authorRole === 'admin'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border border-emerald-200/70 dark:border-emerald-800/50'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <div className="flex items-center justify-between text-[10px] opacity-75 mb-0.5">
                                  <span className="font-semibold">
                                    {rep.authorRole === 'admin' ? `Support · ${rep.authorName}` : rep.authorName}
                                  </span>
                                  <span className="font-mono-tabular">
                                    {new Date(rep.createdAt).toLocaleString('fr-FR')}
                                  </span>
                                </div>
                                <p className="whitespace-pre-line">{rep.content}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        {t.status !== 'closed' && (
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={replyByTicketId[t.id] || ''}
                              onChange={(e) =>
                                setReplyByTicketId((prev) => ({ ...prev, [t.id]: e.target.value }))
                              }
                              placeholder="Ajouter une précision ou répondre au support..."
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <button
                              type="button"
                              disabled={busy || !(replyByTicketId[t.id] || '').trim()}
                              onClick={() => handleUserReply(t.id)}
                              className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-medium whitespace-nowrap"
                            >
                              Répondre
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
