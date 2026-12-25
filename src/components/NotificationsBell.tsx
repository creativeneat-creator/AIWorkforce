import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  UserNotificationCtaAction,
  UserNotificationRecord,
} from '../shared/genuisSeoBridgeTypes';
import { apiFetch } from '../lib/supabaseClient';

interface NotificationsBellProps {
  organizationId: string;
  onAction?: (action: UserNotificationCtaAction) => void;
}

function severityIcon(severity: UserNotificationRecord['severity']) {
  if (severity === 'success') return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />;
  if (severity === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />;
  if (severity === 'critical') return <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />;
  return <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />;
}

export const NotificationsBell: React.FC<NotificationsBellProps> = ({
  organizationId,
  onAction,
}) => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastItem, setToastItem] = useState<UserNotificationRecord | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const firstLoadRef = useRef(true);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!organizationId) return;
    try {
      const res = await apiFetch<{
        ok: boolean;
        notifications: UserNotificationRecord[];
        unreadCount: number;
      }>(`/api/genuis-seo-bridge/notifications?organizationId=${encodeURIComponent(organizationId)}&limit=25`);

      const items = res.notifications || [];
      setNotifications(items);
      setUnreadCount(Number(res.unreadCount || 0));

      if (firstLoadRef.current) {
        for (const item of items) seenIdsRef.current.add(item.id);
        firstLoadRef.current = false;
      } else {
        const newestUnread = items.find((n) => !n.readAt && !seenIdsRef.current.has(n.id));
        for (const item of items) seenIdsRef.current.add(item.id);
        if (newestUnread) {
          setToastItem(newestUnread);
        }
      }
    } catch {
      // Silencieux en cas d'indisponibilité passagère
    }
  }, [organizationId]);

  useEffect(() => {
    firstLoadRef.current = true;
    seenIdsRef.current.clear();
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  // Auto-fermeture douce du toast (max 1 à la fois, 6 s)
  useEffect(() => {
    if (!toastItem) return;
    const t = window.setTimeout(() => setToastItem(null), 6000);
    return () => window.clearTimeout(t);
  }, [toastItem]);

  // Fermeture au clic extérieur
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  async function handleMarkRead(item: UserNotificationRecord) {
    if (!item.readAt) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void apiFetch(`/api/genuis-seo-bridge/notifications/${encodeURIComponent(item.id)}/read`, {
        method: 'PATCH',
        skipConfirm: true,
        body: JSON.stringify({ organizationId }),
      }).catch(() => undefined);
    }
  }

  async function handleMarkAllRead() {
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })));
    setUnreadCount(0);
    void apiFetch('/api/genuis-seo-bridge/notifications/read-all', {
      method: 'POST',
      skipConfirm: true,
      body: JSON.stringify({ organizationId }),
    }).catch(() => undefined);
  }

  async function handleDismiss(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    const removed = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (removed && !removed.readAt) setUnreadCount((c) => Math.max(0, c - 1));
    void apiFetch(
      `/api/genuis-seo-bridge/notifications/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`,
      { method: 'DELETE', skipConfirm: true },
    ).catch(() => undefined);
  }

  function handleCta(item: UserNotificationRecord) {
    void handleMarkRead(item);
    setOpen(false);
    setToastItem(null);
    if (item.ctaAction && onAction) {
      onAction(item.ctaAction);
    }
  }

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            if (!open) void loadNotifications();
          }}
          title="Notifications & alertes"
          aria-label="Notifications et alertes"
          className="relative w-8 h-8 sm:w-auto sm:h-auto sm:p-2 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-xs">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-[320px] sm:w-[370px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden z-40">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Notifications</span>
                {unreadCount > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {unreadCount} nouvelle{unreadCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Tout lire
                </button>
              )}
            </div>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <div className="py-10 px-5 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1">
                  <p className="font-medium text-slate-700 dark:text-slate-300">Aucune notification</p>
                  <p>Vos alertes de trafic, audits et nouveaux sites reliés s’afficheront ici.</p>
                </div>
              ) : (
                notifications.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => void handleMarkRead(item)}
                    className={`p-3.5 transition-colors cursor-pointer ${
                      item.readAt
                        ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        : 'bg-indigo-50/45 dark:bg-indigo-950/20 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/35'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {severityIcon(item.severity)}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.title}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => void handleDismiss(e, item.id)}
                            aria-label="Masquer"
                            className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.body}
                        </p>
                        {item.ctaLabel && item.ctaAction && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCta(item);
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {item.ctaLabel}
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Toast discret flottant (max 1 à la fois, auto-dismiss 6 s) */}
      {toastItem && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-4 space-y-2">
          <div className="flex items-start gap-2.5">
            {severityIcon(toastItem.severity)}
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {toastItem.title}
                </span>
                <button
                  type="button"
                  onClick={() => setToastItem(null)}
                  aria-label="Fermer la notification"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {toastItem.body}
              </p>
              {toastItem.ctaLabel && toastItem.ctaAction && (
                <button
                  type="button"
                  onClick={() => handleCta(toastItem)}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {toastItem.ctaLabel}
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
