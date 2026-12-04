import { useContext } from 'react';
import {
  ToastContext,
  type ToastContextValue,
  type ToastItem,
  type ToastType,
} from '../context/toastContextObject';

export type { ToastContextValue, ToastItem, ToastType };

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe utilizarse dentro de un ToastProvider');
  }
  return ctx;
}
