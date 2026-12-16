import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import {
  registerFeedbackHost,
  type ConfirmRequestPayload,
  type ToastPayload,
} from '../lib/actionConfirmBus';

interface PendingConfirmation extends ConfirmRequestPayload {
  resolve: (value: boolean) => void;
}

export const GlobalFeedbackHost: React.FC = () => {
  const [queue, setQueue] = useState<PendingConfirmation[]>([]);
  const [toasts, setToasts] = useState<(ToastPayload & { id: string })[]>([]);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);

  const activeConfirm = queue[0] || null;

  useEffect(() => {
    registerFeedbackHost({
      confirm: (payload) =>
        new Promise<boolean>((resolve) => {
          setQueue((prev) => [...prev, { ...payload, resolve }]);
        }),
      toast: (payload) => {
        const id = payload.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setToasts((prev) => [...prev.slice(-4), { ...payload, id }]);
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, payload.type === 'error' ? 7000 : 4500);
      },
    });
    return () => registerFeedbackHost(null);
  }, []);

  useEffect(() => {
    if (activeConfirm) {
      const id = window.setTimeout(() => confirmButtonRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [activeConfirm?.title, activeConfirm?.description]);

  function resolveCurrent(accepted: boolean) {
    setQueue((prev) => {
      const [first, ...rest] = prev;
      if (first) first.resolve(accepted);
      return rest;
    });
  }

  return (
    <>
      {/* Global Notification Toasts (Preceding / Progress / Success / Error) */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[210] flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const borderColor =
            toast.type === 'success'
              ? 'border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900'
              : toast.type === 'error'
                ? 'border-red-300 dark:border-red-800 bg-white dark:bg-slate-900'
                : toast.type === 'warning'
                  ? 'border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900'
                  : 'border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900';
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? ShieldAlert
                : toast.type === 'warning'
                  ? AlertTriangle
                  : Info;
          const iconColor =
            toast.type === 'success'
              ? 'text-emerald-600 dark:text-emerald-400'
              : toast.type === 'error'
                ? 'text-red-600 dark:text-red-400'
                : toast.type === 'warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-sky-600 dark:text-sky-400';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto p-3.5 rounded-xl border shadow-lg flex items-start gap-3 studio-enter ${borderColor}`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="flex-1 min-w-0 text-xs">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {toast.title}
                </div>
                {toast.message && (
                  <div className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {toast.message}
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Fermer la notification"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Global Pre-Action Confirmation Dialog */}
      {activeConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-confirm-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              resolveCurrent(false);
            }
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 studio-enter">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  activeConfirm.tone === 'danger'
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                    : 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400'
                }`}
              >
                {activeConfirm.tone === 'danger' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Confirmation requise avant exécution
                </div>
                <h3
                  id="global-confirm-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  {activeConfirm.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => resolveCurrent(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {activeConfirm.cancelLabel || 'Annuler'}
              </button>
              <button
                ref={confirmButtonRef}
                type="button"
                onClick={() => resolveCurrent(true)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                  activeConfirm.tone === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-sky-700 hover:bg-sky-800'
                }`}
              >
                {activeConfirm.confirmLabel || 'Confirmer et exécuter'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
