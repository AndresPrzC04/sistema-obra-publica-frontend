import React, { useState } from 'react';
import { HardHat, Lock, Mail, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SESSION_EXPIRED_MESSAGE } from '../services/api';
import type { UserRole } from '../types/obra.types';

interface LoginPageProps {
  onLoginSuccess: (role: UserRole) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { login, sessionExpired, sessionExpiredMessage } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = email.trim().toLowerCase();
    const errs: Record<string, string> = {};
    if (!normalized || !normalized.includes('@')) {
      errs.email = 'Ingresa un correo electrónico institucional o empresarial válido.';
    }
    if (!password) {
      errs.password = 'Ingresa tu contraseña para iniciar sesión.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const assignedRole = await login(normalized, password);
      onLoginSuccess(assignedRole);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión. Verifica tus credenciales e intenta nuevamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas p-4">
      <div className="max-w-md w-full bg-surface rounded-2xl shadow-sm border border-line p-7 space-y-6">
        {/* Marca */}
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-brand flex items-center justify-center text-white shrink-0">
            <HardHat className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-fg leading-tight">
              OBRA
            </h1>
            <p className="text-xs text-fg-muted">
              Sistema de Gestión y Auditoría de Obra Pública
            </p>
          </div>
        </div>

        {/* Aviso de expiración de sesión (HTTP 401 o inactividad RNF-SEG-05) */}
        {sessionExpired && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-lg bg-warn-bg border border-warn-line text-warn-fg text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{sessionExpiredMessage ?? SESSION_EXPIRED_MESSAGE}</span>
          </div>
        )}

        {/* Formulario institucional */}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-medium text-fg-soft">
              Correo electrónico institucional o contratista
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                disabled={submitting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((p) => ({ ...p, email: '' }));
                }}
                placeholder="usuario@obra.gob.mx"
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg bg-canvas border border-line-strong text-fg focus:border-brand disabled:opacity-60"
              />
            </div>
            {fieldErrors.email && (
              <p className="text-[11px] text-danger-fg">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-xs font-medium text-fg-soft">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                disabled={submitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, password: '' }));
                }}
                placeholder="Ingresa tu contraseña"
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg bg-canvas border border-line-strong text-fg focus:border-brand disabled:opacity-60"
              />
            </div>
            {fieldErrors.password && (
              <p className="text-[11px] text-danger-fg">{fieldErrors.password}</p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Iniciando sesión...' : 'Iniciar sesión'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
