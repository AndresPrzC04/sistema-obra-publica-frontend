import { createContext } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  operation: string;
  message: string;
}

export interface ToastContextValue {
  notify: (toast: Omit<ToastItem, 'id'>) => void;
  notifySuccess: (operation: string, message: string) => void;
  notifyError: (operation: string, message: string) => void;
  dismissToast: (id: string) => void;
}

export const ToastContext = createContext<ToastContextValue | undefined>(undefined);
