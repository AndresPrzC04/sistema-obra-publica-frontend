import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Info,
  Plus,
  RefreshCw,
  MapPin,
  Lock,
  ChevronDown,
  ShieldAlert,
  CheckCircle2,
  MailCheck,
  Loader2,
  KeyRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import type { UserRole } from '../types/obra.types';
import { AdminVinculacionTab } from '../components/admin/AdminVinculacionTab';
import { AdminCatalogosTab } from '../components/admin/AdminCatalogosTab';
import { AdminLogsTab } from '../components/admin/AdminLogsTab';
import {
  CreateUserModal,
  type AdminUserItem,
} from '../components/admin/CreateUserModal';
import { StatusBadge } from '../components/common/StatusBadge';
import { useToast } from '../components/common/ToastProvider';
import {
  adminService,
  type BackendAuditoriaLog,
  type BackendCorreoAutorizado,
  type BackendRol,
  type BackendUsuario,
} from '../services/admin.service';

type AdminTabId = 'cuentas' | 'vinculacion' | 'catalogos' | 'logs';

interface AdminPageProps {
  activeSubSection?: string;
}

const OPERATIONAL_ROLES: readonly UserRole[] = [
  'RESIDENTE',
  'SUPERVISOR',
  'SUPERINTENDENTE',
  'DIRECTIVO',
];

const VALID_ROLES: readonly UserRole[] = [
  'ADMINISTRADOR',
  'DIRECTIVO',
  'RESIDENTE',
  'SUPERVISOR',
  'SUPERINTENDENTE',
];

function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMINISTRADOR':
      return 'Administrador';
    case 'SUPERINTENDENTE':
      return 'Superintendente';
    case 'SUPERVISOR':
      return 'Supervisor';
    case 'RESIDENTE':
      return 'Residente';
    case 'DIRECTIVO':
      return 'Directivo';
  }
}

function mapSectionToTab(section?: string): AdminTabId {
  switch (section) {
    case 'admin-obras':
      return 'vinculacion';
    case 'admin-catalogos':
      return 'catalogos';
    case 'admin-logs':
      return 'logs';
    default:
      return 'cuentas';
  }
}

function normalizeRole(raw?: string | null): UserRole {
  const upper = (raw ?? '').trim().toUpperCase();
  if ((VALID_ROLES as readonly string[]).includes(upper)) {
    return upper as UserRole;
  }
  return 'RESIDENTE';
}

function mapBackendUsuario(
  u: BackendUsuario,
  roles: BackendRol[]
): AdminUserItem {
  const matchedRol =
    u.rol ?? roles.find((r) => r.id_rol_usuario === u.id_rol_usuario);
  const roleName = normalizeRole(matchedRol?.nombre);
  return {
    id: u.id_usuario,
    idRolUsuario: u.id_rol_usuario,
    nombre: u.nombre_completo,
    area: matchedRol?.descripcion || formatRoleLabel(roleName),
    correo: u.correo,
    rol: roleName,
    rfc: u.rfc ?? undefined,
    obrasAsignadas: [],
    estado: u.activo ? 'ACTIVO' : 'SUSPENDIDO',
    tieneHistorialOperativo: false,
  };
}

export const AdminPage: React.FC<AdminPageProps> = ({ activeSubSection }) => {
  const { user } = useAuth();
  const { obras, contratistas } = useObra();
  const { notifySuccess, notifyError } = useToast();
  const [correoFieldError, setCorreoFieldError] = useState<string | null>(null);
  const [resetPwdUser, setResetPwdUser] = useState<AdminUserItem | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [resetPwdConfirm, setResetPwdConfirm] = useState('');
  const [resetPwdFieldErrors, setResetPwdFieldErrors] = useState<Record<string, string>>({});
  const [resetPwdError, setResetPwdError] = useState<string | null>(null);
  const [resettingPassword, setResettingPassword] = useState(false);

  const [tabOverride, setTabOverride] = useState<{
    fromSection?: string;
    tab: AdminTabId;
  } | null>(null);
  const activeTab: AdminTabId =
    tabOverride && tabOverride.fromSection === activeSubSection
      ? tabOverride.tab
      : mapSectionToTab(activeSubSection);

  const setActiveTab = (tab: AdminTabId) => {
    setTabOverride({ fromSection: activeSubSection, tab });
  };

  const [roles, setRoles] = useState<BackendRol[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [correosAutorizados, setCorreosAutorizados] = useState<BackendCorreoAutorizado[]>([]);
  const [auditPreview, setAuditPreview] = useState<BackendAuditoriaLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [openMenuUserId, setOpenMenuUserId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [createUserModalOpen, setCreateUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);

  // Diccionario de correos autorizados (RNF-SEG-06)
  const [correoTipo, setCorreoTipo] = useState<'DOMINIO' | 'CORREO'>('DOMINIO');
  const [correoValor, setCorreoValor] = useState('');
  const [correoContratistaId, setCorreoContratistaId] = useState('');
  const [savingCorreo, setSavingCorreo] = useState(false);

  const pageSize = 10;

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setFeedbackError(null);
    try {
      const [rolesList, usuariosList, correosList, logsList] = await Promise.all([
        adminService.listRoles(),
        adminService.listUsuarios(),
        adminService.listCorreosAutorizados({ solo_activos: false }),
        adminService.listAuditoria(0, 5),
      ]);
      setRoles(rolesList);
      setUsers(usuariosList.map((u) => mapBackendUsuario(u, rolesList)));
      setCorreosAutorizados(correosList);
      setAuditPreview(logsList);
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la información administrativa desde el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'cuentas') return;
    let cancelled = false;

    Promise.all([
      adminService.listRoles(),
      adminService.listUsuarios(),
      adminService.listCorreosAutorizados({ solo_activos: false }),
      adminService.listAuditoria(0, 5),
    ])
      .then(([rolesList, usuariosList, correosList, logsList]) => {
        if (cancelled) return;
        setRoles(rolesList);
        setUsers(usuariosList.map((u) => mapBackendUsuario(u, rolesList)));
        setCorreosAutorizados(correosList);
        setAuditPreview(logsList);
        setFeedbackError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFeedbackError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la información administrativa desde el servidor.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.nombre.toLowerCase().includes(q) ||
        u.correo.toLowerCase().includes(q) ||
        u.rol.toLowerCase().includes(q) ||
        (u.rfc ?? '').toLowerCase().includes(q)
    );
  }, [users, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = filteredUsers.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const handleSuspender = async (targetUser: AdminUserItem) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setOpenMenuUserId(null);

    if (targetUser.estado === 'SUSPENDIDO') {
      setFeedbackError(
        `La cuenta de ${targetUser.nombre} ya se encuentra suspendida en el servidor.`
      );
      return;
    }

    try {
      await adminService.suspenderUsuario(targetUser.id);
      const msg = `Cuenta de ${targetUser.nombre} suspendida lógicamente en el servidor.`;
      setFeedbackSuccess(msg);
      notifySuccess('Suspender usuario', msg);
      await loadAdminData();
    } catch (err) {
      // Muestra directamente errores HTTP 400 del backend (auto-suspensión, quórum de admin, etc.)
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo suspender la cuenta de usuario.';
      setFeedbackError(msg);
      notifyError('Suspender usuario', msg);
    }
  };

  const handleRoleChange = async (targetUser: AdminUserItem, newRole: UserRole) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    if (targetUser.rol === newRole) return;

    const matchedRole = roles.find(
      (r) => r.nombre.trim().toUpperCase() === newRole
    );
    if (!matchedRole) {
      setFeedbackError(`No se encontró el rol ${newRole} en el catálogo del servidor.`);
      return;
    }

    try {
      await adminService.updateUsuario(targetUser.id, {
        id_rol_usuario: matchedRole.id_rol_usuario,
      });
      const msg = `Rol actualizado a ${formatRoleLabel(newRole)} para ${targetUser.nombre}.`;
      setFeedbackSuccess(msg);
      notifySuccess('Actualizar rol de usuario', msg);
      await loadAdminData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el rol del usuario.';
      setFeedbackError(msg);
      notifyError('Actualizar rol de usuario', msg);
    }
  };

  const handleAddCorreoAutorizado = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setCorreoFieldError(null);

    const val = correoValor.trim().toLowerCase();
    if (!val) {
      setCorreoFieldError('Captura un dominio (ej. @obra.gob.mx) o correo autorizado.');
      return;
    }
    if (correoTipo === 'CORREO' && !val.includes('@')) {
      setCorreoFieldError('Captura un correo electrónico completo válido.');
      return;
    }

    setSavingCorreo(true);
    try {
      await adminService.createCorreoAutorizado({
        tipo_registro: correoTipo,
        valor: correoTipo === 'DOMINIO' && !val.startsWith('@') ? `@${val}` : val,
        id_contratista: correoContratistaId ? Number(correoContratistaId) : null,
      });
      setCorreoValor('');
      setCorreoContratistaId('');
      const msg = 'Entrada registrada en el diccionario de correos autorizados.';
      setFeedbackSuccess(msg);
      notifySuccess('Autorizar correo o dominio', msg);
      const updatedList = await adminService.listCorreosAutorizados({ solo_activos: false });
      setCorreosAutorizados(updatedList);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el correo o dominio autorizado.';
      setFeedbackError(msg);
      notifyError('Autorizar correo o dominio', msg);
    } finally {
      setSavingCorreo(false);
    }
  };

  const handleDesactivarCorreo = async (idCorreo: number) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await adminService.desactivarCorreoAutorizado(idCorreo);
      const msg = 'Entrada del diccionario de correos desactivada lógicamente.';
      setFeedbackSuccess(msg);
      notifySuccess('Desactivar correo autorizado', msg);
      const updatedList = await adminService.listCorreosAutorizados({ solo_activos: false });
      setCorreosAutorizados(updatedList);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo desactivar la entrada del diccionario de correos.';
      setFeedbackError(msg);
      notifyError('Desactivar correo autorizado', msg);
    }
  };

  const openResetPasswordModal = (targetUser: AdminUserItem) => {
    setOpenMenuUserId(null);
    setResetPwdUser(targetUser);
    setResetPwdValue('');
    setResetPwdConfirm('');
    setResetPwdFieldErrors({});
    setResetPwdError(null);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdUser) return;
    setResetPwdError(null);

    const errs: Record<string, string> = {};
    if (resetPwdValue.length < 8) {
      errs.password = 'La nueva contraseña debe tener al menos 8 caracteres.';
    }
    if (!resetPwdConfirm) {
      errs.confirm = 'Confirma la nueva contraseña.';
    } else if (resetPwdConfirm !== resetPwdValue) {
      errs.confirm = 'Las contraseñas no coinciden.';
    }
    setResetPwdFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setResettingPassword(true);
    try {
      await adminService.updateUsuario(resetPwdUser.id, {
        password: resetPwdValue,
      });
      const msg = `Contraseña restablecida correctamente para ${resetPwdUser.nombre}.`;
      setFeedbackSuccess(msg);
      notifySuccess('Restablecer contraseña', msg);
      setResetPwdUser(null);
      setResetPwdValue('');
      setResetPwdConfirm('');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo restablecer la contraseña del usuario.';
      setResetPwdError(msg);
      notifyError('Restablecer contraseña', msg);
    } finally {
      setResettingPassword(false);
    }
  };

  const usersById = useMemo(() => {
    const map: Record<number, AdminUserItem> = {};
    for (const u of users) map[u.id] = u;
    return map;
  }, [users]);

  const obrasById = useMemo(() => {
    const map: Record<number, string> = {};
    for (const o of obras) {
      const num = o.idObra ?? Number(o.id);
      if (Number.isInteger(num) && num > 0) map[num] = o.nombre;
    }
    return map;
  }, [obras]);

  return (
    <div className="space-y-4">
      {activeTab === 'cuentas' ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-fg-muted">
            <span className="uppercase tracking-wider">Administración del sistema</span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAdminData()}
              className="inline-flex items-center gap-1.5 font-normal hover:text-fg cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2.5">
              <h1 className="text-2xl font-normal text-fg tracking-tight">
                Administración de usuarios y accesos
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted">
                <span className="px-2.5 py-1 rounded-md bg-info-bg text-accent font-semibold">
                  {users.length} usuario(s) registrados
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  Dirección de Obras
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setFeedbackError(null);
                setFeedbackSuccess(null);
                setEditingUser(null);
                setCreateUserModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors cursor-pointer self-start md:self-auto"
            >
              <Plus className="w-4 h-4" />
              Crear nuevo usuario
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            Administración del sistema
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight">
            {activeTab === 'vinculacion'
              ? 'Asignación de obras y personal operativo'
              : activeTab === 'catalogos'
              ? 'Catálogos maestros y empresas contratistas'
              : 'Logs de auditoría y trazabilidad'}
          </h1>
          <p className="text-xs text-fg-muted">
            {activeTab === 'vinculacion'
              ? 'Alta de obras públicas y control de asignaciones, desvinculaciones y relevos operativos.'
              : activeTab === 'catalogos'
              ? 'Padrón de empresas contratistas y catálogos institucionales en 3NF.'
              : 'Consulta paginada en servidor de eventos inmutables de auditoría.'}
          </p>
        </div>
      )}

      {feedbackError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-danger-fg" />
            <span>{feedbackError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="text-danger-fg hover:underline font-medium shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {feedbackSuccess && (
        <div className="flex items-start justify-between gap-3 p-3 rounded-lg bg-ok-bg border border-ok-line text-ok-fg text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackSuccess(null)}
            className="underline font-medium shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {activeTab === 'cuentas' && (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar usuario, correo, RFC o rol"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg placeholder:text-fg-muted focus:border-brand"
              />
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-line text-xs text-fg-muted">
              <Info className="w-3.5 h-3.5 shrink-0 text-fg-muted" />
              <span>
                Roles disponibles: Residente, Supervisor, Superintendente, Directivo, Administrador
              </span>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-line overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-line">
              <h2 className="text-sm font-semibold text-fg">
                Listado de usuarios
              </h2>
              <span className="text-xs text-fg-muted">
                {filteredUsers.length} de {users.length} usuario(s)
              </span>
            </div>

            {loading ? (
              <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
                <Loader2 className="w-5 h-5 animate-spin text-accent" />
                <span>Consultando cuentas de usuario...</span>
              </div>
            ) : paginatedUsers.length === 0 ? (
              <div className="p-10 text-center text-xs text-fg-muted">
                No se encontraron usuarios que coincidan con tu búsqueda.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-canvas/80 text-[10px] font-medium text-fg-muted uppercase tracking-wider border-b border-line">
                      <th className="py-2.5 px-5">Usuario</th>
                      <th className="py-2.5 px-4">Correo / RFC</th>
                      <th className="py-2.5 px-4">Rol Único</th>
                      <th className="py-2.5 px-4">Estatus</th>
                      <th className="py-2.5 px-5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-xs">
                    {paginatedUsers.map((row) => {
                      const isCurrentAdmin = user?.id === row.id;
                      const roleLocked = row.rol === 'ADMINISTRADOR' || isCurrentAdmin;
                      const isActive = row.estado === 'ACTIVO';
                      const isMenuOpen = openMenuUserId === row.id;

                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-subtle/60 transition-colors"
                        >
                          <td className="py-2.5 px-5">
                            <div className="font-medium text-fg">
                              {row.nombre}
                            </div>
                            <div className="text-[10px] text-fg-muted">
                              {row.area}
                            </div>
                          </td>

                          <td className="py-2.5 px-4 text-fg-muted">
                            <div>{row.correo}</div>
                            {row.rfc ? (
                              <div className="mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded bg-subtle text-[10px] font-mono text-fg-soft">
                                RFC: {row.rfc}
                              </div>
                            ) : (
                              (row.rol === 'RESIDENTE' ||
                                row.rol === 'SUPERVISOR' ||
                                row.rol === 'SUPERINTENDENTE') && (
                                <div className="mt-0.5 text-[10px] text-warn-fg font-medium">
                                  RFC pendiente (firma SAT)
                                </div>
                              )
                            )}
                          </td>

                          <td className="py-2.5 px-4">
                            {row.rol === 'ADMINISTRADOR' ? (
                              <span className="font-semibold text-fg">
                                Administrador
                              </span>
                            ) : (
                              <div className="relative inline-flex items-center w-40">
                                <select
                                  aria-label={`Rol único de ${row.nombre}`}
                                  value={row.rol}
                                  disabled={roleLocked}
                                  onChange={(e) =>
                                    void handleRoleChange(row, e.target.value as UserRole)
                                  }
                                  className={`w-full appearance-none rounded-md border px-2.5 py-1.5 pr-7 text-xs font-medium transition-colors ${
                                    roleLocked
                                      ? 'bg-subtle border-line-strong text-fg-muted cursor-not-allowed'
                                      : 'bg-canvas border-line-strong text-fg cursor-pointer hover:border-line-strong'
                                  }`}
                                >
                                  {OPERATIONAL_ROLES.map((r) => (
                                    <option key={r} value={r}>
                                      {formatRoleLabel(r)}
                                    </option>
                                  ))}
                                </select>
                                {roleLocked ? (
                                  <Lock className="w-3 h-3 text-fg-muted pointer-events-none absolute right-2" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-fg-muted pointer-events-none absolute right-2" />
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-4">
                            <StatusBadge status={isActive ? 'ACTIVO' : 'SUSPENDIDO'} />
                          </td>

                          <td className="py-2.5 px-5 text-right relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuUserId((prev) =>
                                  prev === row.id ? null : row.id
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-line-strong bg-surface hover:bg-subtle text-[11px] font-medium text-fg-soft cursor-pointer"
                            >
                              <span>Acciones</span>
                              <ChevronDown
                                className={`w-3 h-3 text-fg-muted transition-transform ${
                                  isMenuOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>

                            {isMenuOpen && (
                              <div className="absolute right-5 mt-1 w-52 bg-surface border border-line-strong rounded-lg shadow-lg py-1 z-30 text-left text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuUserId(null);
                                    setFeedbackError(null);
                                    setEditingUser(row);
                                    setCreateUserModalOpen(true);
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-accent hover:bg-subtle cursor-pointer font-medium"
                                >
                                  Editar usuario / RFC
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openResetPasswordModal(row)}
                                  className="w-full text-left px-3 py-1.5 text-fg hover:bg-subtle cursor-pointer font-medium"
                                >
                                  Restablecer contraseña
                                </button>

                                {isActive && (
                                  <button
                                    type="button"
                                    onClick={() => void handleSuspender(row)}
                                    className="w-full text-left px-3 py-1.5 text-danger-fg hover:bg-subtle cursor-pointer font-medium"
                                  >
                                    Suspender cuenta (lógica)
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuUserId(null);
                                    setActiveTab('vinculacion');
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-fg-soft hover:bg-subtle cursor-pointer"
                                >
                                  Gestionar obras asignadas
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-5 py-3.5 border-t border-line flex items-center justify-between text-xs text-fg-muted">
              <span>
                Página {safePage} de {totalPages} · {filteredUsers.length} resultado(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-md border border-line-strong text-fg-soft disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-md border border-line-strong text-fg-soft disabled:opacity-40 hover:bg-subtle cursor-pointer"
                >
                  Siguiente
                </button>
              </div>
            </div>
          </div>

          {/* Diccionario de correos y dominios autorizados (RNF-SEG-06) */}
          <div className="bg-surface rounded-xl border border-line p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailCheck className="w-4 h-4 text-accent" />
                <div>
                  <h2 className="text-sm font-semibold text-fg">
                    Diccionario de correos y dominios autorizados
                  </h2>
                  <p className="text-[11px] text-fg-muted">
                    Controla qué dominios institucionales o de contratistas pueden darse de alta en el sistema.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-info-bg text-accent text-[11px] font-semibold">
                {correosAutorizados.length} registro(s)
              </span>
            </div>

            <form
              onSubmit={(e) => void handleAddCorreoAutorizado(e)}
              className="grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <select
                value={correoTipo}
                disabled={savingCorreo}
                onChange={(e) => setCorreoTipo(e.target.value as 'DOMINIO' | 'CORREO')}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                <option value="DOMINIO">Tipo: DOMINIO</option>
                <option value="CORREO">Tipo: CORREO</option>
              </select>

              <div>
                <input
                  type="text"
                  disabled={savingCorreo}
                  value={correoValor}
                  onChange={(e) => {
                    setCorreoValor(e.target.value);
                    setCorreoFieldError(null);
                  }}
                  placeholder={
                    correoTipo === 'DOMINIO'
                      ? 'Ej. @obra.gob.mx'
                      : 'Ej. usuario@contratista.mx'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {correoFieldError && (
                  <p className="text-[11px] text-danger-fg mt-1">{correoFieldError}</p>
                )}
              </div>

              <select
                value={correoContratistaId}
                disabled={savingCorreo}
                onChange={(e) => setCorreoContratistaId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                <option value="">Alcance: Institucional interno</option>
                {contratistas.map((c) => (
                  <option key={c.id} value={c.id}>
                    Contratista: {c.razon_social}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={savingCorreo}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingCorreo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Autorizar</span>
              </button>
            </form>

            {correosAutorizados.length === 0 ? (
              <div className="p-4 text-center text-fg-muted border border-line rounded-lg">
                No hay correos o dominios registrados en el diccionario.
              </div>
            ) : (
              <div className="border border-line rounded-lg divide-y divide-line">
                {correosAutorizados.map((item) => {
                  const ctr = item.id_contratista
                    ? contratistas.find((c) => c.id === String(item.id_contratista))
                    : null;
                  return (
                    <div
                      key={item.id_correo_autorizado}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-subtle font-mono text-[10px] font-semibold text-fg-soft">
                          {item.tipo_registro}
                        </span>
                        <span className="font-mono font-semibold text-fg">{item.valor}</span>
                        <span className="text-[11px] text-fg-muted">
                          · {ctr ? ctr.razon_social : 'Institucional interno'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <StatusBadge status={item.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {item.activo && (
                          <button
                            type="button"
                            onClick={() => void handleDesactivarCorreo(item.id_correo_autorizado)}
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-danger-line hover:text-danger-fg text-[11px] font-medium cursor-pointer"
                          >
                            Desactivar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Vista previa de auditoría real (últimos 5 registros) */}
          <div className="bg-surface rounded-xl border border-line p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg">
                Vista previa de trazabilidad / logs
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('logs')}
                className="px-2.5 py-1 rounded-md bg-info-bg text-accent text-[11px] font-semibold hover:underline cursor-pointer"
              >
                Ver bitácora completa
              </button>
            </div>

            {auditPreview.length === 0 ? (
              <p className="text-xs text-fg-muted py-2">
                Aún no hay eventos de auditoría registrados.
              </p>
            ) : (
              <div className="divide-y divide-line text-xs">
                {auditPreview.map((entry) => {
                  const actor = usersById[entry.id_usuario];
                  return (
                    <div
                      key={entry.id_log}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                    >
                      <span className="w-44 font-mono text-[11px] text-fg-muted shrink-0">
                        {entry.fecha_inicio.replace('T', ' ').slice(0, 19)} UTC
                      </span>
                      <span className="w-44 font-medium text-fg shrink-0 truncate">
                        {actor ? actor.nombre : `Usuario #${entry.id_usuario}`}
                      </span>
                      <span className="min-w-28 font-mono text-[11px] text-accent shrink-0">
                        {entry.accion_nombre || `ACCIÓN #${entry.id_accion}`}
                      </span>
                      <span className="flex-1 text-fg-muted font-mono text-[11px] truncate">
                        IP: {entry.ip_origen ?? '—'}
                        {entry.id_obra
                          ? ` · ${obrasById[entry.id_obra] ?? 'Obra registrada'}`
                          : ' · GLOBAL'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-1 flex items-center gap-1.5 text-[11px] text-fg-muted">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                Esta vista muestra los registros inmutables más recientes de la bitácora de auditoría institucional.
              </span>
            </div>
          </div>
        </>
      )}

      {activeTab === 'vinculacion' && <AdminVinculacionTab />}
      {activeTab === 'catalogos' && <AdminCatalogosTab />}
      {activeTab === 'logs' && <AdminLogsTab />}

      <CreateUserModal
        open={createUserModalOpen}
        roles={roles}
        existingEmails={users.map((u) => u.correo)}
        editingUser={editingUser}
        onClose={() => {
          setCreateUserModalOpen(false);
          setEditingUser(null);
        }}
        onSaved={(saved, mode) => {
          setFeedbackSuccess(
            mode === 'create'
              ? `Cuenta de usuario creada para ${saved.nombre_completo} (${saved.correo}).`
              : `Cuenta de usuario actualizada para ${saved.nombre_completo}.`
          );
          void loadAdminData();
        }}
      />

      {resetPwdUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => !resettingPassword && setResetPwdUser(null)}
        >
          <form
            onSubmit={(e) => void handleResetPassword(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 shadow-xl space-y-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-accent shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">Restablecer contraseña</h3>
                  <p className="text-[11px] text-fg-muted">
                    {resetPwdUser.nombre} · {resetPwdUser.correo}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resettingPassword}
                onClick={() => setResetPwdUser(null)}
                aria-label="Cerrar"
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Nueva contraseña (mín. 8 caracteres) *
              </label>
              <input
                type="password"
                autoComplete="new-password"
                disabled={resettingPassword}
                value={resetPwdValue}
                onChange={(e) => {
                  setResetPwdValue(e.target.value);
                  setResetPwdFieldErrors((p) => ({ ...p, password: '' }));
                }}
                placeholder="Ingresa la nueva contraseña"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {resetPwdFieldErrors.password && (
                <p className="text-[11px] text-danger-fg mt-1">{resetPwdFieldErrors.password}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Confirmar nueva contraseña *
              </label>
              <input
                type="password"
                autoComplete="new-password"
                disabled={resettingPassword}
                value={resetPwdConfirm}
                onChange={(e) => {
                  setResetPwdConfirm(e.target.value);
                  setResetPwdFieldErrors((p) => ({ ...p, confirm: '' }));
                }}
                placeholder="Repite la nueva contraseña"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {resetPwdFieldErrors.confirm && (
                <p className="text-[11px] text-danger-fg mt-1">{resetPwdFieldErrors.confirm}</p>
              )}
            </div>

            {resetPwdError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resetPwdError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={resettingPassword}
                onClick={() => setResetPwdUser(null)}
                className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={resettingPassword}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {resettingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {resettingPassword ? 'Guardando...' : 'Actualizar contraseña'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
