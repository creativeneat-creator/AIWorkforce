import React, { useEffect, useState } from 'react';
import { Cloud, Download, Image as ImageIcon, Loader2, Maximize2, X } from 'lucide-react';
import type { SupportTicketAttachment } from '../shared/types';
import {
  apiFetch,
  getPlatformSessionToken,
  getSupabaseBrowserClient,
} from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';

async function resolveAuthHeader(): Promise<string | null> {
  const mem = getPlatformSessionToken();
  if (mem) return `Bearer ${mem}`;
  const sb = getSupabaseBrowserClient();
  if (sb) {
    const { data } = await sb.auth.getSession();
    if (data.session?.access_token) return `Bearer ${data.session.access_token}`;
  }
  return null;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

export async function downloadSupportAttachment(
  organizationId: string,
  attachment: SupportTicketAttachment,
): Promise<void> {
  const res = await apiFetch<{
    mode: 'signed_url' | 'binary';
    signedUrl?: string;
    url?: string;
    filename?: string;
  }>(
    `/api/phase711/support/attachment/${encodeURIComponent(attachment.id)}?organizationId=${encodeURIComponent(organizationId)}&format=json&download=1`,
    { skipConfirm: true },
  );

  const safeFilename = attachment.filename || res.filename || 'piece-jointe.png';

  if (res.mode === 'signed_url' && res.signedUrl) {
    try {
      const signedResp = await fetch(res.signedUrl);
      if (signedResp.ok) {
        const blob = await signedResp.blob();
        triggerBlobDownload(blob, safeFilename);
        emitGlobalToast({
          type: 'success',
          title: 'Image téléchargée',
          message: safeFilename,
        });
        return;
      }
    } catch {
      // Fallback direct download anchor if CORS prevents fetch() on signed R2 URL
    }
    const anchor = document.createElement('a');
    anchor.href = res.signedUrl;
    anchor.download = safeFilename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    emitGlobalToast({
      type: 'success',
      title: 'Téléchargement lancé',
      message: safeFilename,
    });
    return;
  }

  if (res.mode === 'binary' && res.url) {
    const authHeader = await resolveAuthHeader();
    const imgRes = await fetch(res.url, {
      credentials: 'include',
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    if (!imgRes.ok) {
      throw new Error('Impossible de télécharger cette image.');
    }
    const blob = await imgRes.blob();
    triggerBlobDownload(blob, safeFilename);
    emitGlobalToast({
      type: 'success',
      title: 'Image téléchargée',
      message: safeFilename,
    });
    return;
  }

  throw new Error('Lien de téléchargement indisponible.');
}

export function useSupportAttachmentSrc(
  organizationId: string,
  attachmentId: string,
): { src: string | null; failed: boolean } {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;
    setSrc(null);
    setFailed(false);

    (async () => {
      try {
        const res = await apiFetch<{
          mode: 'signed_url' | 'binary';
          signedUrl?: string;
          url?: string;
        }>(
          `/api/phase711/support/attachment/${encodeURIComponent(attachmentId)}?organizationId=${encodeURIComponent(organizationId)}&format=json`,
          { skipConfirm: true },
        );
        if (!active) return;
        if (res.mode === 'signed_url' && res.signedUrl) {
          setSrc(res.signedUrl);
          return;
        }
        if (res.mode === 'binary' && res.url) {
          const authHeader = await resolveAuthHeader();
          const imgRes = await fetch(res.url, {
            credentials: 'include',
            headers: authHeader ? { Authorization: authHeader } : undefined,
          });
          if (!imgRes.ok) throw new Error('Chargement image impossible');
          const blob = await imgRes.blob();
          const blobUrl = URL.createObjectURL(blob);
          objectUrlToRevoke = blobUrl;
          if (active) setSrc(blobUrl);
        }
      } catch {
        if (active) setFailed(true);
      }
    })();

    return () => {
      active = false;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [organizationId, attachmentId]);

  return { src, failed };
}

export const SupportAttachmentPreviewModal: React.FC<{
  url: string;
  organizationId: string;
  attachment: SupportTicketAttachment;
  subtitle?: string;
  onClose: () => void;
}> = ({ url, organizationId, attachment, subtitle, onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const kb = Math.max(1, Math.round(attachment.sizeBytes / 1024));

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadSupportAttachment(organizationId, attachment);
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
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs">
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {attachment.filename} ·{' '}
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{kb} Ko</span>
              {attachment.storageProvider === 'cloudflare_r2' && (
                <span className="ml-1.5 inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                  · <Cloud className="w-3 h-3" /> R2
                </span>
              )}
            </div>
            {subtitle && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {subtitle}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold transition-colors"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Télécharger l’image</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              aria-label="Fermer l’aperçu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center max-h-[78vh] overflow-auto">
          <img
            src={url}
            alt={attachment.filename}
            className="max-w-full max-h-[70vh] rounded-lg object-contain"
          />
        </div>
      </div>
    </div>
  );
};

const AttachmentThumbItem: React.FC<{
  organizationId: string;
  attachment: SupportTicketAttachment;
  onPreview: (url: string, attachment: SupportTicketAttachment) => void;
}> = ({ organizationId, attachment, onPreview }) => {
  const { src, failed } = useSupportAttachmentSrc(organizationId, attachment.id);
  const [downloading, setDownloading] = useState(false);

  const kb = Math.max(1, Math.round(attachment.sizeBytes / 1024));

  async function handleQuickDownload(e: React.MouseEvent) {
    e.stopPropagation();
    setDownloading(true);
    try {
      await downloadSupportAttachment(organizationId, attachment);
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Téléchargement impossible',
        message: err?.message || 'Erreur réseau.',
      });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="group flex items-center gap-1.5 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-sky-400 transition-colors max-w-[260px]">
      <button
        type="button"
        onClick={() => src && onPreview(src, attachment)}
        disabled={!src}
        className="flex items-center gap-2 text-left min-w-0 flex-1"
        title={`Aperçu · ${attachment.filename} (${kb} Ko)`}
      >
        <div className="w-10 h-10 rounded-md overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 flex items-center justify-center relative">
          {src ? (
            <>
              <img
                src={src}
                alt={attachment.filename}
                className="w-full h-full object-cover"
                loading="lazy"
              />
              <span className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Maximize2 className="w-3.5 h-3.5 text-white" />
              </span>
            </>
          ) : failed ? (
            <ImageIcon className="w-4 h-4 text-slate-400" />
          ) : (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">
            {attachment.filename}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <span className="font-mono-tabular">{kb} Ko</span>
            {attachment.storageProvider === 'cloudflare_r2' && (
              <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                · <Cloud className="w-2.5 h-2.5" /> R2
              </span>
            )}
          </div>
        </div>
      </button>
      <button
        type="button"
        disabled={downloading}
        onClick={handleQuickDownload}
        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-300 transition-colors shrink-0"
        title={`Télécharger ${attachment.filename}`}
        aria-label={`Télécharger ${attachment.filename}`}
      >
        {downloading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
};

export const SupportTicketAttachmentsList: React.FC<{
  organizationId: string;
  attachments?: SupportTicketAttachment[];
  title?: string;
}> = ({ organizationId, attachments, title }) => {
  const [modalImage, setModalImage] = useState<{
    url: string;
    attachment: SupportTicketAttachment;
  } | null>(null);

  if (!attachments || attachments.length === 0) return null;

  return (
    <div className="space-y-1.5 pt-1">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title || `Images jointes (${attachments.length})`}
      </div>
      <div className="flex flex-wrap gap-2">
        {attachments.map((att) => (
          <AttachmentThumbItem
            key={att.id}
            organizationId={organizationId}
            attachment={att}
            onPreview={(url, item) => setModalImage({ url, attachment: item })}
          />
        ))}
      </div>

      {modalImage && (
        <SupportAttachmentPreviewModal
          url={modalImage.url}
          organizationId={organizationId}
          attachment={modalImage.attachment}
          onClose={() => setModalImage(null)}
        />
      )}
    </div>
  );
};
