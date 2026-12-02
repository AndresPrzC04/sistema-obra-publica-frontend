import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  ArrowRight,
  AlertTriangle,
  Building2,
  Plus,
  Pencil,
  X,
  ShieldAlert,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { useToast } from '../components/common/ToastProvider';
import { obrasService, type BackendObra } from '../services/obras.service';
import type { ObraPortfolioItem, ObraStatus } from '../types/obra.types';

export type { ObraPortfolioItem };

interface MisObrasPageProps {
  selectedObraId?: string;
  onSelectObra: (obra: ObraPortfolioItem) => void;
}

const VALID_OBRA_STATUSES: readonly ObraStatus[] = [
  'EN_CONFIGURACION',
  'EN_EJECUCION',
  'ALERTA_VACANTE_OPERATIVA',
  'SUSPENDIDA',
  'FINIQUITADA',
];

function formatShortDate(iso: string): string {
  const months = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
  ];
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const monthIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return `${parts[2]} ${months[monthIdx]} ${parts[0]}`;
}

function formatMontoLabel(monto: number): string {
  if (monto >= 1_000_000) {
    return `$${(monto / 1_000_000).toFixed(1)} M`;
  }
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(monto);
}

function mapBackendObraCard(
  raw: BackendObra,
  contextList: ObraPortfolioItem[]
): ObraPortfolioItem {
  const existing = contextList.find((o) => o.id === String(raw.id_obra));
  const rawStatus = (raw.clave_estatus ?? '').toUpperCase();
  const estado: ObraStatus = (VALID_OBRA_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as ObraStatus)
    : 'EN_CONFIGURACION';
  const presupuesto = Number(raw.presupuesto_total ?? 0);

  return {
    id: String(raw.id_obra),
    idObra: raw.id_obra,
    contrato: existing?.contrato ?? 'Sin contrato asignado',
    nombre: raw.nombre_obra,
    ubicacion: raw.lugar_obra?.trim() || 'Por definir',
    contratista: existing?.contratista ?? 'Sin contratista asignado',
    estado,
    vacanteRol: existing?.vacanteRol,
    avanceFisico: existing?.avanceFisico ?? 0,
    avanceProgramado: existing?.avanceProgramado ?? 0,
    avanceFinanciero: existing?.avanceFinanciero ?? 0,
    fechaInicio: raw.fecha_inicio,
    fechaFinIso: raw.fecha_fin,
    fechaTermino: formatShortDate(raw.fecha_fin),
    presupuestoTotal: existing?.presupuestoTotal ?? presupuesto,
    montoLabel: formatMontoLabel(existing?.presupuestoTotal ?? presupuesto),
    asignados: existing?.asignados ?? [],
  };
}

export const MisObrasPage: React.FC<MisObrasPageProps> = ({
  selectedObraId = '',
  onSelectObra,
}) => {
  const { user } = useAuth();
  const { obras: contextObras, addObra, updateObra } = useObra();
  const { notifySuccess, notifyError } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('TODAS');
  const [visibleObras, setVisibleObras] = useState<ObraPortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [showNewObraModal, setShowNewObraModal] = useState(false);
  const [editingObra, setEditingObra] = useState<ObraPortfolioItem | null>(null);
  const [nombreObra, setNombreObra] = useState('');
  const [presupuestoTotal, setPresupuestoTotal] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [obraFieldErrors, setObraFieldErrors] = useState<Record<string, string>>({});
  const [obraError, setObraError] = useState<string | null>(null);
  const [isSubmittingObra, setIsSubmittingObra] = useState(false);

  const isGlobalViewer =
    user?.rol === 'DIRECTIVO' || user?.rol === 'ADMINISTRADOR';
  const canCreateObra = user?.rol === 'ADMINISTRADOR';

  const loadFilteredObras = useCallback(
    async (qValue: string, estatusValue: string) => {
      setLoading(true);
      setFetchError(null);
      try {
        const rawList = await obrasService.listObras({
          q: qValue.trim() || undefined,
          estatus: estatusValue !== 'TODAS' ? estatusValue : undefined,
        });
        setVisibleObras(rawList.map((o) => mapBackendObraCard(o, contextObras)));
      } catch (err) {
        setFetchError(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar el catálogo de obras.'
        );
      } finally {
        setLoading(false);
      }
    },
    [contextObras]
  );

  // Consulta con debounce a GET /obras-contratos/obras?q=...&estatus=... (RF-ADM-06)
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadFilteredObras(search, statusFilter);
    }, 250);

    return () => clearTimeout(timer);
  }, [search, statusFilter, loadFilteredObras]);

  const openCreateObraModal = () => {
    setEditingObra(null);
    setNombreObra('');
    setPresupuestoTotal('');
    setFechaInicio('');
    setFechaFin('');
    setUbicacion('');
    setObraError(null);
    setObraFieldErrors({});
    setShowNewObraModal(true);
  };

  const openEditObraModal = (obra: ObraPortfolioItem) => {
    setEditingObra(obra);
    setNombreObra(obra.nombre);
    setPresupuestoTotal(String(obra.presupuestoTotal ?? ''));
    setFechaInicio(obra.fechaInicio ?? '');
    setFechaFin(obra.fechaFinIso ?? '');
    setUbicacion(obra.ubicacion && obra.ubicacion !== 'Por definir' ? obra.ubicacion : '');
    setObraError(null);
    setObraFieldErrors({});
    setShowNewObraModal(true);
  };

  const handleSaveObra = async (e: React.FormEvent) => {
    e.preventDefault();
    setObraError(null);
    const monto = Number(presupuestoTotal);

    const errs: Record<string, string> = {};
    if (!nombreObra.trim()) {
      errs.nombreObra = 'Captura el nombre de la obra.';
    }
    if (!presupuestoTotal || Number.isNaN(monto) || monto <= 0) {
      errs.presupuestoTotal = 'El presupuesto total debe ser mayor a $0 MXN.';
    }
    if (!fechaInicio) {
      errs.fechaInicio = 'Selecciona la fecha de inicio.';
    }
    if (!fechaFin) {
      errs.fechaFin = 'Selecciona la fecha de fin.';
    } else if (fechaInicio && fechaFin < fechaInicio) {
      errs.fechaFin = 'La fecha de fin no puede ser anterior a la fecha de inicio.';
    }
    setObraFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const isEditing = editingObra !== null;
    const opName = isEditing ? 'Editar obra' : 'Registrar nueva obra';
    setIsSubmittingObra(true);
    try {
      if (isEditing && editingObra) {
        const updated = await updateObra(editingObra.id, {
          nombre_obra: nombreObra.trim(),
          presupuesto_total: monto,
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
          lugar_obra: ubicacion.trim(),
        });
        setShowNewObraModal(false);
        setEditingObra(null);
        setObraFieldErrors({});
        notifySuccess(
          opName,
          `Obra #${updated.id} (${updated.nombre}) actualizada correctamente.`
        );
      } else {
        const created = await addObra({
          nombre_obra: nombreObra.trim(),
          presupuesto_total: monto,
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
          lugar_obra: ubicacion.trim(),
        });

        setNombreObra('');
        setPresupuestoTotal('');
        setFechaInicio('');
        setFechaFin('');
        setUbicacion('');
        setObraFieldErrors({});
        setShowNewObraModal(false);
        notifySuccess(
          opName,
          `Obra #${created.id} (${created.nombre}) registrada correctamente.`
        );
      }
      await loadFilteredObras(search, statusFilter);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEditing
          ? 'No se pudo actualizar la obra en el servidor.'
          : 'No se pudo registrar la obra.';
      setObraError(msg);
      notifyError(opName, msg);
    } finally {
      setIsSubmittingObra(false);
    }
  };

  const hasActiveFilters = search.trim().length > 0 || statusFilter !== 'TODAS';

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {isGlobalViewer ? 'Portafolio institucional global' : 'Obras asignadas'}
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Mis Obras
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-info-bg text-accent text-xs font-semibold">
            <Building2 className="w-4 h-4" />
            <span>{visibleObras.length} obra(s) disponibles</span>
          </div>
          {canCreateObra && (
            <button
              type="button"
              onClick={openCreateObraModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Alta de Obra nueva</span>
            </button>
          )}
        </div>
      </div>

      {/* Filtros conectados directamente a q y estatus en GET /obras-contratos/obras */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre de obra o número de contrato"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg focus:border-brand"
          />
        </div>

        <select
          aria-label="Filtrar por estatus"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg-soft cursor-pointer"
        >
          <option value="TODAS">Todos los estatus</option>
          <option value="EN_EJECUCION">En ejecución</option>
          <option value="ALERTA_VACANTE_OPERATIVA">Alerta de vacante</option>
          <option value="EN_CONFIGURACION">En configuración</option>
          <option value="SUSPENDIDA">Suspendida</option>
          <option value="FINIQUITADA">Finiquitada</option>
        </select>
      </div>

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadFilteredObras(search, statusFilter)}
            className="inline-flex items-center gap-1 underline font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reintentar
          </button>
        </div>
      )}

      {/* Estado de carga */}
      {loading ? (
        <div className="bg-surface border border-line rounded-xl p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
          <Loader2 className="w-5 h-5 animate-spin text-accent" />
          <span>Consultando portafolio de obras...</span>
        </div>
      ) : visibleObras.length === 0 ? (
        /* Estado vacío */
        <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-3">
          <Building2 className="w-8 h-8 text-fg-muted mx-auto" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-fg">
              {hasActiveFilters
                ? 'Sin coincidencias en el portafolio'
                : 'Aún no hay obras disponibles'}
            </h2>
            <p className="text-xs text-fg-muted max-w-md mx-auto">
              {hasActiveFilters
                ? 'No se encontraron obras que coincidan con el término de búsqueda o estatus seleccionado.'
                : 'Cuando se registren o asignen obras públicas a tu cuenta aparecerán aquí.'}
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('TODAS');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong text-xs font-medium text-fg-soft hover:border-brand cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        /* Listado de obras */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleObras.map((obra) => {
            const isSelected = obra.id === selectedObraId;
            const desviacion = obra.avanceFisico - obra.avanceProgramado;

            return (
              <div
                key={obra.id}
                className={`bg-surface rounded-xl p-5 border transition-colors flex flex-col justify-between gap-4 ${
                  isSelected ? 'border-brand ring-1 ring-brand/30' : 'border-line'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[11px] font-semibold text-accent">
                      Obra #{obra.id} · {obra.contrato}
                    </span>
                    <StatusBadge status={obra.estado} />
                  </div>

                  <h2 className="text-sm font-semibold text-fg">{obra.nombre}</h2>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-fg-muted">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {obra.ubicacion}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Término: {obra.fechaTermino}
                    </span>
                    <span className="font-medium text-fg-soft">
                      {obra.montoLabel} MXN
                    </span>
                  </div>

                  {obra.estado === 'ALERTA_VACANTE_OPERATIVA' && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-[11px] text-danger-fg">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Requiere suplente operativo
                        {obra.vacanteRol ? ` (${obra.vacanteRol})` : ''}. Trámites pausados
                        (RN-ADM-03.4).
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-line">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-fg-muted">Físico real</span>
                        <span className="font-semibold text-accent">{obra.avanceFisico}%</span>
                      </div>
                      <div className="h-1.5 bg-info-bg rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand rounded-full"
                          style={{ width: `${obra.avanceFisico}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-fg-muted">Físico programado</span>
                        <span className="font-semibold text-fg-soft">
                          {obra.avanceProgramado}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-subtle rounded-full overflow-hidden">
                        <div
                          className="h-full bg-fg-muted rounded-full"
                          style={{ width: `${obra.avanceProgramado}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-fg-muted">Financiero</span>
                        <span className="font-semibold text-ok-fg">
                          {obra.avanceFinanciero}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-ok-bg rounded-full overflow-hidden">
                        <div
                          className="h-full bg-ok-solid rounded-full"
                          style={{ width: `${obra.avanceFinanciero}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-fg-muted">
                    Desviación física (Real vs. Programado):{' '}
                    <strong className={desviacion < 0 ? 'text-warn-fg' : 'text-ok-fg'}>
                      {desviacion > 0 ? `+${desviacion}` : desviacion} pp
                    </strong>
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-fg-muted truncate">
                      {obra.contratista}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canCreateObra && obra.estado === 'EN_CONFIGURACION' && (
                        <button
                          type="button"
                          onClick={() => openEditObraModal(obra)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong hover:border-brand text-fg-soft hover:text-fg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar obra</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectObra(obra)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        <span>{isSelected ? 'Obra activa · Abrir' : 'Seleccionar obra'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showNewObraModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !isSubmittingObra && setShowNewObraModal(false)}
        >
          <form
            onSubmit={(e) => void handleSaveObra(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 shadow-xl space-y-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {editingObra ? (
                  <Pencil className="w-4 h-4 text-accent" />
                ) : (
                  <Building2 className="w-4 h-4 text-accent" />
                )}
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    {editingObra ? `Editar obra #${editingObra.id}` : 'Alta de Obra nueva'}
                  </h3>
                  {editingObra && (
                    <p className="text-[11px] text-fg-muted">
                      PATCH /obras-contratos/obras/{editingObra.id} · Disponible mientras esté EN_CONFIGURACION
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingObra}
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
                disabled={isSubmittingObra}
                value={nombreObra}
                onChange={(e) => {
                  setNombreObra(e.target.value);
                  setObraFieldErrors((p) => ({ ...p, nombreObra: '' }));
                }}
                placeholder="Ej. Rehabilitación de Puente Peatonal Sur"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {obraFieldErrors.nombreObra && (
                <p className="text-[11px] text-danger-fg mt-1">{obraFieldErrors.nombreObra}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Presupuesto total MXN *
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  disabled={isSubmittingObra}
                  value={presupuestoTotal}
                  onChange={(e) => {
                    setPresupuestoTotal(e.target.value);
                    setObraFieldErrors((p) => ({ ...p, presupuestoTotal: '' }));
                  }}
                  placeholder="Ej. 15000000"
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
                  disabled={isSubmittingObra}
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
                  Fecha de inicio *
                </label>
                <input
                  type="date"
                  disabled={isSubmittingObra}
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
                  Fecha de fin *
                </label>
                <input
                  type="date"
                  disabled={isSubmittingObra}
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
                disabled={isSubmittingObra}
                onClick={() => setShowNewObraModal(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmittingObra}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {isSubmittingObra && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isSubmittingObra
                    ? editingObra
                      ? 'Guardando cambios...'
                      : 'Registrando...'
                    : editingObra
                    ? 'Guardar cambios'
                    : 'Registrar obra'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
