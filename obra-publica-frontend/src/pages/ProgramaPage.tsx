import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  AlertTriangle,
  CheckCircle2,
  Search,
  RefreshCw,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useObra } from '../context/ObraContext';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  obrasService,
  type BackendActividadCritica,
} from '../services/obras.service';

type CriticaFilter = 'TODAS' | 'ATRASADAS' | 'EN_TIEMPO';

export const ProgramaPage: React.FC = () => {
  const { selectedObra, hasSelectedObra } = useObra();

  const [actividades, setActividades] = useState<BackendActividadCritica[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CriticaFilter>('TODAS');

  const idObraNum = useMemo(() => {
    const id = selectedObra.idObra ?? Number(selectedObra.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [selectedObra.id, selectedObra.idObra]);

  const loadActividades = useCallback(async () => {
    if (!idObraNum) {
      setActividades([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await obrasService.listActividadesCriticas(idObraNum);
      setActividades(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el monitoreo de actividades críticas.'
      );
    } finally {
      setLoading(false);
    }
  }, [idObraNum]);

  useEffect(() => {
    let cancelled = false;
    if (!idObraNum) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setActividades([]);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    obrasService
      .listActividadesCriticas(idObraNum)
      .then((data) => {
        if (!cancelled) {
          setActividades(data);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar el monitoreo de actividades críticas.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idObraNum]);

  const atrasadasCount = useMemo(
    () => actividades.filter((a) => a.vencida_con_atraso).length,
    [actividades]
  );

  const maxDiasAtraso = useMemo(
    () => actividades.reduce((max, a) => Math.max(max, a.dias_atraso ?? 0), 0),
    [actividades]
  );

  const promedioEjecutado = useMemo(() => {
    if (actividades.length === 0) return 0;
    const sum = actividades.reduce((acc, a) => acc + Number(a.porcentaje_ejecutado ?? 0), 0);
    return Number((sum / actividades.length).toFixed(1));
  }, [actividades]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return actividades.filter((a) => {
      if (filter === 'ATRASADAS' && !a.vencida_con_atraso) return false;
      if (filter === 'EN_TIEMPO' && a.vencida_con_atraso) return false;
      if (!q) return true;
      return (
        a.clave_concepto.toLowerCase().includes(q) ||
        a.descripcion.toLowerCase().includes(q) ||
        (a.fecha_inicio_programada ?? '').includes(q) ||
        (a.fecha_fin_programada ?? '').includes(q)
      );
    });
  }, [actividades, search, filter]);

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {hasSelectedObra
              ? `Obra #${selectedObra.id} · Fechas programadas de Obra_Conceptos (RF-SUP-05)`
              : 'Monitoreo de actividades críticas (RF-SUP-05)'}
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h1 className="text-2xl font-normal text-fg tracking-tight">
              Monitoreo de actividades críticas
            </h1>
            {hasSelectedObra && <StatusBadge status={selectedObra.estado} />}
          </div>
        </div>

        <button
          type="button"
          disabled={loading || !idObraNum}
          onClick={() => void loadActividades()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-semibold text-fg-soft cursor-pointer disabled:opacity-50 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar monitoreo</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-fg-muted">Conceptos monitoreados</p>
          <p className="text-2xl font-bold text-fg mt-1">{actividades.length}</p>
        </div>
        <div
          className={`border rounded-xl p-4 ${
            atrasadasCount > 0
              ? 'bg-danger-bg/50 border-danger-line'
              : 'bg-surface border-line'
          }`}
        >
          <p className={atrasadasCount > 0 ? 'text-danger-fg font-medium' : 'text-fg-muted'}>
            Vencidas con atraso
          </p>
          <p
            className={`text-2xl font-bold mt-1 ${
              atrasadasCount > 0 ? 'text-danger-fg' : 'text-ok-fg'
            }`}
          >
            {atrasadasCount}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-fg-muted">Máximo atraso detectado</p>
          <p
            className={`text-2xl font-bold mt-1 ${
              maxDiasAtraso > 0 ? 'text-danger-fg' : 'text-fg'
            }`}
          >
            {maxDiasAtraso} día(s)
          </p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-fg-muted">Cumplimiento promedio aprobado</p>
          <p className="text-2xl font-bold text-accent mt-1">{promedioEjecutado}%</p>
        </div>
      </div>

      {/* Banner de alerta crítica */}
      <div
        className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-xs ${
          atrasadasCount > 0
            ? 'bg-danger-bg border-danger-line text-danger-fg'
            : 'bg-ok-bg border-ok-line text-ok-fg'
        }`}
      >
        {atrasadasCount > 0 ? (
          <>
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{atrasadasCount} concepto(s) vencido(s) con atraso</strong>: su{' '}
              <code>fecha_fin_programada</code> venció sin alcanzar el 100% de volumen aprobado.
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Sin conceptos vencidos con atraso al corte actual en esta obra.
            </span>
          </>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadActividades()}
            className="underline font-medium cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por clave, concepto o fecha programada"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg focus:border-brand"
          />
        </div>

        <select
          aria-label="Filtrar actividades críticas"
          value={filter}
          onChange={(e) => setFilter(e.target.value as CriticaFilter)}
          className="px-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg-soft cursor-pointer"
        >
          <option value="TODAS">Todas las actividades ({actividades.length})</option>
          <option value="ATRASADAS">Solo vencidas con atraso ({atrasadasCount})</option>
          <option value="EN_TIEMPO">
            En tiempo / Concluidas ({actividades.length - atrasadasCount})
          </option>
        </select>
      </div>

      {/* Listado de conceptos desde GET /obras-contratos/obras/{id}/actividades-criticas */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-fg">
              Seguimiento por concepto de obra ({filtered.length})
            </h2>
          </div>
          <span className="text-[11px] text-fg-muted">
            Fuente: GET /obras-contratos/obras/{idObraNum ?? '—'}/actividades-criticas
          </span>
        </div>

        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Consultando actividades críticas...</span>
          </div>
        ) : !idObraNum ? (
          <div className="p-10 text-center text-xs text-fg-muted">
            Selecciona una obra en &quot;Mis Obras&quot; para consultar sus actividades críticas.
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-fg-muted">
            No se encontraron conceptos que coincidan con el filtro seleccionado.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {filtered.map((act) => {
              const pct = Math.min(100, Math.max(0, Number(act.porcentaje_ejecutado ?? 0)));
              const isOverdue = Boolean(act.vencida_con_atraso);
              const isDone = pct >= 100;

              return (
                <div
                  key={act.id_obra_concepto}
                  className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isOverdue ? 'bg-danger-bg/50 border-l-4 border-l-danger-solid' : ''
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-semibold text-accent">
                        {act.clave_concepto}
                      </span>
                      <span className="text-xs font-semibold text-fg">{act.descripcion}</span>
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-danger-solid text-white text-[10px] font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          Vencida · {act.dias_atraso} día(s) de atraso
                        </span>
                      )}
                      {isDone && !isOverdue && (
                        <span className="px-2 py-0.5 rounded bg-ok-bg text-ok-fg text-[10px] font-semibold">
                          Concluida (100%)
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-fg-muted">
                      Inicio programado:{' '}
                      <strong>{act.fecha_inicio_programada ?? 'Sin definir'}</strong> · Fin
                      programado:{' '}
                      <strong className={isOverdue ? 'text-danger-fg' : 'text-fg-soft'}>
                        {act.fecha_fin_programada ?? 'Sin definir'}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                    <div className="text-[11px] text-fg-muted sm:text-right">
                      <p>
                        Aprobado:{' '}
                        <strong className="text-fg">
                          {Number(act.cantidad_aprobada).toLocaleString('es-MX')}
                        </strong>{' '}
                        / {Number(act.cantidad_presupuestada).toLocaleString('es-MX')}
                      </p>
                      <p className="text-[10px]">Volumen ejecutado aprobado</p>
                    </div>

                    <div className="w-44 space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-fg-muted">Avance aprobado</span>
                        <span
                          className={`font-semibold ${
                            isOverdue
                              ? 'text-danger-fg'
                              : isDone
                              ? 'text-ok-fg'
                              : 'text-accent'
                          }`}
                        >
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2 bg-subtle rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isOverdue
                              ? 'bg-danger-solid'
                              : isDone
                              ? 'bg-ok-solid'
                              : 'bg-brand'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
