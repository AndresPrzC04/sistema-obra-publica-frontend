import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Loader2,
  UserMinus,
  ArrowLeftRight,
} from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import {
  adminService,
  type ObraAsignacionPublic,
  type ObraPublic,
  type RolUsuarioPublic,
  type UsuarioPublic,
} from '../../services/admin.service';

type OperationalRoleSlot = 'RESIDENTE' | 'SUPERVISOR' | 'SUPERINTENDENTE';

interface ActiveSlotInfo {
  asignacion: ObraAsignacionPublic;
  usuario: UsuarioPublic;
}

interface ObraConAsignaciones {
  obra: ObraPublic;
  asignaciones: ObraAsignacionPublic[];
  slots: Record<OperationalRoleSlot, ActiveSlotInfo | null>;
}

const OPERATIONAL_SLOTS: readonly OperationalRoleSlot[] = [
  'RESIDENTE',
  'SUPERVISOR',
  'SUPERINTENDENTE',
];

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const AdminVinculacionTab: React.FC = () => {
  const [obras, setObras] = useState<ObraPublic[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioPublic[]>([]);
  const [roles, setRoles] = useState<RolUsuarioPublic[]>([]);
  const [asignacionesByObra, setAsignacionesByObra] = useState<
    Record<number, ObraAsignacionPublic[]>
  >({});

  const [selectedObraId, setSelectedObraId] = useState<number | null>(null);
  const [rolSlot, setRolSlot] = useState<OperationalRoleSlot>('RESIDENTE');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [fechaInicio, setFechaInicio] = useState<string>(getTodayIso);
  const [fechaFin, setFechaFin] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyAsignacionId, setBusyAsignacionId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [obrasData, usuariosData, rolesData] = await Promise.all([
        adminService.getObras(0, 100),
        adminService.getUsuarios(),
        adminService.getRoles(),
      ]);

      setObras(obrasData);
      setUsuarios(usuariosData);
      setRoles(rolesData);

      const results = await Promise.all(
        obrasData.map(async (obra) => {
          try {
            const list = await adminService.getAsignacionesPorObra(obra.id_obra);
            return [obra.id_obra, list] as const;
          } catch {
            return [obra.id_obra, [] as ObraAsignacionPublic[]] as const;
          }
        })
      );

      const mapa: Record<number, ObraAsignacionPublic[]> = {};
      for (const [idObra, list] of results) {
        mapa[idObra] = list;
      }
      setAsignacionesByObra(mapa);

      setSelectedObraId((prev) => {
        if (prev !== null && obrasData.some((o) => o.id_obra === prev)) {
          return prev;
        }
        return obrasData.length > 0 ? obrasData[0].id_obra : null;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las obras y asignaciones.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roleNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of roles) {
      map.set(r.id_rol_usuario, r.nombre.toUpperCase());
    }
    return map;
  }, [roles]);

  const userMap = useMemo(() => {
    const map = new Map<number, UsuarioPublic>();
    for (const u of usuarios) {
      map.set(u.id_usuario, u);
    }
    return map;
  }, [usuarios]);

  const getRoleOfUser = useCallback(
    (u: UsuarioPublic): string =>
      (u.rol?.nombre ?? roleNameMap.get(u.id_rol_usuario) ?? '').toUpperCase(),
    [roleNameMap]
  );

  const candidatosPorRol = useMemo(() => {
    const groups: Record<OperationalRoleSlot, UsuarioPublic[]> = {
      RESIDENTE: [],
      SUPERVISOR: [],
      SUPERINTENDENTE: [],
    };
    for (const u of usuarios) {
      if (!u.activo) continue;
      const r = getRoleOfUser(u) as OperationalRoleSlot;
      if (r in groups) {
        groups[r].push(u);
      }
    }
    return groups;
  }, [usuarios, getRoleOfUser]);

  const candidatosActuales = candidatosPorRol[rolSlot];
  const effectiveUserId: number | null =
    selectedUserId !== null &&
    candidatosActuales.some((u) => u.id_usuario === selectedUserId)
      ? selectedUserId
      : candidatosActuales.length > 0
        ? candidatosActuales[0].id_usuario
        : null;

  const filas: ObraConAsignaciones[] = useMemo(() => {
    const todayIso = getTodayIso();
    return obras.map((obra) => {
      const asigs = asignacionesByObra[obra.id_obra] ?? [];
      const slots: Record<OperationalRoleSlot, ActiveSlotInfo | null> = {
        RESIDENTE: null,
        SUPERVISOR: null,
        SUPERINTENDENTE: null,
      };

      for (const asig of asigs) {
        const usr = userMap.get(asig.id_usuario);
        if (!usr || !usr.activo) continue;
        const vigente =
          !asig.fecha_fin_asignacion || asig.fecha_fin_asignacion >= todayIso;
        if (!vigente) continue;

        const r = getRoleOfUser(usr) as OperationalRoleSlot;
        if (r in slots && !slots[r]) {
          slots[r] = { asignacion: asig, usuario: usr };
        }
      }

      return { obra, asignaciones: asigs, slots };
    });
  }, [obras, asignacionesByObra, userMap, getRoleOfUser]);

  const selectedObraRow = useMemo(
    () => filas.find((f) => f.obra.id_obra === selectedObraId) ?? null,
    [filas, selectedObraId]
  );

  const currentSlotOccupant = selectedObraRow?.slots[rolSlot] ?? null;
  const willExecuteRelevo =
    currentSlotOccupant !== null &&
    effectiveUserId !== null &&
    currentSlotOccupant.usuario.id_usuario !== effectiveUserId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (selectedObraId === null || effectiveUserId === null) {
      setErrorMsg('Selecciona una obra y un usuario activo del rol elegido.');
      return;
    }

    if (
      currentSlotOccupant &&
      currentSlotOccupant.usuario.id_usuario === effectiveUserId
    ) {
      setErrorMsg(
        `${currentSlotOccupant.usuario.nombre_completo} ya ocupa el puesto de ${rolSlot} en esta obra.`
      );
      return;
    }

    setSubmitting(true);
    try {
      if (willExecuteRelevo && currentSlotOccupant) {
        const res = await adminService.ejecutarRelevo({
          id_obra: Number(selectedObraId),
          id_usuario_saliente: currentSlotOccupant.usuario.id_usuario,
          id_usuario_entrante: Number(effectiveUserId),
          fecha_relevo: fechaInicio || getTodayIso(),
        });
        setSuccessMsg(
          typeof res?.mensaje === 'string'
            ? res.mensaje
            : `Relevo operativo ejecutado en Obra #${selectedObraId} para ${rolSlot}.`
        );
      } else {
        await adminService.createAsignacion({
          id_obra: Number(selectedObraId),
          id_usuario: Number(effectiveUserId),
          fecha_inicio_asignacion: fechaInicio || getTodayIso(),
          fecha_fin_asignacion: fechaFin || null,
        });
        const assignedUser = userMap.get(Number(effectiveUserId));
        setSuccessMsg(
          `Asignación registrada en Obra #${selectedObraId}: ${
            assignedUser?.nombre_completo ?? `Usuario #${effectiveUserId}`
          } (${rolSlot}).`
        );
      }
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la asignación o el relevo operativo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDesvincular = async (asig: ObraAsignacionPublic, userName: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyAsignacionId(asig.id_asignacion);
    try {
      const res = await adminService.desvincularAsignacion(asig.id_asignacion);
      setSuccessMsg(
        `${res.mensaje} (${userName} · ${res.alerta_sistema}).`
      );
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo desvincular al usuario de la obra.'
      );
    } finally {
      setBusyAsignacionId(null);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-fg ">
              Asignación y relevo de personal operativo (RF-ADM-03)
            </h2>
            <p className="text-[11px] text-fg-muted mt-0.5">
              Máximo 1 Residente, 1 Supervisor y 1 Superintendente activos por obra (RN-ADM-03.2).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong text-[11px] text-fg-soft hover:bg-subtle cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-accent ${loading ? 'animate-spin' : ''}`} />
            <span>Recargar</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">Obra</label>
            <select
              value={selectedObraId ?? ''}
              onChange={(e) => setSelectedObraId(Number(e.target.value))}
              disabled={loading || submitting || obras.length === 0}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer disabled:opacity-60"
            >
              {obras.length === 0 ? (
                <option value="">Sin obras registradas</option>
              ) : (
                obras.map((o) => (
                  <option key={o.id_obra} value={o.id_obra}>
                    #{o.id_obra} · {o.nombre_obra}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">Rol operativo</label>
            <select
              value={rolSlot}
              onChange={(e) => {
                const nextSlot = e.target.value as OperationalRoleSlot;
                setRolSlot(nextSlot);
                setSelectedUserId(
                  candidatosPorRol[nextSlot].length > 0
                    ? candidatosPorRol[nextSlot][0].id_usuario
                    : null
                );
              }}
              disabled={loading || submitting}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer disabled:opacity-60"
            >
              {OPERATIONAL_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">Usuario activo a asignar</label>
            <select
              value={effectiveUserId ?? ''}
              onChange={(e) => setSelectedUserId(Number(e.target.value))}
              disabled={loading || submitting || candidatosActuales.length === 0}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer disabled:opacity-60"
            >
              {candidatosActuales.length === 0 ? (
                <option value="">Sin usuarios activos con rol {rolSlot}</option>
              ) : (
                candidatosActuales.map((u) => (
                  <option key={u.id_usuario} value={u.id_usuario}>
                    #{u.id_usuario} · {u.nombre_completo}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] text-fg-muted">
              {willExecuteRelevo ? 'Fecha de relevo' : 'Fecha inicio de asignación'}
            </label>
            <input
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
              disabled={submitting}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
            />
          </div>

          {!willExecuteRelevo && (
            <div className="space-y-1">
              <label className="text-[11px] text-fg-muted">
                Fecha fin de asignación (opcional, por defecto fin de obra)
              </label>
              <input
                type="date"
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                disabled={submitting}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
              />
            </div>
          )}
        </div>

        {willExecuteRelevo && currentSlotOccupant && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-warn-bg border border-warn-line text-warn-fg">
            <ArrowLeftRight className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Esta obra ya tiene asignado a{' '}
              <strong>{currentSlotOccupant.usuario.nombre_completo}</strong> como{' '}
              <strong>{rolSlot}</strong>. Al confirmar se ejecutará un relevo operativo automático.
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-ok-bg border border-ok-line text-ok-fg">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || submitting || selectedObraId === null || effectiveUserId === null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : willExecuteRelevo ? (
              <ArrowLeftRight className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? 'Guardando...'
                : willExecuteRelevo
                  ? 'Ejecutar relevo operativo'
                  : 'Guardar asignación'}
            </span>
          </button>
        </div>
      </form>

      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Cargando obras y asignaciones...</span>
          </div>
        ) : filas.length === 0 ? (
          <div className="py-10 text-center text-xs text-fg-muted">
            No hay obras registradas en el sistema.
          </div>
        ) : (
          <div className="divide-y divide-line text-xs">
            {filas.map(({ obra, slots }) => (
              <div key={obra.id_obra} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-accent mr-2 font-mono">
                      Obra #{obra.id_obra}
                    </span>
                    <span className="font-semibold text-fg ">{obra.nombre_obra}</span>
                    <span className="ml-2 text-[11px] text-fg-muted">
                      ({obra.fecha_inicio} → {obra.fecha_fin})
                    </span>
                  </div>
                  <StatusBadge status={obra.clave_estatus ?? 'EN_CONFIGURACION'} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {OPERATIONAL_SLOTS.map((slot) => {
                    const info = slots[slot];
                    const isBusy =
                      info !== null && busyAsignacionId === info.asignacion.id_asignacion;

                    return (
                      <div
                        key={slot}
                        className="p-3 rounded-lg bg-canvas border border-line space-y-1.5"
                      >
                        <span className="text-[10px] uppercase tracking-wider text-fg-muted block">
                          {slot}
                        </span>
                        {info ? (
                          <div className="space-y-1.5">
                            <div className="font-medium text-fg">
                              {info.usuario.nombre_completo}
                            </div>
                            <div className="text-[10px] text-fg-muted font-mono">
                              ID #{info.usuario.id_usuario} · Desde{' '}
                              {info.asignacion.fecha_inicio_asignacion}
                              {info.asignacion.fecha_fin_asignacion
                                ? ` hasta ${info.asignacion.fecha_fin_asignacion}`
                                : ''}
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleDesvincular(
                                  info.asignacion,
                                  info.usuario.nombre_completo
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-danger-line text-danger-fg hover:bg-danger-bg text-[11px] font-medium cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <UserMinus className="w-3 h-3" />
                              )}
                              <span>Desvincular</span>
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-danger-fg font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Vacante descubierta
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
