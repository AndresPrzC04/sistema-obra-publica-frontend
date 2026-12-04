import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Plus,
  Building2,
  X,
  ShieldAlert,
  Loader2,
  UserMinus,
} from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { useToast } from '../../hooks/useToast';
import { useObra } from '../../hooks/useObra';
import { getTodayLocalISO } from '../../utils/formatters';
import { validarMontoPositivo, validarRangoFechas } from '../../utils/validators';
import {
  adminService,
  type BackendObraAsignacion,
  type BackendUsuario,
} from '../../services/admin.service';
import type { OperationalRole } from '../../types/obra.types';

interface ActiveRoleAssignment {
  idAsignacion: number;
  idUsuario: number;
  nombre: string;
  correo: string;
}

interface ObraStaffSlots {
  RESIDENTE: ActiveRoleAssignment | null;
  SUPERVISOR: ActiveRoleAssignment | null;
  SUPERINTENDENTE: ActiveRoleAssignment | null;
}

export const AdminVinculacionTab: React.FC = () => {
  const { obras, addObra, refreshObras } = useObra();
  const { notifySuccess, notifyError } = useToast();

  const [usuarios, setUsuarios] = useState<BackendUsuario[]>([]);
  const [asignacionesByObra, setAsignacionesByObra] = useState<
    Record<string, BackendObraAsignacion[]>
  >({});
  const [loadingData, setLoadingData] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [hoyISO] = useState(() => getTodayLocalISO());

  const [selectedObraId, setSelectedObraId] = useState<string>('');
  const [rolSlot, setRolSlot] = useState<OperationalRole>('RESIDENTE');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Alta de Obra nueva
  const [showNewObraModal, setShowNewObraModal] = useState(false);
  const [nombreObra, setNombreObra] = useState('');
  const [presupuestoTotal, setPresupuestoTotal] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [obraFieldErrors, setObraFieldErrors] = useState<Record<string, string>>({});
  const [obraError, setObraError] = useState<string | null>(null);
  const [creatingObra, setCreatingObra] = useState(false);

  const effectiveObraId = useMemo(() => {
    if (selectedObraId && obras.some((o) => o.id === selectedObraId)) {
      return selectedObraId;
    }
    return obras[0]?.id ?? '';
  }, [obras, selectedObraId]);

  const loadAllAssignments = useCallback(
    async (targetObras = obras) => {
      setLoadingData(true);
      setErrorMsg(null);
      try {
        const usersList = await adminService.listUsuarios();
        setUsuarios(usersList);

        const entries = await Promise.all(
          targetObras.map(async (obra) => {
            const idNum = obra.idObra ?? Number(obra.id);
            if (!Number.isInteger(idNum) || idNum <= 0) {
              return [obra.id, [] as BackendObraAsignacion[]] as const;
            }
            try {
              const list = await adminService.listAsignacionesByObra(idNum);
              return [obra.id, list] as const;
            } catch {
              return [obra.id, [] as BackendObraAsignacion[]] as const;
            }
          })
        );

        const map: Record<string, BackendObraAsignacion[]> = {};
        for (const [key, value] of entries) {
          map[key] = value;
        }
        setAsignacionesByObra(map);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las asignaciones de personal operativo.'
        );
      } finally {
        setLoadingData(false);
      }
    },
    [obras]
  );

  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      try {
        const usersList = await adminService.listUsuarios();
        if (cancelled) return;
        setUsuarios(usersList);

        const entries = await Promise.all(
          obras.map(async (obra) => {
            const idNum = obra.idObra ?? Number(obra.id);
            if (!Number.isInteger(idNum) || idNum <= 0) {
              return [obra.id, [] as BackendObraAsignacion[]] as const;
            }
            try {
              const list = await adminService.listAsignacionesByObra(idNum);
              return [obra.id, list] as const;
            } catch {
              return [obra.id, [] as BackendObraAsignacion[]] as const;
            }
          })
        );

        if (cancelled) return;
        const map: Record<string, BackendObraAsignacion[]> = {};
        for (const [key, value] of entries) {
          map[key] = value;
        }
        setAsignacionesByObra(map);
        setErrorMsg(null);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudieron cargar las asignaciones de personal operativo.'
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [obras]);

  const usuariosById = useMemo(() => {
    const map: Record<number, BackendUsuario> = {};
    for (const u of usuarios) {
      map[u.id_usuario] = u;
    }
    return map;
  }, [usuarios]);

  const candidatosPorRol = useMemo<Record<OperationalRole, BackendUsuario[]>>(() => {
    const grouped: Record<OperationalRole, BackendUsuario[]> = {
      RESIDENTE: [],
      SUPERVISOR: [],
      SUPERINTENDENTE: [],
    };
    for (const u of usuarios) {
      if (!u.activo) continue;
      const roleName = (u.rol?.nombre ?? '').toUpperCase();
      if (roleName === 'RESIDENTE') grouped.RESIDENTE.push(u);
      else if (roleName === 'SUPERVISOR') grouped.SUPERVISOR.push(u);
      else if (roleName === 'SUPERINTENDENTE') grouped.SUPERINTENDENTE.push(u);
    }
    return grouped;
  }, [usuarios]);

  const staffByObra = useMemo<Record<string, ObraStaffSlots>>(() => {
    const result: Record<string, ObraStaffSlots> = {};
    for (const obra of obras) {
      const slots: ObraStaffSlots = {
        RESIDENTE: null,
        SUPERVISOR: null,
        SUPERINTENDENTE: null,
      };
      const list = asignacionesByObra[obra.id] ?? [];
      for (const asig of list) {
        const esActiva =
          asig.activa === true ||
          (asig.activa === undefined &&
            (!asig.fecha_fin_asignacion || asig.fecha_fin_asignacion > hoyISO));
        if (!esActiva) continue;
        const u = usuariosById[asig.id_usuario];
        if (!u) continue;
        const roleName = (u.rol?.nombre ?? '').toUpperCase();
        const item: ActiveRoleAssignment = {
          idAsignacion: asig.id_asignacion,
          idUsuario: u.id_usuario,
          nombre: u.nombre_completo,
          correo: u.correo,
        };
        if (roleName === 'RESIDENTE' && !slots.RESIDENTE) slots.RESIDENTE = item;
        else if (roleName === 'SUPERVISOR' && !slots.SUPERVISOR) slots.SUPERVISOR = item;
        else if (roleName === 'SUPERINTENDENTE' && !slots.SUPERINTENDENTE) {
          slots.SUPERINTENDENTE = item;
        }
      }
      result[obra.id] = slots;
    }
    return result;
  }, [obras, asignacionesByObra, usuariosById, hoyISO]);

  const activeCandidates = candidatosPorRol[rolSlot];
  const effectiveUserId = useMemo(() => {
    if (
      selectedUserId &&
      activeCandidates.some((u) => String(u.id_usuario) === selectedUserId)
    ) {
      return selectedUserId;
    }
    return activeCandidates[0] ? String(activeCandidates[0].id_usuario) : '';
  }, [selectedUserId, activeCandidates]);

  const currentSlotAssignee = effectiveObraId
    ? (staffByObra[effectiveObraId]?.[rolSlot] ?? null)
    : null;

  const handleAsignarORelevo = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);
    setErrorMsg(null);

    const idObraNum = Number(effectiveObraId);
    const idUsuarioNum = Number(effectiveUserId);
    if (!Number.isInteger(idObraNum) || idObraNum <= 0) {
      setErrorMsg('Selecciona una obra válida.');
      return;
    }
    if (!Number.isInteger(idUsuarioNum) || idUsuarioNum <= 0) {
      setErrorMsg(`No hay usuarios activos disponibles con el rol ${rolSlot}.`);
      return;
    }

    const todayIso = getTodayLocalISO();
    const obraSeleccionada = obras.find((o) => Number(o.idObra ?? o.id) === idObraNum);
    const nombreObraLabel = obraSeleccionada?.nombre ?? 'la obra seleccionada';

    setActionLoading(true);
    try {
      if (currentSlotAssignee) {
        if (currentSlotAssignee.idUsuario === idUsuarioNum) {
          setErrorMsg('El usuario seleccionado ya se encuentra asignado a este puesto en la obra.');
          return;
        }
        await adminService.ejecutarRelevo({
          id_obra: idObraNum,
          id_usuario_saliente: currentSlotAssignee.idUsuario,
          id_usuario_entrante: idUsuarioNum,
          fecha_relevo: todayIso,
        });
        const entrante = usuariosById[idUsuarioNum];
        const msg = `Relevo operativo ejecutado en "${nombreObraLabel}" (${rolSlot}): ${currentSlotAssignee.nombre} → ${
          entrante?.nombre_completo ?? 'Usuario seleccionado'
        }.`;
        setMensaje(msg);
        notifySuccess('Ejecutar relevo operativo', msg);
      } else {
        await adminService.createAsignacion({
          id_obra: idObraNum,
          id_usuario: idUsuarioNum,
          fecha_inicio_asignacion: todayIso,
        });
        const asignado = usuariosById[idUsuarioNum];
        const msg = `Asignación registrada en "${nombreObraLabel}" para ${rolSlot}: ${
          asignado?.nombre_completo ?? 'Usuario seleccionado'
        }.`;
        setMensaje(msg);
        notifySuccess('Asignar personal a obra', msg);
      }

      const [updatedObraAsigs, refreshedObras] = await Promise.all([
        adminService.listAsignacionesByObra(idObraNum).catch(() => null),
        refreshObras(),
      ]);
      if (updatedObraAsigs) {
        setAsignacionesByObra((prev) => ({
          ...prev,
          [String(idObraNum)]: updatedObraAsigs,
        }));
      }
      await loadAllAssignments(refreshedObras.length > 0 ? refreshedObras : obras);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la asignación o relevo en el servidor.';
      setErrorMsg(msg);
      notifyError('Asignación / Relevo operativo', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDesvincular = async (
    obraId: string,
    slot: OperationalRole,
    assignee: ActiveRoleAssignment
  ) => {
    setMensaje(null);
    setErrorMsg(null);
    setActionLoading(true);
    try {
      await adminService.desvincularAsignacion(assignee.idAsignacion);
      const obraTarget = obras.find((o) => o.id === obraId);
      const msg = `${assignee.nombre} (${slot}) desvinculado de "${obraTarget?.nombre ?? 'la obra seleccionada'}". Si la obra estaba en ejecución puede pasar a alerta de vacante operativa.`;
      setMensaje(msg);
      notifySuccess('Desvincular asignación', msg);
      const idObraNum = Number(obraId);
      const [updatedObraAsigs, refreshedObras] = await Promise.all([
        Number.isInteger(idObraNum) && idObraNum > 0
          ? adminService.listAsignacionesByObra(idObraNum).catch(() => null)
          : Promise.resolve(null),
        refreshObras(),
      ]);
      if (updatedObraAsigs) {
        setAsignacionesByObra((prev) => ({
          ...prev,
          [obraId]: updatedObraAsigs,
        }));
      }
      await loadAllAssignments(refreshedObras.length > 0 ? refreshedObras : obras);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo desvincular la asignación.';
      setErrorMsg(msg);
      notifyError('Desvincular asignación', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateObra = async (e: React.FormEvent) => {
    e.preventDefault();
    setObraError(null);

    const monto = Number(presupuestoTotal);
    const errs: Record<string, string> = {};
    if (!nombreObra.trim()) {
      errs.nombreObra = 'Captura el nombre de la obra.';
    }
    const montoCheck = validarMontoPositivo(presupuestoTotal, 'El presupuesto total');
    if (!montoCheck.valido) {
      errs.presupuestoTotal = montoCheck.error ?? 'El presupuesto total debe ser mayor a $0.00 MXN.';
    }
    if (!fechaInicio) {
      errs.fechaInicio = 'Selecciona la fecha de inicio.';
    }
    if (!fechaFin) {
      errs.fechaFin = 'Selecciona la fecha de término.';
    } else if (fechaInicio) {
      const rangoCheck = validarRangoFechas(fechaInicio, fechaFin, {
        inicioLabel: 'fecha de inicio',
        finLabel: 'fecha de fin',
      });
      if (!rangoCheck.valido) {
        errs.fechaFin = rangoCheck.error ?? 'La fecha de fin no puede ser anterior a la fecha de inicio.';
      }
    }
    setObraFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setCreatingObra(true);
    try {
      const creada = await addObra({
        nombre_obra: nombreObra,
        presupuesto_total: monto,
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        lugar_obra: ubicacion,
      });

      setSelectedObraId(creada.id);
      setNombreObra('');
      setPresupuestoTotal('');
      setFechaInicio('');
      setFechaFin('');
      setUbicacion('');
      setObraFieldErrors({});
      setShowNewObraModal(false);
      const msg = `Obra nueva registrada correctamente ("${creada.nombre}") con presupuesto de ${creada.montoLabel} MXN.`;
      setMensaje(msg);
      notifySuccess('Registrar nueva obra', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo registrar la obra en el servidor.';
      setObraError(msg);
      notifyError('Registrar nueva obra', msg);
    } finally {
      setCreatingObra(false);
    }
  };

  const renderSlotCell = (
    obraId: string,
    role: OperationalRole,
    label: string,
    assignee: ActiveRoleAssignment | null
  ) => (
    <div className="p-2.5 rounded-lg bg-canvas border border-line flex items-start justify-between gap-2">
      <div className="min-w-0">
        <span className="text-[10px] text-fg-muted block uppercase">{label}</span>
        {assignee ? (
          <>
            <span className="font-medium text-fg block truncate">{assignee.nombre}</span>
            <span className="text-[10px] text-fg-muted block truncate">{assignee.correo}</span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1 text-danger-fg font-medium mt-0.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Vacante</span>
          </span>
        )}
      </div>

      {assignee && (
        <button
          type="button"
          disabled={actionLoading}
          onClick={() => void handleDesvincular(obraId, role, assignee)}
          title={`Desvincular ${label}`}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line-strong hover:border-danger-line hover:text-danger-fg text-[10px] font-medium text-fg-muted shrink-0 cursor-pointer disabled:opacity-50"
        >
          <UserMinus className="w-3 h-3" />
          <span>Desvincular</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Acción rápida: Alta de Obra Nueva */}
      <div className="bg-surface border border-line rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-info-bg text-accent flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-fg">
              Catálogo de Obras y Asignación Operativa
            </h2>
            <p className="text-[11px] text-fg-muted">
              Da de alta nuevas obras públicas y vincula, desvincula o releva Residente, Supervisor y Superintendente.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setObraError(null);
            setShowNewObraModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Alta de Obra nueva</span>
        </button>
      </div>

      <form
        onSubmit={(e) => void handleAsignarORelevo(e)}
        className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-fg">
              Asignación y relevo de personal operativo
            </h2>
            <p className="text-[11px] text-fg-muted mt-0.5">
              {currentSlotAssignee
                ? `Puesto ocupado actualmente por ${currentSlotAssignee.nombre}: al guardar se ejecutará el relevo operativo correspondiente.`
                : 'Puesto vacante: al guardar se registrará una nueva asignación activa.'}
            </p>
          </div>
          <RefreshCw className={`w-4 h-4 text-accent ${loadingData ? 'animate-spin' : ''}`} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">Obra</label>
            <select
              value={effectiveObraId}
              disabled={obras.length === 0 || actionLoading}
              onChange={(e) => setSelectedObraId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              {obras.length === 0 ? (
                <option value="">Sin obras registradas</option>
              ) : (
                obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">Área / Rol operativo</label>
            <select
              value={rolSlot}
              disabled={actionLoading}
              onChange={(e) => {
                setRolSlot(e.target.value as OperationalRole);
                setSelectedUserId('');
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              <option value="RESIDENTE">RESIDENTE</option>
              <option value="SUPERVISOR">SUPERVISOR</option>
              <option value="SUPERINTENDENTE">SUPERINTENDENTE</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">Usuario activo a asignar</label>
            <select
              value={effectiveUserId}
              disabled={activeCandidates.length === 0 || actionLoading}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              {activeCandidates.length === 0 ? (
                <option value="">Sin candidatos activos para {rolSlot}</option>
              ) : (
                activeCandidates.map((u) => (
                  <option key={u.id_usuario} value={String(u.id_usuario)}>
                    {u.nombre_completo} ({u.correo})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {mensaje && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-ok-bg border border-ok-line text-ok-fg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{mensaje}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={actionLoading || !effectiveObraId || !effectiveUserId}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white font-semibold cursor-pointer"
          >
            {actionLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>
              {currentSlotAssignee ? 'Ejecutar relevo operativo' : 'Guardar asignación'}
            </span>
          </button>
        </div>
      </form>

      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {loadingData ? (
          <div className="p-8 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Consultando asignaciones por obra...</span>
          </div>
        ) : obras.length === 0 ? (
          <div className="p-8 text-center text-xs text-fg-muted">
            Aún no existen obras registradas. Crea la primera obra para asignar personal operativo.
          </div>
        ) : (
          <div className="divide-y divide-line text-xs">
            {obras.map((obra) => {
              const slots = staffByObra[obra.id] ?? {
                RESIDENTE: null,
                SUPERVISOR: null,
                SUPERINTENDENTE: null,
              };
              return (
                <div key={obra.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-fg">{obra.nombre}</span>
                    </div>
                    <StatusBadge status={obra.estado} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {renderSlotCell(obra.id, 'RESIDENTE', 'Residente', slots.RESIDENTE)}
                    {renderSlotCell(obra.id, 'SUPERVISOR', 'Supervisor', slots.SUPERVISOR)}
                    {renderSlotCell(
                      obra.id,
                      'SUPERINTENDENTE',
                      'Superintendente',
                      slots.SUPERINTENDENTE
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Alta de Obra Nueva */}
      {showNewObraModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !creatingObra && setShowNewObraModal(false)}
        >
          <form
            onSubmit={(e) => void handleCreateObra(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 shadow-xl space-y-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-fg">Alta de Obra nueva</h3>
              </div>
              <button
                type="button"
                disabled={creatingObra}
                onClick={() => setShowNewObraModal(false)}
                aria-label="Cerrar"
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Nombre de la obra (nombre_obra) *
              </label>
              <input
                type="text"
                disabled={creatingObra}
                value={nombreObra}
                onChange={(e) => {
                  setNombreObra(e.target.value);
                  setObraFieldErrors((p) => ({ ...p, nombreObra: '' }));
                }}
                placeholder="Ej. Construcción de Paso Desnivel Norte"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {obraFieldErrors.nombreObra && (
                <p className="text-[11px] text-danger-fg mt-1">{obraFieldErrors.nombreObra}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Presupuesto total MXN (presupuesto_total) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  disabled={creatingObra}
                  value={presupuestoTotal}
                  onChange={(e) => {
                    setPresupuestoTotal(e.target.value);
                    setObraFieldErrors((p) => ({ ...p, presupuestoTotal: '' }));
                  }}
                  placeholder="Ej. 18500000"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {obraFieldErrors.presupuestoTotal && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {obraFieldErrors.presupuestoTotal}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Lugar de la obra (lugar_obra)
                </label>
                <input
                  type="text"
                  disabled={creatingObra}
                  value={ubicacion}
                  onChange={(e) => setUbicacion(e.target.value)}
                  placeholder="Ej. San Pedro Garza García, N.L."
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Fecha de inicio (fecha_inicio) *
                </label>
                <input
                  type="date"
                  disabled={creatingObra}
                  value={fechaInicio}
                  onChange={(e) => {
                    setFechaInicio(e.target.value);
                    setObraFieldErrors((p) => ({ ...p, fechaInicio: '', fechaFin: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {obraFieldErrors.fechaInicio && (
                  <p className="text-[11px] text-danger-fg mt-1">{obraFieldErrors.fechaInicio}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Fecha de fin (fecha_fin) *
                </label>
                <input
                  type="date"
                  disabled={creatingObra}
                  value={fechaFin}
                  onChange={(e) => {
                    setFechaFin(e.target.value);
                    setObraFieldErrors((p) => ({ ...p, fechaFin: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {obraFieldErrors.fechaFin && (
                  <p className="text-[11px] text-danger-fg mt-1">{obraFieldErrors.fechaFin}</p>
                )}
              </div>
            </div>

            {obraError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{obraError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button
                type="button"
                disabled={creatingObra}
                onClick={() => setShowNewObraModal(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creatingObra}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {creatingObra && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{creatingObra ? 'Registrando...' : 'Registrar obra'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
