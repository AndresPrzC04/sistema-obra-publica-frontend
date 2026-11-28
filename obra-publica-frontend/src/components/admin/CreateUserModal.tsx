import React, { useState } from 'react';
import { UserPlus, ShieldAlert, X, Loader2 } from 'lucide-react';
import {
  adminService,
  type RolUsuarioPublic,
  type UsuarioPublic,
} from '../../services/admin.service';

interface CreateUserModalProps {
  open: boolean;
  roles: RolUsuarioPublic[];
  onClose: () => void;
  onUserCreated: (created: UsuarioPublic) => Promise<void> | void;
}

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  open,
  roles,
  onClose,
  onUserCreated,
}) => {
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [correo, setCorreo] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [password, setPassword] = useState('');
  const [firmaElectronica, setFirmaElectronica] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeRoles = roles.filter((r) => r.activo);
  const effectiveRoleId: number | null =
    selectedRoleId !== null
      ? selectedRoleId
      : activeRoles.length > 0
        ? activeRoles[0].id_rol_usuario
        : null;

  const selectedRoleObj = activeRoles.find((r) => r.id_rol_usuario === effectiveRoleId);
  const isSuperintendente = selectedRoleObj?.nombre.toUpperCase() === 'SUPERINTENDENTE';

  const resetForm = () => {
    setNombreCompleto('');
    setCorreo('');
    setPassword('');
    setFirmaElectronica('');
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nombreTrim = nombreCompleto.trim();
    const correoNorm = correo.trim().toLowerCase();

    if (!nombreTrim || !correoNorm || !correoNorm.includes('@')) {
      setError('Captura el nombre completo y un correo electrónico válido.');
      return;
    }

    if (effectiveRoleId === null) {
      setError('Selecciona un rol válido.');
      return;
    }

    if (password.length < 8) {
      setError('La contraseña inicial debe tener al menos 8 caracteres (RNF-SEG-01).');
      return;
    }

    const firmaTrim = firmaElectronica.trim();
    if (firmaTrim && firmaTrim.length < 6) {
      setError('La firma electrónica debe tener al menos 6 caracteres (RNF-SEG-01).');
      return;
    }

    setSubmitting(true);
    try {
      const created = await adminService.createUsuario({
        id_rol_usuario: Number(effectiveRoleId),
        nombre_completo: nombreTrim,
        correo: correoNorm,
        password,
        firma_electronica: firmaTrim || null,
      });

      resetForm();
      await onUserCreated(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el usuario en el servidor.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={handleClose}
    >
      <div
        className="bg-surface border border-line rounded-xl max-w-md w-full p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-accent shrink-0" />
            <h3 className="text-sm font-semibold text-fg ">
              Registrar nueva cuenta de usuario (RF-ADM-01)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Cerrar modal"
            className="text-fg-muted hover:text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Nombre completo *
            </label>
            <input
              type="text"
              value={nombreCompleto}
              onChange={(e) => setNombreCompleto(e.target.value)}
              disabled={submitting}
              placeholder="Ej. Ing. Patricia Morales"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Rol único (1:1) *
            </label>
            <select
              value={effectiveRoleId ?? ''}
              onChange={(e) => setSelectedRoleId(Number(e.target.value))}
              disabled={submitting || activeRoles.length === 0}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer disabled:opacity-60"
            >
              {activeRoles.length === 0 ? (
                <option value="">Sin roles disponibles</option>
              ) : (
                activeRoles.map((r) => (
                  <option key={r.id_rol_usuario} value={r.id_rol_usuario}>
                    {r.nombre}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Correo electrónico autorizado ({isSuperintendente ? 'contratista vigente' : 'institucional'}) *
            </label>
            <input
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              disabled={submitting}
              placeholder={
                isSuperintendente ? 'nombre@empresa.mx' : 'nombre@obra.gob.mx'
              }
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Contraseña (mín. 8) *
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Firma electrónica (mín. 6)
              </label>
              <input
                type="password"
                value={firmaElectronica}
                onChange={(e) => setFirmaElectronica(e.target.value)}
                disabled={submitting}
                placeholder="••••••"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg "
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-line ">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || activeRoles.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? 'Registrando...' : 'Crear cuenta'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
