import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Download,
  ExternalLink,
  Eye,
  Filter,
  FolderKanban,
  Image as ImageIcon,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  Maximize2,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AdminSupportTicketView,
  HelpArticleSpec,
  SiteContactMessage,
  SupportTicketAttachment,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import {
  SupportAttachmentPreviewModal,
  SupportTicketAttachmentsList,
  downloadSupportAttachment,
  useSupportAttachmentSrc,
} from './SupportTicketAttachmentsList';

const CATEGORY_LABELS: Record<string, string> = {
  profession: 'Métier',
  education: 'Métier',
  technical: 'Technique',
  billing: 'Facturation',
  security: 'Sécurité',
  general: 'Général',
};

const STATUS_LABELS: Record<string, string> = {
  open: 'Ouvert',
  in_progress: 'En cours',
  resolved: 'Résolu',
  closed: 'Fermé',
};

const PRIORITY_LABELS: Record<string, string> = {
  urgent: 'Urgent',
  high: 'Haute',
  normal: 'Normale',
  low: 'Basse',
};

const PRIORITY_RANK: Record<string, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

function toLocalDateStr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTimeStr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function normalizeCat(cat?: string): string {
  if (!cat || cat === 'education') return 'profession';
  return cat;
}

interface ClassifiedImageItem {
  key: string;
  ticket: AdminSupportTicketView;
  attachment: SupportTicketAttachment;
  categoryKey: string;
  categoryLabel: string;
  professionLabel: string;
  dateStr: string;
  timeStr: string;
}

const ClassifiedImageCard: React.FC<{
  item: ClassifiedImageItem;
  onPreview: (url: string, item: ClassifiedImageItem) => void;
  onOpenTicket: (ticket: AdminSupportTicketView) => void;
}> = ({ item, onPreview, onOpenTicket }) => {
  const { src, failed } = useSupportAttachmentSrc(item.ticket.organizationId, item.attachment.id);
  const [downloading, setDownloading] = useState(false);
  const kb = Math.max(1, Math.round(item.attachment.sizeBytes / 1024));

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadSupportAttachment(item.ticket.organizationId, item.attachment);
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Téléchargement impossible',
        message: err?.message || 'Erreur lors du téléchargement.',
      });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
      <button
        type="button"
        disabled={!src}
        onClick={() => src && onPreview(src, item)}
        className="group relative h-36 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden border-b border-slate-200 dark:border-slate-800"
      >
        {src ? (
          <>
            <img
              src={src}
              alt={item.attachment.filename}
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <span className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 text-white text-xs font-semibold">
              <Maximize2 className="w-4 h-4" /> Aperçu
            </span>
          </>
        ) : failed ? (
          <ImageIcon className="w-6 h-6 text-slate-400" />
        ) : (
          <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
        )}
        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-mono-tabular">
          {kb} Ko
        </span>
        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[10px]">
          {item.categoryLabel}
        </span>
      </button>

      <div className="p-3 space-y-2 flex-1 flex flex-col justify-between text-xs">
        <div className="space-y-1">
          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate" title={item.attachment.filename}>
            {item.attachment.filename}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate" title={item.ticket.subject}>
            {item.ticket.subject}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {item.ticket.creatorName || item.ticket.creatorEmail || item.ticket.organizationName} ·{' '}
            <span className="font-mono-tabular">
              {item.dateStr} {item.timeStr}
            </span>
          </div>
          {item.ticket.professionTarget && (
            <div className="text-[10px] font-medium text-sky-700 dark:text-sky-400 truncate">
              Métier · {item.ticket.professionTarget}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={!src}
            onClick={() => src && onPreview(src, item)}
            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium disabled:opacity-40"
          >
            <Eye className="w-3 h-3" /> Voir
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold disabled:opacity-50"
            title="Télécharger l’image"
          >
            {downloading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenTicket(item.ticket)}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-sky-400 text-sky-700 dark:text-sky-400 text-[11px] font-medium"
            title="Ouvrir le ticket associé"
          >
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const AdminSupportHelpCenter: React.FC<{
  organizationId: string;
  allTickets: AdminSupportTicketView[];
  contactMessages: SiteContactMessage[];
  helpArticles: HelpArticleSpec[];
  initialSelectedTicketId?: string | null;
  onReloadSupport: () => Promise<void>;
  onReloadOverview: () => Promise<void>;
  onOptimisticTicketsChange: React.Dispatch<React.SetStateAction<AdminSupportTicketView[]>>;
  onNotify: (msg: string | null) => void;
  onError: (msg: string | null) => void;
}> = ({
  organizationId,
  allTickets,
  contactMessages,
  helpArticles,
  initialSelectedTicketId,
  onReloadSupport,
  onReloadOverview,
  onOptimisticTicketsChange,
  onNotify,
  onError,
}) => {
  const [subTab, setSubTab] = useState<'tickets' | 'images' | 'contacts' | 'articles'>('tickets');
  const [busy, setBusy] = useState(false);

  // Selection & Master-Detail state
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(initialSelectedTicketId || null);
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);

  // Smart Filters
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [ticketQuery, setTicketQuery] = useState('');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unresolved' | 'open' | 'in_progress' | 'resolved' | 'closed'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'high' | 'normal' | 'low'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'profession' | 'technical' | 'billing' | 'security' | 'general'>('all');
  const [onlyWithImages, setOnlyWithImages] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'unread_first' | 'priority'>('newest');

  // Reply composer state
  const [replyContent, setReplyContent] = useState('');
  const [replyInternal, setReplyInternal] = useState(false);
  const [replyStatus, setReplyStatus] = useState<'open' | 'in_progress' | 'resolved' | 'closed'>('resolved');

  // Classified Images Gallery state
  const [imageGroupBy, setImageGroupBy] = useState<'category' | 'profession' | 'organization' | 'date'>('category');
  const [imageSearch, setImageSearch] = useState('');
  const [imageCategoryFilter, setImageCategoryFilter] = useState<string>('all');
  const [galleryPreview, setGalleryPreview] = useState<{
    url: string;
    item: ClassifiedImageItem;
  } | null>(null);

  // Help articles state
  const [editingArticle, setEditingArticle] = useState<Partial<HelpArticleSpec> | null>(null);

  useEffect(() => {
    if (initialSelectedTicketId) {
      setSelectedTicketId(initialSelectedTicketId);
      setSubTab('tickets');
    }
  }, [initialSelectedTicketId]);

  const stats = useMemo(() => {
    const unread = allTickets.filter((t) => t.isReadByAdmin === false).length;
    const urgentOrOpen = allTickets.filter(
      (t) => t.status === 'open' || t.status === 'in_progress' || t.priority === 'urgent',
    ).length;
    const imagesCount = allTickets.reduce((sum, t) => sum + (t.attachments?.length || 0), 0);
    return {
      total: allTickets.length,
      unread,
      urgentOrOpen,
      imagesCount,
    };
  }, [allTickets]);

  const filteredTickets = useMemo(() => {
    const q = ticketQuery.trim().toLowerCase();
    const list = allTickets.filter((t) => {
      const isRead = t.isReadByAdmin !== false;
      if (readFilter === 'unread' && isRead) return false;
      if (readFilter === 'read' && !isRead) return false;

      if (statusFilter === 'unresolved' && (t.status === 'resolved' || t.status === 'closed')) return false;
      else if (statusFilter !== 'all' && statusFilter !== 'unresolved' && t.status !== statusFilter) return false;

      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;

      const normCat = normalizeCat(t.category);
      if (categoryFilter !== 'all' && normCat !== categoryFilter) return false;

      if (onlyWithImages && !(t.attachments && t.attachments.length > 0)) return false;

      const dStr = toLocalDateStr(t.createdAt);
      const tStr = toLocalTimeStr(t.createdAt);
      if (dateFrom && dStr && dStr < dateFrom) return false;
      if (dateTo && dStr && dStr > dateTo) return false;
      if (timeFrom && tStr && tStr < timeFrom) return false;
      if (timeTo && tStr && tStr > timeTo) return false;

      if (q) {
        const haystack = [
          t.subject,
          t.description,
          t.organizationName,
          t.creatorName,
          t.creatorEmail,
          t.professionTarget,
          CATEGORY_LABELS[normCat] || normCat,
          STATUS_LABELS[t.status] || t.status,
          PRIORITY_LABELS[t.priority] || t.priority,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'unread_first') {
        const aUnread = a.isReadByAdmin === false ? 1 : 0;
        const bUnread = b.isReadByAdmin === false ? 1 : 0;
        if (aUnread !== bUnread) return bUnread - aUnread;
      }
      if (sortBy === 'priority') {
        const diff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        if (diff !== 0) return diff;
      }
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return sortBy === 'oldest' ? ta - tb : tb - ta;
    });
    return sorted;
  }, [
    allTickets,
    ticketQuery,
    readFilter,
    statusFilter,
    priorityFilter,
    categoryFilter,
    onlyWithImages,
    dateFrom,
    dateTo,
    timeFrom,
    timeTo,
    sortBy,
  ]);

  // Keep selected ticket valid
  const activeTicket = useMemo(() => {
    if (selectedTicketId) {
      const exact = allTickets.find((t) => t.id === selectedTicketId);
      if (exact) return exact;
    }
    return filteredTickets[0] || null;
  }, [allTickets, filteredTickets, selectedTicketId]);

  useEffect(() => {
    if (activeTicket) {
      setReplyStatus(
        activeTicket.status === 'closed' || activeTicket.status === 'resolved'
          ? activeTicket.status
          : 'resolved',
      );
    }
  }, [activeTicket?.id]);

  // Keep selectedTicketIds pruned to visible/existing tickets
  useEffect(() => {
    const existingSet = new Set(allTickets.map((t) => t.id));
    setSelectedTicketIds((prev) => prev.filter((id) => existingSet.has(id)));
  }, [allTickets]);

  const hasActiveFilter = Boolean(
    ticketQuery.trim() ||
      readFilter !== 'all' ||
      statusFilter !== 'all' ||
      priorityFilter !== 'all' ||
      categoryFilter !== 'all' ||
      onlyWithImages ||
      dateFrom ||
      dateTo ||
      timeFrom ||
      timeTo,
  );

  function resetFilters() {
    setTicketQuery('');
    setReadFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
    setOnlyWithImages(false);
    setDateFrom('');
    setDateTo('');
    setTimeFrom('');
    setTimeTo('');
    setSortBy('newest');
  }

  async function markSingleTicketReadState(ticket: AdminSupportTicketView, isRead: boolean) {
    onOptimisticTicketsChange((prev) =>
      prev.map((item) => (item.id === ticket.id ? { ...item, isReadByAdmin: isRead } : item)),
    );
    try {
      await apiFetch('/api/admin/super/support/tickets/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          ticketIds: [ticket.id],
          action: isRead ? 'mark_read' : 'mark_unread',
        }),
        skipConfirm: true,
      });
    } catch {
      await onReloadSupport();
    }
  }

  function handleSelectTicket(ticket: AdminSupportTicketView) {
    setSelectedTicketId(ticket.id);
    if (ticket.isReadByAdmin === false) {
      void markSingleTicketReadState(ticket, true);
    }
  }

  function toggleTicketCheckbox(ticketId: string) {
    setSelectedTicketIds((prev) =>
      prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId],
    );
  }

  const allFilteredSelected =
    filteredTickets.length > 0 && filteredTickets.every((t) => selectedTicketIds.includes(t.id));

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      const visibleSet = new Set(filteredTickets.map((t) => t.id));
      setSelectedTicketIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedTicketIds, ...filteredTickets.map((t) => t.id)]);
      setSelectedTicketIds(Array.from(merged));
    }
  }

  async function handleBulkAction(
    action: 'mark_read' | 'mark_unread' | 'set_status' | 'set_priority',
    extra?: { status?: string; priority?: string },
    explicitIds?: string[],
  ) {
    const ids = explicitIds && explicitIds.length > 0 ? explicitIds : selectedTicketIds;
    if (ids.length === 0) return;

    const isReadToggle = action === 'mark_read' || action === 'mark_unread';
    setBusy(true);
    onError(null);
    try {
      await apiFetch('/api/admin/super/support/tickets/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          ticketIds: ids,
          action,
          ...(extra || {}),
        }),
        skipConfirm: isReadToggle,
        confirmTitle:
          action === 'set_status'
            ? `Passer ${ids.length} ticket(s) au statut « ${STATUS_LABELS[extra?.status || ''] || extra?.status} »`
            : `Passer ${ids.length} ticket(s) en priorité « ${PRIORITY_LABELS[extra?.priority || ''] || extra?.priority} »`,
        confirmDescription: 'Cette mise à jour sera immédiatement synchronisée avec les utilisateurs concernés.',
        successMessage: `${ids.length} ticket(s) mis à jour.`,
      });
      if (isReadToggle) {
        emitGlobalToast({
          type: 'success',
          title: action === 'mark_read' ? 'Marqué comme lu' : 'Marqué comme non lu',
          message: `${ids.length} ticket(s) synchronisé(s).`,
        });
      }
      await Promise.all([onReloadSupport(), onReloadOverview()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      onError(err?.message || 'Erreur lors de l’action groupée.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTicket || !replyContent.trim()) return;
    setBusy(true);
    onError(null);
    try {
      await apiFetch(`/api/admin/super/support/tickets/${encodeURIComponent(activeTicket.id)}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          content: replyContent.trim(),
          isInternalNote: replyInternal,
          status: replyStatus,
        }),
        confirmTitle: replyInternal ? 'Enregistrer une note interne' : 'Envoyer la réponse au client',
        confirmDescription: `Ticket : « ${activeTicket.subject} » (${activeTicket.organizationName || 'Organisation'}).`,
        successMessage: 'Réponse enregistrée et synchronisée.',
      });
      setReplyContent('');
      setReplyInternal(false);
      await Promise.all([onReloadSupport(), onReloadOverview()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      onError(err?.message || 'Erreur lors de l’envoi de la réponse.');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickTicketPatch(
    ticket: AdminSupportTicketView,
    patch: { status?: string; priority?: string },
  ) {
    await handleBulkAction(
      patch.status ? 'set_status' : 'set_priority',
      patch,
      [ticket.id],
    );
  }

  async function handleSaveHelpArticle(e: React.FormEvent) {
    e.preventDefault();
    if (!editingArticle?.title || !editingArticle?.body) return;
    setBusy(true);
    onError(null);
    try {
      await apiFetch('/api/admin/super/help-articles', {
        method: 'POST',
        body: JSON.stringify({ organizationId, ...editingArticle }),
        confirmTitle: 'Publier l’article d’aide',
        confirmDescription: `Mettre à jour le guide « ${editingArticle.title} » dans le Centre d’aide.`,
        successMessage: 'Article enregistré.',
      });
      setEditingArticle(null);
      await onReloadSupport();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      onError(err?.message || 'Erreur sauvegarde article.');
    } finally {
      setBusy(false);
    }
  }

  // Classified Images computation
  const allClassifiedImages = useMemo<ClassifiedImageItem[]>(() => {
    const items: ClassifiedImageItem[] = [];
    for (const t of allTickets) {
      const catKey = normalizeCat(t.category);
      const catLabel = CATEGORY_LABELS[catKey] || catKey;
      const profLabel = t.professionTarget?.trim()
        ? t.professionTarget.trim()
        : catKey === 'profession'
          ? 'Métier non précisé'
          : `Hors métier (${catLabel})`;
      const dateStr = toLocalDateStr(t.createdAt) || 'Date inconnue';
      const timeStr = toLocalTimeStr(t.createdAt);
      for (const att of t.attachments || []) {
        items.push({
          key: `${t.id}::${att.id}`,
          ticket: t,
          attachment: att,
          categoryKey: catKey,
          categoryLabel: catLabel,
          professionLabel: profLabel,
          dateStr,
          timeStr,
        });
      }
    }
    return items.sort(
      (a, b) => new Date(b.ticket.createdAt).getTime() - new Date(a.ticket.createdAt).getTime(),
    );
  }, [allTickets]);

  const filteredImages = useMemo(() => {
    const q = imageSearch.trim().toLowerCase();
    return allClassifiedImages.filter((item) => {
      if (imageCategoryFilter !== 'all' && item.categoryKey !== imageCategoryFilter) return false;
      if (!q) return true;
      return (
        item.attachment.filename.toLowerCase().includes(q) ||
        item.ticket.subject.toLowerCase().includes(q) ||
        (item.ticket.organizationName || '').toLowerCase().includes(q) ||
        (item.ticket.creatorName || '').toLowerCase().includes(q) ||
        (item.ticket.creatorEmail || '').toLowerCase().includes(q) ||
        item.professionLabel.toLowerCase().includes(q)
      );
    });
  }, [allClassifiedImages, imageSearch, imageCategoryFilter]);

  const groupedImages = useMemo(() => {
    const groups = new Map<string, ClassifiedImageItem[]>();
    for (const item of filteredImages) {
      let groupName = item.categoryLabel;
      if (imageGroupBy === 'profession') groupName = item.professionLabel;
      else if (imageGroupBy === 'organization') groupName = item.ticket.organizationName || 'Organisation';
      else if (imageGroupBy === 'date') groupName = item.dateStr;
      const existing = groups.get(groupName) || [];
      existing.push(item);
      groups.set(groupName, existing);
    }
    return Array.from(groups.entries());
  }, [filteredImages, imageGroupBy]);

  return (
    <div className="space-y-4">
      {/* Compact Header + Live Counters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Support, Tickets & Centre d’Aide
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Boîte de réception unifiée multi-organisations, images classées et synchronisation lu/non lu.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center divide-x divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
            <div className="px-3 py-1.5">
              <span className="text-slate-500">Total </span>
              <span className="font-bold font-mono-tabular">{stats.total}</span>
            </div>
            <div className="px-3 py-1.5">
              <span className="text-slate-500">Non lus </span>
              <span className="font-bold font-mono-tabular text-sky-700 dark:text-sky-400">
                {stats.unread}
              </span>
            </div>
            <div className="px-3 py-1.5">
              <span className="text-slate-500">À traiter </span>
              <span className="font-bold font-mono-tabular text-amber-700 dark:text-amber-400">
                {stats.urgentOrOpen}
              </span>
            </div>
            <div className="px-3 py-1.5">
              <span className="text-slate-500">Images </span>
              <span className="font-bold font-mono-tabular">{stats.imagesCount}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void Promise.all([onReloadSupport(), onReloadOverview()])}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSubTab('tickets')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
            subTab === 'tickets'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Tickets ({allTickets.length})</span>
          {stats.unread > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-mono-tabular">
              {stats.unread}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('images')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
            subTab === 'images'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FolderKanban className="w-3.5 h-3.5" />
          <span>Images classées ({allClassifiedImages.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('contacts')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
            subTab === 'contacts'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Messages Contact ({contactMessages.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('articles')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
            subTab === 'articles'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Centre d’Aide ({helpArticles.length})</span>
        </button>
      </div>

      {/* TAB 1: COMPACT MASTER-DETAIL TICKETS HELPDESK */}
      {subTab === 'tickets' && (
        <div className="space-y-3 text-xs">
          {/* Smart Filter Toolbar */}
          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketQuery}
                  onChange={(e) => setTicketQuery(e.target.value)}
                  placeholder="Rechercher par nom, email, entreprise, sujet, métier..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              {/* Segmented Read/Unread */}
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
                {(
                  [
                    { id: 'all', label: 'Tous' },
                    { id: 'unread', label: `Non lus (${stats.unread})` },
                    { id: 'read', label: 'Lus' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReadFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                      readFilter === opt.id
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
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Tous statuts</option>
                <option value="unresolved">Non résolus (Ouvert / En cours)</option>
                <option value="open">Ouvert</option>
                <option value="in_progress">En cours</option>
                <option value="resolved">Résolu</option>
                <option value="closed">Fermé</option>
              </select>

              <select
                aria-label="Filtrer par priorité"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Toutes priorités</option>
                <option value="urgent">Urgent</option>
                <option value="high">Haute</option>
                <option value="normal">Normale</option>
                <option value="low">Basse</option>
              </select>

              <select
                aria-label="Filtrer par catégorie"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Toutes catégories</option>
                <option value="profession">Métier</option>
                <option value="technical">Technique</option>
                <option value="billing">Facturation</option>
                <option value="security">Sécurité</option>
                <option value="general">Général</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyWithImages((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-medium transition ${
                  onlyWithImages
                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>Avec images</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-medium transition ${
                  showAdvancedFilters || dateFrom || dateTo || timeFrom || timeTo
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Date & Heure</span>
              </button>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-red-600"
                >
                  <X className="w-3.5 h-3.5" /> Réinitialiser
                </button>
              )}
            </div>

            {showAdvancedFilters && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Date début</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Date fin</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Heure début</span>
                  <input
                    type="time"
                    value={timeFrom}
                    onChange={(e) => setTimeFrom(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Heure fin</span>
                  <input
                    type="time"
                    value={timeTo}
                    onChange={(e) => setTimeTo(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Trier par</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="newest">Plus récents</option>
                    <option value="oldest">Plus anciens</option>
                    <option value="unread_first">Non lus d’abord</option>
                    <option value="priority">Urgents d’abord</option>
                  </select>
                </label>
              </div>
            )}
          </div>

          {/* Multi-select Bulk Actions Bar */}
          <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAllFiltered}
                  className="rounded border-slate-300"
                />
                <span>
                  Tout sélectionner ({filteredTickets.length} affiché{filteredTickets.length > 1 ? 's' : ''})
                </span>
              </label>
              {selectedTicketIds.length > 0 && (
                <span className="text-sky-700 dark:text-sky-400 font-semibold font-mono-tabular">
                  {selectedTicketIds.length} sélectionné{selectedTicketIds.length > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {selectedTicketIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBulkAction('mark_read')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                >
                  <MailOpen className="w-3.5 h-3.5 text-emerald-600" /> Marquer lu
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBulkAction('mark_unread')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                >
                  <Mail className="w-3.5 h-3.5 text-sky-600" /> Marquer non lu
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBulkAction('set_status', { status: 'in_progress' })}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                >
                  En cours
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBulkAction('set_status', { status: 'resolved' })}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  Résolu
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBulkAction('set_status', { status: 'closed' })}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleBulkAction('set_priority', { priority: 'urgent' })}
                  className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-semibold"
                >
                  Urgent
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTicketIds([])}
                  className="px-2 py-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Filter className="w-3 h-3" /> Cochez plusieurs tickets pour des actions groupées.
              </div>
            )}
          </div>

          {/* Master-Detail Split Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Compact Scrollable Ticket List */}
            <div className="xl:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              {filteredTickets.length === 0 ? (
                <div className="p-8 text-center text-slate-500 space-y-2">
                  <p>Aucun ticket ne correspond aux filtres sélectionnés.</p>
                  {hasActiveFilter && (
                    <button type="button" onClick={resetFilters} className="text-sky-700 dark:text-sky-400 underline font-semibold">
                      Réinitialiser les filtres
                    </button>
                  )}
                </div>
              ) : (
                <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTickets.map((t) => {
                    const isSelected = activeTicket?.id === t.id;
                    const isChecked = selectedTicketIds.includes(t.id);
                    const isUnread = t.isReadByAdmin === false;
                    const normCat = normalizeCat(t.category);
                    const attachCount = t.attachments?.length || 0;

                    return (
                      <div
                        key={t.id}
                        className={`flex items-start gap-2.5 px-3 py-2.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50/90 dark:bg-sky-950/30'
                            : isUnread
                              ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              : 'bg-slate-50/40 dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                        onClick={() => handleSelectTicket(t)}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleTicketCheckbox(t.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Sélectionner ${t.subject}`}
                          className="mt-1 rounded border-slate-300 shrink-0"
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isUnread && (
                                <span
                                  className="w-2 h-2 rounded-full bg-sky-600 shrink-0"
                                  title="Non lu"
                                />
                              )}
                              <span
                                className={`truncate text-xs ${
                                  isUnread
                                    ? 'font-bold text-slate-950 dark:text-white'
                                    : 'font-medium text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {t.subject}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono-tabular text-slate-500 shrink-0">
                              {toLocalTimeStr(t.createdAt)} · {toLocalDateStr(t.createdAt).slice(5)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate">
                              {t.creatorName || t.creatorEmail || t.organizationName} ·{' '}
                              {CATEGORY_LABELS[normCat] || normCat}
                              {t.professionTarget ? ` (${t.professionTarget})` : ''}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0 font-medium">
                              {attachCount > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-400 font-mono-tabular"
                                  title={`${attachCount} image(s) jointe(s)`}
                                >
                                  <Paperclip className="w-3 h-3" />
                                  {attachCount}
                                </span>
                              )}
                              <span
                                className={
                                  t.priority === 'urgent'
                                    ? 'text-red-600 dark:text-red-400 font-semibold'
                                    : t.priority === 'high'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : ''
                                }
                              >
                                {PRIORITY_LABELS[t.priority] || t.priority}
                              </span>
                              <span>·</span>
                              <span
                                className={
                                  t.status === 'resolved'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : t.status === 'closed'
                                      ? 'text-slate-400'
                                      : 'text-sky-700 dark:text-sky-400'
                                }
                              >
                                {STATUS_LABELS[t.status] || t.status}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Inspector Panel */}
            <div className="xl:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              {!activeTicket ? (
                <div className="py-16 text-center text-slate-500 space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Sélectionnez un ticket dans la liste
                  </div>
                  <p className="text-[11px]">
                    Consultez les détails, prévisualisez ou téléchargez les images et répondez directement.
                  </p>
                </div>
              ) : (
                <>
                  {/* Ticket Inspector Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {activeTicket.subject}
                        </h2>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {STATUS_LABELS[activeTicket.status] || activeTicket.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {activeTicket.creatorName || 'Utilisateur'}
                        </span>
                        {activeTicket.creatorEmail && <span>({activeTicket.creatorEmail})</span>}
                        <span>· {activeTicket.organizationName}</span>
                        <span>· {CATEGORY_LABELS[normalizeCat(activeTicket.category)] || activeTicket.category}</span>
                        {activeTicket.professionTarget && (
                          <span className="text-sky-700 dark:text-sky-400 font-medium">
                            ({activeTicket.professionTarget})
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          · <Clock className="w-3 h-3" /> {formatDateTimeShort(activeTicket.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void markSingleTicketReadState(
                            activeTicket,
                            activeTicket.isReadByAdmin === false,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                      >
                        {activeTicket.isReadByAdmin === false ? (
                          <>
                            <MailOpen className="w-3.5 h-3.5 text-emerald-600" /> Marquer lu
                          </>
                        ) : (
                          <>
                            <Mail className="w-3.5 h-3.5 text-sky-600" /> Marquer non lu
                          </>
                        )}
                      </button>

                      <select
                        aria-label="Changer priorité"
                        value={activeTicket.priority}
                        onChange={(e) =>
                          void handleQuickTicketPatch(activeTicket, { priority: e.target.value })
                        }
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                      >
                        <option value="low">Priorité : Basse</option>
                        <option value="normal">Priorité : Normale</option>
                        <option value="high">Priorité : Haute</option>
                        <option value="urgent">Priorité : Urgent</option>
                      </select>

                      <select
                        aria-label="Changer statut"
                        value={activeTicket.status}
                        onChange={(e) =>
                          void handleQuickTicketPatch(activeTicket, { status: e.target.value })
                        }
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                      >
                        <option value="open">Statut : Ouvert</option>
                        <option value="in_progress">Statut : En cours</option>
                        <option value="resolved">Statut : Résolu</option>
                        <option value="closed">Statut : Fermé</option>
                      </select>
                    </div>
                  </div>

                  {/* Description & Images */}
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                      {activeTicket.description}
                    </div>

                    <SupportTicketAttachmentsList
                      organizationId={activeTicket.organizationId}
                      attachments={activeTicket.attachments}
                      title="Aperçu & téléchargement des images jointes"
                    />
                  </div>

                  {/* Conversation Thread */}
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <span>Historique des échanges ({activeTicket.replies.length})</span>
                      <span className="font-normal normal-case">
                        {activeTicket.isReadByUser === false
                          ? 'Client : réponse non encore lue'
                          : 'Client : à jour'}
                      </span>
                    </div>

                    {activeTicket.replies.length === 0 ? (
                      <p className="text-slate-500 text-[11px]">
                        Aucune réponse enregistrée pour ce ticket.
                      </p>
                    ) : (
                      <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                        {activeTicket.replies.map((r) => (
                          <div
                            key={r.id}
                            className={`p-3 rounded-lg border text-xs ${
                              r.isInternalNote
                                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-200'
                                : r.authorRole === 'admin'
                                  ? 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200 dark:border-sky-900/50 text-slate-900 dark:text-slate-100'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {r.authorName}
                                {r.isInternalNote
                                  ? ' · Note interne'
                                  : r.authorRole === 'admin'
                                    ? ' · Support Admin'
                                    : ' · Client'}
                              </span>
                              <span className="font-mono-tabular">
                                {formatDateTimeShort(r.createdAt)}
                              </span>
                            </div>
                            <p className="whitespace-pre-line">{r.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Admin Reply Form */}
                  <form
                    onSubmit={handleSendReply}
                    className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800"
                  >
                    <textarea
                      rows={3}
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value)}
                      placeholder="Rédigez votre réponse officielle au client ou une note interne..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          aria-label="Statut après réponse"
                          value={replyStatus}
                          onChange={(e) => setReplyStatus(e.target.value as any)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="open">Laisser ouvert</option>
                          <option value="in_progress">En cours</option>
                          <option value="resolved">Marquer Résolu</option>
                          <option value="closed">Fermer le ticket</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={replyInternal}
                            onChange={(e) => setReplyInternal(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>Note interne (masquée au client)</span>
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={busy || !replyContent.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Envoyer</span>
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLASSIFIED IMAGES GALLERY */}
      {subTab === 'images' && (
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={imageSearch}
                  onChange={(e) => setImageSearch(e.target.value)}
                  placeholder="Filtrer par fichier, métier, ticket, client..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <select
                value={imageCategoryFilter}
                onChange={(e) => setImageCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Toutes catégories</option>
                <option value="profession">Métier</option>
                <option value="technical">Technique</option>
                <option value="billing">Facturation</option>
                <option value="security">Sécurité</option>
                <option value="general">Général</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Classer par :</span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
                {(
                  [
                    { id: 'category', label: 'Catégorie' },
                    { id: 'profession', label: 'Métier / Agent' },
                    { id: 'organization', label: 'Organisation' },
                    { id: 'date', label: 'Date' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setImageGroupBy(mode.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                      imageGroupBy === mode.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {groupedImages.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-slate-500">
              Aucune image jointe trouvée dans les tickets.
            </div>
          ) : (
            <div className="space-y-5">
              {groupedImages.map(([groupTitle, items]) => (
                <div key={groupTitle} className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {groupTitle}
                    </h2>
                    <span className="text-[11px] font-mono-tabular text-slate-500">
                      {items.length} image{items.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {items.map((item) => (
                      <ClassifiedImageCard
                        key={item.key}
                        item={item}
                        onPreview={(url, selectedItem) => setGalleryPreview({ url, item: selectedItem })}
                        onOpenTicket={(ticket) => {
                          setSubTab('tickets');
                          handleSelectTicket(ticket);
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {galleryPreview && (
            <SupportAttachmentPreviewModal
              url={galleryPreview.url}
              organizationId={galleryPreview.item.ticket.organizationId}
              attachment={galleryPreview.item.attachment}
              subtitle={`${galleryPreview.item.ticket.subject} · ${
                galleryPreview.item.ticket.creatorName ||
                galleryPreview.item.ticket.creatorEmail ||
                galleryPreview.item.ticket.organizationName
              } · ${galleryPreview.item.dateStr} ${galleryPreview.item.timeStr}`}
              onClose={() => setGalleryPreview(null)}
            />
          )}
        </div>
      )}

      {/* TAB 3: PUBLIC CONTACT MESSAGES */}
      {subTab === 'contacts' && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h2 className="text-sm font-bold">Messages Contact Site Public ({contactMessages.length})</h2>
          {contactMessages.length === 0 ? (
            <p className="text-slate-500">Aucun message reçu via le formulaire public.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {contactMessages.map((m) => (
                <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      {m.subject} · <span className="text-slate-500">{m.senderName} ({m.senderEmail})</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">{m.message}</p>
                  </div>
                  <select
                    value={m.status}
                    onChange={async (e) => {
                      await apiFetch(`/api/admin/super/support/contacts/${encodeURIComponent(m.id)}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ organizationId, status: e.target.value }),
                        confirmTitle: 'Mettre à jour ce message',
                        confirmDescription: `Passer au statut ${e.target.value}.`,
                        successMessage: 'Message mis à jour.',
                      });
                      await onReloadSupport();
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="new">Nouveau</option>
                    <option value="in_progress">En cours</option>
                    <option value="resolved">Traité</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HELP CENTER ARTICLES */}
      {subTab === 'articles' && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Articles & Guides du Centre d’Aide ({helpArticles.length})</h2>
            <button
              type="button"
              onClick={() =>
                setEditingArticle({
                  title: '',
                  category: 'Guide',
                  body: '',
                  isPublished: true,
                  sortOrder: (helpArticles.length + 1) * 10,
                })
              }
              className="px-3 py-1.5 rounded-lg bg-sky-700 text-white font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Nouvel article
            </button>
          </div>

          {editingArticle && (
            <form onSubmit={handleSaveHelpArticle} className="p-4 rounded-lg border border-sky-400/50 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Titre du guide"
                  value={editingArticle.title || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Catégorie"
                  value={editingArticle.category || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, category: e.target.value })}
                  className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <textarea
                rows={3}
                required
                placeholder="Contenu explicatif affiché aux utilisateurs..."
                value={editingArticle.body || ''}
                onChange={(e) => setEditingArticle({ ...editingArticle, body: e.target.value })}
                className="w-full px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="px-3.5 py-1.5 rounded bg-sky-700 text-white font-semibold">
                  Publier
                </button>
                <button type="button" onClick={() => setEditingArticle(null)} className="px-3 py-1.5 rounded border border-slate-300">
                  Annuler
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {helpArticles.map((art) => (
              <div key={art.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">{art.title}</div>
                <p className="text-slate-500 line-clamp-3">{art.body}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditingArticle(art)} className="text-sky-700 hover:underline">
                    Éditer
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(
                        `/api/admin/super/help-articles/${encodeURIComponent(art.id)}?organizationId=${encodeURIComponent(organizationId)}`,
                        {
                          method: 'DELETE',
                          confirmTitle: 'Supprimer cet article',
                          confirmDescription: `Supprimer « ${art.title} »`,
                          successMessage: 'Article supprimé.',
                        },
                      );
                      await onReloadSupport();
                    }}
                    className="text-red-600 hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
