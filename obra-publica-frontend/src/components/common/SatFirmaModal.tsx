import React, { useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  X,
  Mail,
  Lock,
  BadgeCheck,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { isValidEmail } from '../../utils/validators';
import { ApiError } from '../../services/api';
import { OPERATIONAL_SIGNER_ROLES } from '../../types/obra.types';

export interface SatFirmaPayload {
  correo_confirmacion: string;
  password_confirmacion: string;
  motivo?: string;
}

export interface SatFirmaSummaryItem {
  label: string;
  value: string;
}

interface SatFirmaModalProps {
  open: boolean;
  title: string;
  description: string;
  summaryItems?: SatFirmaSummaryItem[];
  warningMessages?: string[];
  confirmLabel?: string;
  tone?: 'brand' | 'danger' | 'warning';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onCancel: () => void;
  onSign: (payload: SatFirmaPayload) => Promise<void>;
}

const SatFirmaModalInner: React.FC<Omit<SatFirmaModalProps, 'open'>> = ({
  title,
  description,
  summaryItems = [],
  warningMessages = [],
  confirmLabel = 'Autorizar y firmar',
  tone = 'brand',
  requireReason = false,
  reasonLabel = 'Observaciones / motivo técnico',
  reasonPlaceholder = 'Describe los fundamentos técnicos y normativos de la decisión...',
  onCancel,
  onSign,
}) => {
  const { user } = useAuth();
  const [correo, setCorreo] = useState(user?.correo ?? '');
  const [password, setPassword] = useState('');
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOperationalSigner =
    user !== null &&
    (OPERATIONAL_SIGNER_ROLES as readonly string[]).includes(user.rol);

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-danger-solid hover:bg-rose-700 text-white'
      : tone === 'warning'
      ? 'bg-warn-solid hover:bg-amber-700 text-white'
      : 'bg-brand hover:bg-brand-hover text-white';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const correoNorm = correo.trim().toLowerCase();
    if (requireReason && !motivo.trim()) {
      setError('Debes capturar las observaciones o el motivo antes de sellar.');
      return;
    }

    if (!isValidEmail(correoNorm)) {
      setError('Captura un correo electrónico de confirmación válido.');
      return;
    }

    if (!password) {
      setError('Ingresa tu contraseña de acceso para autorizar la firma electrónica SAT.');
      return;
    }

    setSubmitting(true);
    try {
      await onSign({
        correo_confirmacion: correoNorm,
        password_confirmacion: password,
        motivo: requireReason ? motivo.trim() : undefined,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError(
            err.detail?.trim() ||
              'Credenciales de confirmación incorrectas. Verifica tu correo y contraseña.'
          );
        } else if (err.status === 502) {
          setError(
            err.detail?.trim()
              ? `Servicio externo de firma (SAT) no disponible: ${err.detail.trim()}`
              : 'No se pudo conectar con el servicio externo de firma electrónica (SAT). Intenta nuevamente.'
          );
        } else if (err.status >= 500) {
          setError(
            err.detail?.trim() || 'Error interno del servidor al procesar la operación.'
          );
        } else {
          setError(
            err.detail?.trim() || 'No se pudo completar la operación en el servidor.'
          );
        }
      } else if (err instanceof Error && err.message.trim()) {
        setError(err.message.trim());
      } else {
        setError('Error interno del servidor al procesar la operación.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sat-firma-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => !submitting && onCancel()}
    >
      <div
        className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                tone === 'danger'
                  ? 'bg-danger-bg text-danger-fg'
                  : tone === 'warning'
                  ? 'bg-warn-bg text-warn-fg'
                  : 'bg-info-bg text-accent'
              }`}
            >
              {tone === 'danger' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 id="sat-firma-modal-title" className="text-sm font-semibold text-fg">
                {title}
              </h3>
              <p className="text-[11px] text-fg-muted">
                Firma electrónica verificada contra servicio SAT
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Cerrar modal"
            className="text-fg-muted hover:text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-fg-soft leading-relaxed">{description}</p>

        {/* Resumen de la operación a sellar */}
        {summaryItems.length > 0 && (
          <div className="p-3 rounded-lg bg-canvas border border-line space-y-1.5 text-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
              Resumen de la operación a sellar
            </p>
            <div className="divide-y divide-line">
              {summaryItems.map((item) => (
                <div
                  key={item.label}
                  className="py-1.5 flex items-center justify-between gap-3"
                >
                  <span className="text-fg-muted">{item.label}</span>
                  <span className="font-semibold text-fg text-right">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Advertencias normativas (p. ej. pruebas de laboratorio rechazadas) */}
        {warningMessages.length > 0 && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-warn-bg border border-warn-line text-warn-fg space-y-1.5 text-xs"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Advertencias de calidad detectadas en la obra</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {warningMessages.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 text-xs">
          {requireReason && (
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-fg-soft">
                {reasonLabel} *
              </label>
              <textarea
                rows={3}
                disabled={submitting}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder={reasonPlaceholder}
                className="w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-xs text-fg focus:border-brand disabled:opacity-60"
              />
            </div>
          )}

          {/* Credenciales de confirmación SAT */}
          <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-fg inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                Confirmación de identidad (SAT)
              </span>
              {user?.rfc ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-info-bg text-accent font-mono text-[10px] font-semibold">
                  <BadgeCheck className="w-3 h-3" />
                  RFC: {user.rfc}
                </span>
              ) : (
                isOperationalSigner && (
                  <span className="text-[10px] font-semibold text-warn-fg">
                    Sin RFC en perfil (puede ser requerido por SAT)
                  </span>
                )
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="sat-correo" className="block text-[11px] font-medium text-fg-soft">
                Correo de confirmación *
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="sat-correo"
                  type="email"
                  autoComplete="username"
                  disabled={submitting}
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="usuario@obra.gob.mx"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-line-strong bg-surface text-xs text-fg focus:border-brand disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sat-password" className="block text-[11px] font-medium text-fg-soft">
                Contraseña de confirmación *
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="sat-password"
                  type="password"
                  autoComplete="current-password"
                  disabled={submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Contraseña de tu cuenta"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-line-strong bg-surface text-xs text-fg focus:border-brand disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-line">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-line-strong text-fg-soft hover:bg-subtle cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${confirmBtnClass}`}
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? 'Sellando con SAT...' : confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SatFirmaModal: React.FC<SatFirmaModalProps> = ({ open, ...rest }) => {
  if (!open) return null;
  return <SatFirmaModalInner key={rest.title} {...rest} />;
};
