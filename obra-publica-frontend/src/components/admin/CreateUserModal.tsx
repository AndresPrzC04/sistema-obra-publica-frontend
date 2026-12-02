import React, { useState } from 'react';
import { UserPlus, UserCog, ShieldAlert, X, BadgeCheck, Loader2 } from 'lucide-react';
import {
  OPERATIONAL_SIGNER_ROLES,
  type UserRole,
} from '../../types/obra.types';
import { validarRFC } from '../../utils/businessRules';
import { useToast } from '../common/ToastProvider';
import {
  adminService,
  type BackendRol,
  type BackendUsuario,
} from '../../services/admin.service';

export interface AdminUserItem {
  id: number;
  idRolUsuario: number;
  nombre: string;
  area: string;
  correo: string;
  rol: UserRole;
  rfc?: string;
  obrasAsignadas: string[];
  estado: 'ACTIVO' | 'SUSPENDIDO';
  tieneHistorialOperativo: boolean;
}

interface CreateUserModalProps {
  open: boolean;
  roles: BackendRol[];
  existingEmails: string[];
  editingUser?: AdminUserItem | null;
  onClose: () => void;
  onSaved: (saved: BackendUsuario, mode: 'create' | 'edit') => void;
}

const ALL_ROLES: readonly UserRole[] = [
  'RESIDENTE',
  'SUPERVISOR',
  'SUPERINTENDENTE',
  'DIRECTIVO',
  'ADMINISTRADOR',
];

function isOperationalProfile(role: UserRole): boolean {
  return (OPERATIONAL_SIGNER_ROLES as readonly string[]).includes(role);
}

const CreateUserModalForm: React.FC<{
  roles: BackendRol[];
  existingEmails: string[];
  editingUser: AdminUserItem | null;
  onClose: () => void;
  onSaved: (saved: BackendUsuario, mode: 'create' | 'edit') => void;
}> = ({ roles, existingEmails, editingUser, onClose, onSaved }) => {
  const isEditing = editingUser !== null;
  const { notifySuccess, notifyError } = useToast();

  const [nombre, setNombre] = useState(editingUser?.nombre ?? '');
  const [correo, setCorreo] = useState(editingUser?.correo ?? '');
  const [rol, setRol] = useState<UserRole>(editingUser?.rol ?? 'RESIDENTE');
  const [rfc, setRfc] = useState(editingUser?.rfc ?? '');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const requiresRfc = isOperationalProfile(rol);
  const roleLockedInEdit =
    isEditing &&
    editingUser !== null &&
    (editingUser.rol === 'ADMINISTRADOR' ||
      editingUser.obrasAsignadas.length > 0 ||
      editingUser.tieneHistorialOperativo);

  const resolveRoleId = (targetRole: UserRole): number | null => {
    const matched = roles.find(
      (r) => r.nombre.trim().toUpperCase() === targetRole
    );
    return matched ? matched.id_rol_usuario : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nombreTrim = nombre.trim();
    const correoNorm = correo.trim().toLowerCase();
    const rfcNorm = rfc.trim().toUpperCase();

    const errs: Record<string, string> = {};
    if (!nombreTrim) {
      errs.nombre = 'El nombre completo es obligatorio.';
    }

    if (!correoNorm || !correoNorm.includes('@')) {
      errs.correo = 'Captura un correo electrónico válido.';
    } else {
      const emailDuplicated = existingEmails.some(
        (em) =>
          em.toLowerCase() === correoNorm &&
          (!isEditing || editingUser?.correo.toLowerCase() !== correoNorm)
      );
      if (emailDuplicated) {
        errs.correo = 'El correo proporcionado ya existe en el sistema (RN-ADM-01.1).';
      }
    }

    if (requiresRfc || rfcNorm.length > 0) {
      const rfcCheck = validarRFC(rfcNorm);
      if (!rfcCheck.valido) {
        errs.rfc = rfcCheck.error ?? 'RFC inválido (debe tener 12 o 13 caracteres alfanuméricos).';
      }
    }

    if (!isEditing && password.length < 8) {
      errs.password = 'La contraseña inicial debe tener al menos 8 caracteres (RNF-SEG-01).';
    }
    if (isEditing && password.length > 0 && password.length < 8) {
      errs.password =
        'Si deseas cambiar la contraseña, debe tener al menos 8 caracteres (RNF-SEG-01).';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const idRolUsuario = resolveRoleId(rol) ?? editingUser?.idRolUsuario ?? null;
    if (!idRolUsuario) {
      setError(`No se encontró el catálogo de rol "${rol}" en el servidor.`);
      return;
    }

    setSubmitting(true);
    const opName = isEditing ? 'Editar cuenta de usuario' : 'Registrar cuenta de usuario';
    try {
      if (isEditing && editingUser) {
        const updated = await adminService.updateUsuario(editingUser.id, {
          nombre_completo: nombreTrim,
          correo: correoNorm,
          rfc: rfcNorm || null,
          ...(password ? { password } : {}),
          ...(!roleLockedInEdit && idRolUsuario !== editingUser.idRolUsuario
            ? { id_rol_usuario: idRolUsuario }
            : {}),
        });
        notifySuccess(opName, `Cuenta de ${updated.nombre_completo} actualizada correctamente.`);
        onSaved(updated, 'edit');
      } else {
        const created = await adminService.createUsuario({
          id_rol_usuario: idRolUsuario,
          nombre_completo: nombreTrim,
          correo: correoNorm,
          rfc: rfcNorm || null,
          password,
        });
        notifySuccess(opName, `Cuenta de ${created.nombre_completo} creada correctamente.`);
        onSaved(created, 'create');
      }
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la cuenta de usuario en el servidor.';
      setError(msg);
      notifyError(opName, msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="bg-surface border border-line rounded-xl max-w-md w-full p-5 shadow-xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            {isEditing ? (
              <UserCog className="w-4 h-4 text-accent shrink-0" />
            ) : (
              <UserPlus className="w-4 h-4 text-accent shrink-0" />
            )}
            <h3 className="text-sm font-semibold text-fg">
              {isEditing
                ? `Editar cuenta de usuario · ${editingUser.nombre}`
                : 'Registrar nueva cuenta de usuario (RF-ADM-01)'}
            </h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Cerrar modal"
            className="text-fg-muted hover:text-fg-soft cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Nombre completo *
            </label>
            <input
              type="text"
              disabled={submitting}
              value={nombre}
              onChange={(e) => {
                setNombre(e.target.value);
                setFieldErrors((p) => ({ ...p, nombre: '' }));
              }}
              placeholder="Ej. Ing. Patricia Morales"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {fieldErrors.nombre && (
              <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.nombre}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Rol único (1:1) *
            </label>
            <select
              value={rol}
              disabled={roleLockedInEdit || submitting}
              onChange={(e) => setRol(e.target.value as UserRole)}
              className={`w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas ${
                roleLockedInEdit ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Campo RFC (12-13 caracteres; obligatorio para RESIDENTE, SUPERVISOR, SUPERINTENDENTE) */}
          <div
            className={`p-3 rounded-lg border space-y-1.5 ${
              requiresRfc
                ? 'bg-info-bg/40 border-info-line'
                : 'bg-canvas border-line'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-fg inline-flex items-center gap-1.5">
                <BadgeCheck className="w-3.5 h-3.5 text-accent" />
                RFC (12–13 caracteres alfanuméricos) {requiresRfc ? '*' : '(opcional)'}
              </label>
              <span className="text-[10px] font-mono text-fg-muted">
                {rfc.trim().length}/13
              </span>
            </div>
            <input
              type="text"
              maxLength={13}
              disabled={submitting}
              value={rfc}
              onChange={(e) => {
                setRfc(e.target.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ''));
                setFieldErrors((p) => ({ ...p, rfc: '' }));
              }}
              placeholder="Ej. TOMA840512HK4"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface font-mono uppercase tracking-wider"
            />
            {fieldErrors.rfc && (
              <p className="text-[11px] text-danger-fg">{fieldErrors.rfc}</p>
            )}
            <p className="text-[10px] text-fg-muted">
              {requiresRfc
                ? 'Obligatorio para perfiles operativos (Residente, Supervisor y Superintendente) para firma electrónica tipo SAT.'
                : 'Opcional para perfiles administrativos o directivos.'}
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Correo electrónico autorizado (RNF-SEG-06) *
            </label>
            <input
              type="email"
              disabled={submitting}
              value={correo}
              onChange={(e) => {
                setCorreo(e.target.value);
                setFieldErrors((p) => ({ ...p, correo: '' }));
              }}
              placeholder={
                rol === 'SUPERINTENDENTE'
                  ? 'nombre@contratista.mx'
                  : 'nombre@obra.gob.mx'
              }
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {fieldErrors.correo && (
              <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.correo}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              {isEditing
                ? 'Nueva contraseña (opcional, mín. 8 caracteres)'
                : 'Contraseña de acceso (mín. 8 caracteres) *'}
            </label>
            <input
              type="password"
              disabled={submitting}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((p) => ({ ...p, password: '' }));
              }}
              placeholder={isEditing ? 'Dejar vacío para conservar la actual' : '••••••••'}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {fieldErrors.password && (
              <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.password}</p>
            )}
            <p className="text-[10px] text-fg-muted mt-1">
              El correo y contraseña se validan contra el diccionario de correos autorizados del servidor.
            </p>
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

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {submitting
                  ? 'Guardando...'
                  : isEditing
                  ? 'Guardar cambios'
                  : 'Crear cuenta'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  open,
  roles,
  existingEmails,
  editingUser = null,
  onClose,
  onSaved,
}) => {
  if (!open) return null;
  return (
    <CreateUserModalForm
      key={editingUser ? `edit-${editingUser.id}` : 'create-new'}
      roles={roles}
      existingEmails={existingEmails}
      editingUser={editingUser}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
};
