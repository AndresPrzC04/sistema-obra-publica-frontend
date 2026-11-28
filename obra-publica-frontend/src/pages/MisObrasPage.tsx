import React, { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  ArrowRight,
  AlertTriangle,
  Building2,
  RefreshCw,
  Loader2,
  Plus,
  Pencil,
  ShieldAlert,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra, type ObraPortfolioItem } from '../context/ObraContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { obrasService, type ObraPublic } from '../services/obras.service';

export type { ObraPortfolioItem };

interface MisObrasPageProps {
  selectedObraId?: string;
  onSelectObra: (obra: ObraPortfolioItem) => void;
}

export const MisObrasPage: React.FC<MisObrasPageProps> = ({
  selectedObraId,
  onSelectObra,
}) => {
  const { user } = useAuth();
  const { obras, obrasRaw, loadingObras, obraError, refreshObraData } = useObra();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('TODAS');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingObra, setEditingObra] = useState<ObraPublic | null>(null);
  const [formNombre, setFormNombre] = useState('');
  const [formPresupuesto, setFormPresupuesto] = useState('');
  const [formInicio, setFormInicio] = useState('');
  const [formFin, setFormFin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const isGlobalViewer =
    user?.rol === 'DIRECTIVO' || user?.rol === 'ADMINISTRADOR';
  const isAdmin = user?.rol === 'ADMINISTRADOR';

  const visibleObras = useMemo(() => {
    return obras.filter((obra) => {
      if (statusFilter !== 'TODAS' && obra.estado !== statusFilter) {
        return false;
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        obra.id.toLowerCase().includes(q) ||
        String(obra.idObra).includes(q) ||
        obra.nombre.toLowerCase().includes(q) ||
        obra.contrato.toLowerCase().includes(q) ||
        obra.contratista.toLowerCase().includes(q)
      );
    });
  }, [obras, search, statusFilter]);

  const openCreateModal = () => {
    setFeedbackError(null);
    setEditingObra(null);
    setFormNombre('');
    setFormPresupuesto('');
    setFormInicio(new Date().toISOString().slice(0, 10));
    setFormFin('');
    setModalOpen(true);
  };

  const openEditModal = (idObra: number) => {
    const raw = obrasRaw.find((o) => o.id_obra === idObra);
    if (!raw) return;
    setFeedbackError(null);
    setEditingObra(raw);
    setFormNombre(raw.nombre_obra);
    setFormPresupuesto(String(raw.presupuesto_total));
    setFormInicio(raw.fecha_inicio);
    setFormFin(raw.fecha_fin);
    setModalOpen(true);
  };

  const handleSubmitObra = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const presupuestoNum = Number(formPresupuesto);
    if (!formNombre.trim() || !formInicio || !formFin || Number.isNaN(presupuestoNum) || presupuestoNum <= 0) {
      setFeedbackError('Completa nombre de la obra, presupuesto mayor a 0 y fechas de inicio y fin.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingObra) {
        await obrasService.updateObra(editingObra.id_obra, {
          nombre_obra: formNombre.trim(),
          presupuesto_total: presupuestoNum,
          fecha_inicio: formInicio,
          fecha_fin: formFin,
        });
        setFeedbackSuccess(`Obra #${editingObra.id_obra} actualizada correctamente.`);
      } else {
        const created = await obrasService.createObra({
          nombre_obra: formNombre.trim(),
          presupuesto_total: presupuestoNum,
          fecha_inicio: formInicio,
          fecha_fin: formFin,
        });
        setFeedbackSuccess(`Obra #${created.id_obra} "${created.nombre_obra}" creada correctamente.`);
      }
      setModalOpen(false);
      await refreshObraData();
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'No se pudo guardar la obra.'
      );
    } finally {
      setSubmitting(false);
    }
  };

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
          <button
            type="button"
            onClick={() => void refreshObraData()}
            disabled={loadingObras}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong bg-surface hover:bg-subtle text-xs text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingObras ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva obra</span>
            </button>
          )}
        </div>
      </div>

      {(obraError || feedbackError) && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{feedbackError ?? obraError}</span>
          </div>
          {feedbackError && (
            <button
              type="button"
              onClick={() => setFeedbackError(null)}
              className="underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          )}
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
            className="underline cursor-pointer shrink-0"
          >
            Cerrar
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
            placeholder="Buscar por ID, contrato, nombre o contratista"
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

      {/* Listado de obras */}
      {loadingObras ? (
        <div className="bg-surface border border-line rounded-xl py-14 flex items-center justify-center gap-2 text-xs text-fg-muted">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          <span>Cargando portafolio de obras desde FastAPI...</span>
        </div>
      ) : visibleObras.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl py-12 text-center text-xs text-fg-muted">
          No hay obras disponibles que coincidan con tu rol o filtros actuales.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleObras.map((obra) => {
            const isSelected = obra.id === selectedObraId;
            const desviacion = Number((obra.avanceFisico - obra.avanceProgramado).toFixed(1));

            return (
              <div
                key={obra.idObra}
                className={`bg-surface rounded-xl p-5 border transition-colors flex flex-col justify-between gap-4 ${
                  isSelected ? 'border-brand ring-1 ring-brand/30' : 'border-line'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[11px] font-semibold text-accent">
                      #{obra.idObra} · {obra.contrato}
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
                      {obra.fechaInicio} → {obra.fechaTermino}
                    </span>
                    <span className="font-medium text-fg-soft">
                      {obra.montoLabel} MXN
                    </span>
                  </div>

                  {obra.estado === 'ALERTA_VACANTE_OPERATIVA' && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-[11px] text-danger-fg">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Alerta de vacante operativa activa. Trámites pausados hasta asignar
                        suplente (RN-ADM-03.4).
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
                          style={{ width: `${Math.min(100, obra.avanceFisico)}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-fg-muted">Plazo transcurrido</span>
                        <span className="font-semibold text-fg-soft">
                          {obra.avanceProgramado}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-subtle rounded-full overflow-hidden">
                        <div
                          className="h-full bg-fg-muted rounded-full"
                          style={{ width: `${Math.min(100, obra.avanceProgramado)}%` }}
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
                          style={{ width: `${Math.min(100, obra.avanceFinanciero)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-fg-muted">
                    Desviación física (Real vs. Plazo):{' '}
                    <strong className={desviacion < 0 ? 'text-warn-fg' : 'text-ok-fg'}>
                      {desviacion > 0 ? `+${desviacion}` : desviacion} pp
                    </strong>
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-fg-muted truncate">
                      {obra.contratista}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openEditModal(obra.idObra)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line-strong text-fg-soft hover:bg-subtle text-xs cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectObra(obra)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors cursor-pointer"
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

      {/* Modal crear / editar obra (Admin) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitObra}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h3 className="text-sm font-semibold text-fg">
                {editingObra ? `Editar Obra #${editingObra.id_obra}` : 'Registrar nueva obra pública'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={submitting}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">Nombre de la obra *</label>
              <input
                type="text"
                value={formNombre}
                onChange={(e) => setFormNombre(e.target.value)}
                disabled={submitting}
                placeholder="Ej. Construcción de Puente Vehicular"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Presupuesto total (MXN) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={formPresupuesto}
                onChange={(e) => setFormPresupuesto(e.target.value)}
                disabled={submitting}
                placeholder="25000000"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-fg-soft">Fecha inicio *</label>
                <input
                  type="date"
                  value={formInicio}
                  onChange={(e) => setFormInicio(e.target.value)}
                  disabled={submitting}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-fg-soft">Fecha término *</label>
                <input
                  type="date"
                  value={formFin}
                  onChange={(e) => setFormFin(e.target.value)}
                  disabled={submitting}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={submitting}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? 'Guardando...' : 'Guardar obra'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
