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
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { puedeCambiarEstatusUsuario } from '../utils/businessRules';
import {
  adminService,
  type AuditoriaLogPublic,
  type ObraPublic,
  type RolUsuarioPublic,
  type UsuarioPublic,
} from '../services/admin.service';
import { AdminVinculacionTab } from '../components/admin/AdminVinculacionTab';
import { AdminCatalogosTab } from '../components/admin/AdminCatalogosTab';
import { AdminLogsTab } from '../components/admin/AdminLogsTab';
import { CreateUserModal } from '../components/admin/CreateUserModal';

type AdminTabId = 'cuentas' | 'vinculacion' | 'catalogos' | 'logs';

interface AdminPageProps {
  activeSubSection?: string;
}

function formatRoleLabel(roleName: string): string {
  switch (roleName.toUpperCase()) {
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
    default:
      return roleName;
  }
}

function formatUtcDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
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

export const AdminPage: React.FC<AdminPageProps> = ({ activeSubSection }) => {
  const { user } = useAuth();
  const [manualTab, setManualTab] = useState<{ section?: string; tab: AdminTabId } | null>(null);
  const activeTab: AdminTabId =
    manualTab && manualTab.section === activeSubSection
      ? manualTab.tab
      : mapSectionToTab(activeSubSection);

  const [roles, setRoles] = useState<RolUsuarioPublic[]>([]);
  const [users, setUsers] = useState<UsuarioPublic[]>([]);
  const [obras, setObras] = useState<ObraPublic[]>([]);
  const [obrasPorUsuario, setObrasPorUsuario] = useState<Record<number, string[]>>({});
  const [logs, setLogs] = useState<AuditoriaLogPublic[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [openMenuUserId, setOpenMenuUserId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [createUserModalOpen, setCreateUserModalOpen] = useState(false);

  const pageSize = 10;

  const loadAccountsData = useCallback(async () => {
    setLoading(true);
    setFeedbackError(null);
    try {
      const [rolesData, usersData, obrasData, logsData] = await Promise.all([
        adminService.getRoles(),
        adminService.getUsuarios(),
        adminService.getObras(0, 100),
        adminService.getAuditoria(0, 5),
      ]);

      setRoles(rolesData);
      setUsers(usersData);
      setObras(obrasData);
      setLogs(logsData);

      // Consultar asignaciones por obra para reflejar proyectos activos por usuario
      const todayIso = new Date().toISOString().slice(0, 10);
      const asignacionesPorObra = await Promise.all(
        obrasData.map(async (obra) => {
          try {
            const asigs = await adminService.getAsignacionesPorObra(obra.id_obra);
            return { obra, asigs };
          } catch {
            return { obra, asigs: [] };
          }
        })
      );

      const mapaUsuarioObras: Record<number, string[]> = {};
      for (const { obra, asigs } of asignacionesPorObra) {
        const label = `#${obra.id_obra} · ${obra.nombre_obra}`;
        for (const asig of asigs) {
          const vigente =
            !asig.fecha_fin_asignacion || asig.fecha_fin_asignacion >= todayIso;
          if (!vigente) continue;
          if (!mapaUsuarioObras[asig.id_usuario]) {
            mapaUsuarioObras[asig.id_usuario] = [];
          }
          if (!mapaUsuarioObras[asig.id_usuario].includes(label)) {
            mapaUsuarioObras[asig.id_usuario].push(label);
          }
        }
      }
      setObrasPorUsuario(mapaUsuarioObras);
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la información administrativa.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'cuentas') {
      void loadAccountsData();
    }
  }, [activeTab, loadAccountsData]);

  const roleMap = useMemo(() => {
    const map = new Map<number, RolUsuarioPublic>();
    for (const r of roles) {
      map.set(r.id_rol_usuario, r);
    }
    return map;
  }, [roles]);

  const userNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const u of users) {
      map.set(u.id_usuario, u.nombre_completo);
    }
    return map;
  }, [users]);

  const obraNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const o of obras) {
      map.set(o.id_obra, `#${o.id_obra} · ${o.nombre_obra}`);
    }
    return map;
  }, [obras]);

  const operationalRoles = useMemo(
    () => roles.filter((r) => r.activo && r.nombre.toUpperCase() !== 'ADMINISTRADOR'),
    [roles]
  );

  const getUserRoleName = useCallback(
    (u: UsuarioPublic): string => {
      return (
        u.rol?.nombre ??
        roleMap.get(u.id_rol_usuario)?.nombre ??
        `ROL_${u.id_rol_usuario}`
      ).toUpperCase();
    },
    [roleMap]
  );

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const rolNombre = getUserRoleName(u).toLowerCase();
      const assigned = obrasPorUsuario[u.id_usuario] ?? [];
      return (
        u.nombre_completo.toLowerCase().includes(q) ||
        u.correo.toLowerCase().includes(q) ||
        rolNombre.includes(q) ||
        String(u.id_usuario).includes(q) ||
        assigned.some((obraLabel) => obraLabel.toLowerCase().includes(q))
      );
    });
  }, [users, searchTerm, getUserRoleName, obrasPorUsuario]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleSuspendUser = async (targetUser: UsuarioPublic) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setOpenMenuUserId(null);
    if (!user) return;

    if (!targetUser.activo) {
      setFeedbackError('El usuario ya se encuentra suspendido lógicamente.');
      return;
    }

    if (!puedeCambiarEstatusUsuario(user, targetUser.id_usuario)) {
      setFeedbackError(
        'Acción bloqueada: Un Administrador autenticado no puede suspender su propia cuenta.'
      );
      return;
    }

    setBusyUserId(targetUser.id_usuario);
    try {
      const res = await adminService.suspenderUsuario(targetUser.id_usuario);
      setFeedbackSuccess(
        res.obras_en_alerta_vacante_operativa.length > 0
          ? `${res.mensaje} ${res.alerta_vacante}`
          : res.mensaje
      );
      await loadAccountsData();
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : 'No se pudo suspender la cuenta de usuario.'
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRoleChange = async (targetUser: UsuarioPublic, newRoleId: number) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    if (!user || targetUser.id_rol_usuario === newRoleId) return;

    if (user.id === targetUser.id_usuario) {
      setFeedbackError(
        'Acción bloqueada: Un Administrador autenticado no puede cambiar su propio rol.'
      );
      return;
    }

    setBusyUserId(targetUser.id_usuario);
    try {
      await adminService.updateUsuario(targetUser.id_usuario, {
        id_rol_usuario: newRoleId,
      });
      const roleName = roleMap.get(newRoleId)?.nombre ?? `Rol #${newRoleId}`;
      setFeedbackSuccess(
        `Rol actualizado a ${formatRoleLabel(roleName)} para ${targetUser.nombre_completo}.`
      );
      await loadAccountsData();
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el rol del usuario.'
      );
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-[11px] font-semibold text-fg-muted ">
          <span className="uppercase tracking-wider">Administración del sistema</span>
          {activeTab === 'cuentas' && (
            <button
              type="button"
              onClick={() => void loadAccountsData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 font-normal hover:text-fg cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Actualizar listado
            </button>
          )}
        </div>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-2.5">
            <h1 className="text-2xl font-normal text-fg tracking-tight">
              Administración de usuarios y accesos
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted ">
              <span className="px-2.5 py-1 rounded-md bg-info-bg text-accent font-semibold">
                {users.length} usuarios registrados
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                Dirección de Obras
              </span>
              {logs[0] && (
                <span>Último evento: {formatUtcDate(logs[0].fecha_inicio)}</span>
              )}
            </div>
          </div>

          {activeTab === 'cuentas' && (
            <button
              type="button"
              onClick={() => {
                setFeedbackError(null);
                setFeedbackSuccess(null);
                setCreateUserModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors cursor-pointer self-start md:self-auto"
            >
              <Plus className="w-4 h-4" />
              Crear nuevo usuario
            </button>
          )}
        </div>
      </div>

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
        <div
          role="status"
          className="flex items-start justify-between gap-3 p-3 rounded-lg bg-ok-bg border border-ok-line text-ok-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-ok-fg" />
            <span>{feedbackSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackSuccess(null)}
            className="text-ok-fg hover:underline font-medium shrink-0 cursor-pointer"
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
                placeholder="Buscar usuario, correo, ID o proyecto"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg placeholder:text-fg-muted focus:border-brand"
              />
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-line text-xs text-fg-muted ">
              <Info className="w-3.5 h-3.5 shrink-0 text-fg-muted" />
              <span>
                Roles activos:{' '}
                {roles.length > 0
                  ? roles.map((r) => formatRoleLabel(r.nombre)).join(', ')
                  : 'Cargando roles...'}
              </span>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-line overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-line ">
              <h2 className="text-sm font-semibold text-fg ">
                Listado de usuarios
              </h2>
              <span className="text-xs text-fg-muted">
                {filteredUsers.length} de {users.length} usuarios
              </span>
            </div>

            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-fg-muted">
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
                <span>Cargando cuentas de usuario desde el servidor...</span>
              </div>
            ) : pagedUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-fg-muted">
                No se encontraron usuarios con los criterios de búsqueda.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-canvas/80 text-[10px] font-medium text-fg-muted uppercase tracking-wider border-b border-line ">
                      <th className="py-2.5 px-5">Usuario</th>
                      <th className="py-2.5 px-4">Correo</th>
                      <th className="py-2.5 px-4">Rol Único</th>
                      <th className="py-2.5 px-4">Obras Asignadas</th>
                      <th className="py-2.5 px-4">Estatus</th>
                      <th className="py-2.5 px-5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-xs">
                    {pagedUsers.map((row) => {
                      const roleName = getUserRoleName(row);
                      const isRowAdmin = roleName === 'ADMINISTRADOR';
                      const isCurrentAdmin = user?.id === row.id_usuario;
                      const obrasUsuario = obrasPorUsuario[row.id_usuario] ?? [];
                      const isBusy = busyUserId === row.id_usuario;
                      const roleLocked =
                        isRowAdmin ||
                        isCurrentAdmin ||
                        !row.activo ||
                        obrasUsuario.length > 0 ||
                        isBusy;
                      const isMenuOpen = openMenuUserId === row.id_usuario;

                      return (
                        <tr
                          key={row.id_usuario}
                          className="hover:bg-subtle/60 transition-colors"
                        >
                          <td className="py-2.5 px-5">
                            <div className="font-medium text-fg ">
                              {row.nombre_completo}
                            </div>
                            <div className="text-[10px] text-fg-muted font-mono">
                              ID #{row.id_usuario}
                            </div>
                          </td>

                          <td className="py-2.5 px-4 text-fg-muted ">
                            {row.correo}
                          </td>

                          <td className="py-2.5 px-4">
                            {isRowAdmin ? (
                              <span className="font-semibold text-fg ">
                                Administrador
                              </span>
                            ) : (
                              <div className="relative inline-flex items-center w-44">
                                <select
                                  aria-label={`Rol único de ${row.nombre_completo}`}
                                  value={row.id_rol_usuario}
                                  disabled={roleLocked}
                                  onChange={(e) =>
                                    void handleRoleChange(row, Number(e.target.value))
                                  }
                                  className={`w-full appearance-none rounded-md border px-2.5 py-1.5 pr-7 text-xs font-medium transition-colors ${
                                    roleLocked
                                      ? 'bg-subtle border-line-strong text-fg-muted cursor-not-allowed'
                                      : 'bg-canvas border-line-strong text-fg cursor-pointer hover:border-line-strong'
                                  }`}
                                >
                                  {operationalRoles.map((r) => (
                                    <option
                                      key={r.id_rol_usuario}
                                      value={r.id_rol_usuario}
                                    >
                                      {formatRoleLabel(r.nombre)}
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
                            {obrasUsuario.length === 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-info-bg text-accent text-[11px] font-medium">
                                -
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {obrasUsuario.map((obraLabel) => (
                                  <span
                                    key={obraLabel}
                                    className="inline-flex items-center px-2 py-0.5 rounded bg-info-bg text-accent text-[11px] font-medium"
                                  >
                                    {obraLabel}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-4">
                            {isRowAdmin && row.activo ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-ok-bg text-ok-fg text-[11px] font-semibold">
                                Activo
                              </span>
                            ) : (
                              <div
                                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                  row.activo
                                    ? 'bg-ok-bg text-ok-fg '
                                    : 'bg-danger-bg text-danger-fg '
                                }`}
                              >
                                <span>{row.activo ? 'Activo' : 'Suspendido'}</span>
                                {row.activo && !isCurrentAdmin && (
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={row.activo}
                                    aria-label={`Suspender cuenta de ${row.nombre_completo}`}
                                    disabled={isBusy}
                                    onClick={() => void handleSuspendUser(row)}
                                    className="w-7 h-4 rounded-full p-0.5 transition-colors flex items-center bg-ok-solid justify-end cursor-pointer disabled:opacity-50"
                                  >
                                    <span className="w-3 h-3 rounded-full bg-surface block" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-5 text-right relative">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setOpenMenuUserId((prev) =>
                                  prev === row.id_usuario ? null : row.id_usuario
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-line-strong bg-surface hover:bg-subtle text-[11px] font-medium text-fg-soft cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <>
                                  <span>Acciones</span>
                                  <ChevronDown
                                    className={`w-3 h-3 text-fg-muted transition-transform ${
                                      isMenuOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                </>
                              )}
                            </button>

                            {isMenuOpen && (
                              <div className="absolute right-5 mt-1 w-52 bg-surface border border-line-strong rounded-lg shadow-lg py-1 z-30 text-left text-xs">
                                {row.activo && !isCurrentAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleSuspendUser(row)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-subtle cursor-pointer font-medium text-danger-fg"
                                  >
                                    Suspender cuenta (lógica)
                                  </button>
                                ) : (
                                  <span className="block px-3 py-1.5 text-[11px] text-fg-muted">
                                    {isCurrentAdmin
                                      ? 'Cuenta protegida (sesión actual)'
                                      : 'Cuenta suspendida'}
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuUserId(null);
                                    setManualTab({
                                      section: activeSubSection,
                                      tab: 'vinculacion',
                                    });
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

            <div className="px-5 py-3.5 border-t border-line flex items-center justify-between text-xs text-fg-muted ">
              <span>
                Mostrando{' '}
                {filteredUsers.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, filteredUsers.length)} de{' '}
                {filteredUsers.length} usuarios
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-md border border-line-strong text-fg-muted disabled:opacity-50 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-md border border-line-strong text-fg-soft hover:bg-subtle disabled:opacity-50 cursor-pointer"
                >
                  Siguiente
                </button>
              </div>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-line p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg ">
                Vista previa de trazabilidad / logs
              </h3>
              <span className="px-2.5 py-1 rounded-md bg-info-bg text-accent text-[11px] font-semibold">
                Inmutable
              </span>
            </div>

            {logs.length === 0 ? (
              <p className="text-xs text-fg-muted py-2">
                Sin registros de auditoría recientes.
              </p>
            ) : (
              <div className="divide-y divide-line text-xs">
                {logs.map((entry) => (
                  <div
                    key={entry.id_log}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                  >
                    <span className="w-44 text-[11px] text-fg-muted shrink-0 font-mono">
                      {formatUtcDate(entry.fecha_inicio)}
                    </span>
                    <span className="w-44 font-medium text-fg shrink-0">
                      {userNameMap.get(entry.id_usuario) ?? `Usuario #${entry.id_usuario}`}
                    </span>
                    <span className="w-28 font-mono text-[11px] text-fg-soft shrink-0">
                      Acción #{entry.id_accion}
                    </span>
                    <span className="flex-1 text-fg-muted ">
                      {entry.id_obra
                        ? obraNameMap.get(entry.id_obra) ?? `Obra #${entry.id_obra}`
                        : 'GLOBAL'}{' '}
                      · IP {entry.ip_origen ?? 'N/D'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1 flex items-center gap-1.5 text-[11px] text-fg-muted">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                Esta vista muestra registros inmutables consultados directamente de auditoría.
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
        onClose={() => setCreateUserModalOpen(false)}
        onUserCreated={async (created) => {
          setFeedbackSuccess(
            `Usuario "${created.nombre_completo}" registrado correctamente (ID #${created.id_usuario}).`
          );
          await loadAccountsData();
        }}
      />
    </div>
  );
};
