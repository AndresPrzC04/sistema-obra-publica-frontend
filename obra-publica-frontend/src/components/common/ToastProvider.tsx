import React, { useCallback, useState } from 'react';
import { CheckCircle2, ShieldAlert, AlertTriangle, Info, X } from 'lucide-react';
import {
  ToastContext,
  type ToastItem,
  type ToastType,
} from '../../context/toastContextObject';

export type { ToastItem, ToastType };

const AUTO_DISMISS_MS = 6500;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 5));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, AUTO_DISMISS_MS);
    },
    []
  );

  const notifySuccess = useCallback(
    (operation: string, message: string) => {
      notify({ type: 'success', operation, message });
    },
    [notify]
  );

  const notifyError = useCallback(
    (operation: string, message: string) => {
      notify({ type: 'error', operation, message });
    },
    [notify]
  );

  return (
    <ToastContext.Provider value={{ notify, notifySuccess, notifyError, dismissToast }}>
      {children}

      {/* Contenedor global de notificaciones (RNF-USA-06) */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isWarning = toast.type === 'warning';
          const isSuccess = toast.type === 'success';

          const styleClass = isError
            ? 'bg-danger-bg border-danger-line text-danger-fg'
            : isWarning
            ? 'bg-warn-bg border-warn-line text-warn-fg'
            : isSuccess
            ? 'bg-ok-bg border-ok-line text-ok-fg'
            : 'bg-info-bg border-info-line text-info-fg';

          const Icon = isError
            ? ShieldAlert
            : isWarning
            ? AlertTriangle
            : isSuccess
            ? CheckCircle2
            : Info;

          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-lg text-xs flex items-start justify-between gap-2.5 ${styleClass}`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold leading-tight">{toast.operation}</p>
                  <p className="text-[11px] opacity-90 break-words">{toast.message}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar notificación"
                onClick={() => dismissToast(toast.id)}
                className="p-0.5 opacity-80 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
