import React, { useState } from 'react';
import { Camera, Download, Loader2, Save, Trash2 } from 'lucide-react';
import { FileDropzone } from '../common/FileDropzone';
import {
  bitacoraService,
  type BackendReporteDiario,
  type ClimaBackend,
  type IncidenteEstatusBackend,
} from '../../services/bitacora.service';
import { useToast } from '../../hooks/useToast';
import { getTodayLocalISO } from '../../utils/formatters';
import { hasMaxTwoDecimals, validarPorcentajeAvance } from '../../utils/validators';

const MIN_FOTOS_REPORTE_DIARIO = 5;

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

function getFileDisplayName(ruta?: string | null, fallback = 'archivo'): string {
  if (!ruta) return fallback;
  const parts = ruta.split(/[\\/]/);
  return parts[parts.length - 1] || fallback;
}

interface ReporteDiarioFormCardProps {
  idObra: number;
  editingReporte: BackendReporteDiario | null;
  downloadingDocKey: string | null;
  deletingEvidenciaId: number | null;
  onCancelEdit: () => void;
  onDownloadEvidencia: (idEvidencia: number, fallbackName: string) => void;
  onDeleteEvidencia: (idEvidencia: number) => void;
  onSaved: () => Promise<void> | void;
  onError?: (message: string) => void;
}

const ReporteDiarioFormCardInner: React.FC<ReporteDiarioFormCardProps> = ({
  idObra,
  editingReporte,
  downloadingDocKey,
  deletingEvidenciaId,
  onCancelEdit,
  onDownloadEvidencia,
  onDeleteEvidencia,
  onSaved,
  onError,
}) => {
  const { notifySuccess, notifyError } = useToast();

  const [repFecha, setRepFecha] = useState(
    () => editingReporte?.fecha_reporte ?? getTodayLocalISO()
  );
  const [repActividades, setRepActividades] = useState(
    editingReporte?.actividades_realizadas ?? ''
  );
  const [repClima, setRepClima] = useState<ClimaBackend>(
    (((editingReporte?.clima ?? 'SOLEADO').toUpperCase() as ClimaBackend) || 'SOLEADO')
  );
  const [repHorasLluvia, setRepHorasLluvia] = useState(
    String(editingReporte?.horas_lluvia ?? 0)
  );
  const [repMaquinaria, setRepMaquinaria] = useState(
    String(editingReporte?.maquinaria_cantidad ?? 0)
  );
  const [repEquipo, setRepEquipo] = useState(
    String(editingReporte?.equipo_cantidad ?? 0)
  );
  const [repPersonal, setRepPersonal] = useState(
    String(editingReporte?.personal_cantidad ?? 0)
  );
  const [repAvance, setRepAvance] = useState(
    String(editingReporte?.porcentaje_avance_reportado ?? 0)
  );
  const [repHuboIncidente, setRepHuboIncidente] = useState(
    Boolean(editingReporte && editingReporte.incidentes.length > 0)
  );
  const [repIncidenteSuceso, setRepIncidenteSuceso] = useState(
    editingReporte?.incidentes[0]?.suceso ?? ''
  );
  const [repIncidenteAccion, setRepIncidenteAccion] = useState(
    editingReporte?.incidentes[0]?.accion_solucion ?? ''
  );
  const [repIncidenteEstatus, setRepIncidenteEstatus] = useState<IncidenteEstatusBackend>(
    (editingReporte?.incidentes[0]?.clave_estatus as IncidenteEstatusBackend) || 'CREADO'
  );
  const [repFiles, setRepFiles] = useState<File[]>([]);
  const [repFieldErrors, setRepFieldErrors] = useState<Record<string, string>>({});
  const [savingReporte, setSavingReporte] = useState(false);

  const resetLocalFields = () => {
    setRepFecha(getTodayLocalISO());
    setRepActividades('');
    setRepClima('SOLEADO');
    setRepHorasLluvia('0');
    setRepMaquinaria('0');
    setRepEquipo('0');
    setRepPersonal('0');
    setRepAvance('0');
    setRepHuboIncidente(false);
    setRepIncidenteSuceso('');
    setRepIncidenteAccion('');
    setRepIncidenteEstatus('CREADO');
    setRepFiles([]);
    setRepFieldErrors({});
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!repFecha) errs.fecha = 'Selecciona la fecha del reporte.';

    const avanceCheck = validarPorcentajeAvance(repAvance);
    if (!avanceCheck.valido) {
      errs.avance =
        avanceCheck.error ??
        'Captura un porcentaje válido con máximo 2 decimales (ej. 12.50).';
    }

    const lluviaNum = Number(repHorasLluvia);
    if (Number.isNaN(lluviaNum) || lluviaNum < 0 || lluviaNum > 24) {
      errs.lluvia = 'Las horas de lluvia deben estar entre 0 y 24.';
    }
    if (Number(repMaquinaria) < 0 || Number(repEquipo) < 0 || Number(repPersonal) < 0) {
      errs.recursos = 'Los contadores de maquinaria, equipo y personal deben ser ≥ 0.';
    }
    if (repHuboIncidente && !repIncidenteSuceso.trim()) {
      errs.incidente = 'Describe el suceso del incidente registrado.';
    }
    setRepFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const isRainy = repClima === 'LLUVIOSO' || repClima === 'TORMENTA';
    const incidentesPayload = repHuboIncidente
      ? [
          {
            suceso: repIncidenteSuceso.trim(),
            accion_solucion: repIncidenteAccion.trim() || null,
            clave_estatus: repIncidenteEstatus,
          },
        ]
      : [];

    setSavingReporte(true);
    const opName = editingReporte ? 'Actualizar reporte diario' : 'Crear reporte diario';
    try {
      let saved: BackendReporteDiario;
      if (editingReporte) {
        saved = await bitacoraService.updateReporteDiario(editingReporte.id_reporte, {
          actividades_realizadas: repActividades.trim() || null,
          clima: repClima,
          horas_lluvia: isRainy ? Number(repHorasLluvia) : 0,
          maquinaria_cantidad: Math.max(0, Math.floor(Number(repMaquinaria) || 0)),
          equipo_cantidad: Math.max(0, Math.floor(Number(repEquipo) || 0)),
          personal_cantidad: Math.max(0, Math.floor(Number(repPersonal) || 0)),
          porcentaje_avance_reportado: Number(repAvance),
          incidentes: incidentesPayload,
        });
      } else {
        saved = await bitacoraService.createReporteDiario({
          id_obra: idObra,
          fecha_reporte: repFecha,
          actividades_realizadas: repActividades.trim() || null,
          clima: repClima,
          horas_lluvia: isRainy ? Number(repHorasLluvia) : 0,
          maquinaria_cantidad: Math.max(0, Math.floor(Number(repMaquinaria) || 0)),
          equipo_cantidad: Math.max(0, Math.floor(Number(repEquipo) || 0)),
          personal_cantidad: Math.max(0, Math.floor(Number(repPersonal) || 0)),
          porcentaje_avance_reportado: Number(repAvance),
          incidentes: incidentesPayload,
        });
      }

      if (repFiles.length > 0) {
        await bitacoraService.uploadEvidencias({
          archivos: repFiles,
          idReporte: saved.id_reporte,
        });
      }

      notifySuccess(
        opName,
        `Reporte del ${saved.fecha_reporte} guardado en estado ${saved.estatus_reporte}.`
      );
      resetLocalFields();
      onCancelEdit();
      await onSaved();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo guardar el reporte diario.';
      onError?.(msg);
      notifyError(opName, msg);
    } finally {
      setSavingReporte(false);
    }
  };

  const totalRepFotos = (editingReporte?.evidencias.length ?? 0) + repFiles.length;

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-fg">
            {editingReporte
              ? `Editar Reporte Diario (${editingReporte.fecha_reporte})`
              : 'Nuevo Reporte Diario de Supervisión (Borrador)'}
          </h2>
          <p className="text-[11px] text-fg-muted">
            Ciclo operativo: BORRADOR → ENVIADO → FIRMADO con sello electrónico.
          </p>
        </div>
        {editingReporte && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-xs text-accent underline cursor-pointer"
          >
            Cancelar edición
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Fecha del reporte *
          </label>
          <input
            type="date"
            disabled={Boolean(editingReporte) || savingReporte}
            value={repFecha}
            onChange={(e) => setRepFecha(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
          {repFieldErrors.fecha && (
            <p className="text-[11px] text-danger-fg mt-1">{repFieldErrors.fecha}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Avance físico reportado (% · máx. 2 decimales) *
          </label>
          <input
            type="text"
            inputMode="decimal"
            disabled={savingReporte}
            onKeyDown={blockNegativeKey}
            value={repAvance}
            onChange={(e) => {
              const val = e.target.value;
              setRepAvance(val);
              if (val.trim() && !hasMaxTwoDecimals(val)) {
                setRepFieldErrors((p) => ({
                  ...p,
                  avance:
                    'Captura un porcentaje válido con máximo 2 decimales (ej. 12.50).',
                }));
              } else {
                setRepFieldErrors((p) => ({ ...p, avance: '' }));
              }
            }}
            placeholder="Ej. 45.25"
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
          {repFieldErrors.avance && (
            <p className="text-[11px] text-danger-fg mt-1">{repFieldErrors.avance}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">Clima *</label>
          <select
            value={repClima}
            disabled={savingReporte}
            onChange={(e) => setRepClima(e.target.value as ClimaBackend)}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
          >
            <option value="SOLEADO">SOLEADO</option>
            <option value="NUBLADO">NUBLADO</option>
            <option value="LLUVIOSO">LLUVIOSO</option>
            <option value="TORMENTA">TORMENTA</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Horas de lluvia (0–24 h)
          </label>
          <input
            type="number"
            min={0}
            max={24}
            step="0.5"
            disabled={
              savingReporte || (repClima !== 'LLUVIOSO' && repClima !== 'TORMENTA')
            }
            onKeyDown={blockNegativeKey}
            value={repHorasLluvia}
            onChange={(e) => setRepHorasLluvia(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-50"
          />
          {repFieldErrors.lluvia && (
            <p className="text-[11px] text-danger-fg mt-1">{repFieldErrors.lluvia}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Cantidad de maquinaria
          </label>
          <input
            type="number"
            min={0}
            disabled={savingReporte}
            onKeyDown={blockNegativeKey}
            value={repMaquinaria}
            onChange={(e) => setRepMaquinaria(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Cantidad de equipo
          </label>
          <input
            type="number"
            min={0}
            disabled={savingReporte}
            onKeyDown={blockNegativeKey}
            value={repEquipo}
            onChange={(e) => setRepEquipo(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Cantidad de personal
          </label>
          <input
            type="number"
            min={0}
            disabled={savingReporte}
            onKeyDown={blockNegativeKey}
            value={repPersonal}
            onChange={(e) => setRepPersonal(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
        </div>
      </div>
      {repFieldErrors.recursos && (
        <p className="text-[11px] text-danger-fg">{repFieldErrors.recursos}</p>
      )}

      <div>
        <label className="block text-[11px] font-medium text-fg-soft mb-1">
          Actividades realizadas en la jornada
        </label>
        <textarea
          rows={3}
          disabled={savingReporte}
          value={repActividades}
          onChange={(e) => setRepActividades(e.target.value)}
          placeholder="Describe frentes de trabajo, volúmenes y maniobras del día..."
          className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
        />
      </div>

      {/* Incidente opcional */}
      <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-3">
        <label className="inline-flex items-center gap-2 font-semibold text-fg cursor-pointer">
          <input
            type="checkbox"
            checked={repHuboIncidente}
            onChange={(e) => setRepHuboIncidente(e.target.checked)}
          />
          <span>Registrar incidente de obra (semáforo CREADO / EMITIDO / ATENDIDO)</span>
        </label>

        {repHuboIncidente && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-2">
              <input
                type="text"
                disabled={savingReporte}
                value={repIncidenteSuceso}
                onChange={(e) => setRepIncidenteSuceso(e.target.value)}
                placeholder="Descripción del suceso o anomalía *"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
              />
              {repFieldErrors.incidente && (
                <p className="text-[11px] text-danger-fg">{repFieldErrors.incidente}</p>
              )}
              <input
                type="text"
                disabled={savingReporte}
                value={repIncidenteAccion}
                onChange={(e) => setRepIncidenteAccion(e.target.value)}
                placeholder="Acción de solución o medida inmediata (opcional)"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
              />
            </div>
            <div>
              <label className="block text-[11px] text-fg-muted mb-1">Estatus inicial</label>
              <select
                value={repIncidenteEstatus}
                disabled={savingReporte}
                onChange={(e) =>
                  setRepIncidenteEstatus(e.target.value as IncidenteEstatusBackend)
                }
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface cursor-pointer"
              >
                <option value="CREADO">CREADO</option>
                <option value="EMITIDO">EMITIDO</option>
                <option value="ATENDIDO">ATENDIDO</option>
              </select>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-fg-soft inline-flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-accent" />
            <span>
              Evidencia fotográfica (puedes guardar BORRADOR sin fotos; mín. 5 para enviar/firmar)
            </span>
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
              totalRepFotos >= MIN_FOTOS_REPORTE_DIARIO
                ? 'bg-ok-bg text-ok-fg'
                : 'bg-warn-bg text-warn-fg'
            }`}
          >
            <Camera className="w-3 h-3" />
            <span>
              {totalRepFotos} / {MIN_FOTOS_REPORTE_DIARIO} fotos mínimas
            </span>
          </span>
        </div>

        {editingReporte &&
          editingReporte.estatus_reporte === 'BORRADOR' &&
          editingReporte.evidencias.length > 0 && (
            <div className="p-3 rounded-lg bg-canvas border border-line space-y-2">
              <p className="text-[11px] font-semibold text-fg">
                Fotografías ya cargadas en este borrador ({editingReporte.evidencias.length})
              </p>
              <ul className="space-y-1.5">
                {editingReporte.evidencias.map((ev) => {
                  const docKey = `EVIDENCIA-${ev.id_evidencia}`;
                  const isDeleting = deletingEvidenciaId === ev.id_evidencia;
                  const fallbackName = getFileDisplayName(
                    ev.ruta_archivo,
                    `fotografia_${ev.id_evidencia}`
                  );
                  const displayName = ev.descripcion_pie_foto || fallbackName;
                  return (
                    <li
                      key={ev.id_evidencia}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface border border-line text-[11px]"
                    >
                      <button
                        type="button"
                        disabled={downloadingDocKey === docKey}
                        onClick={() => onDownloadEvidencia(ev.id_evidencia, fallbackName)}
                        className="inline-flex items-center gap-1.5 text-accent hover:underline font-medium cursor-pointer min-w-0"
                      >
                        {downloadingDocKey === docKey ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Download className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate max-w-xs">{displayName}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => onDeleteEvidencia(ev.id_evidencia)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-danger-line text-danger-fg hover:bg-danger-bg text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                        <span>Quitar</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

        <FileDropzone
          files={repFiles}
          onChange={setRepFiles}
          maxFiles={6}
          imagesOnly
          disabled={savingReporte}
          helperText="Evidencia fotográfica del reporte diario (JPG/PNG · máx. 25 MB c/u · hasta 6)"
        />
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="submit"
          disabled={savingReporte}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
        >
          {savingReporte ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>
            {savingReporte
              ? 'Guardando...'
              : editingReporte
              ? 'Guardar cambios'
              : 'Guardar borrador'}
          </span>
        </button>
      </div>
    </form>
  );
};

export const ReporteDiarioFormCard: React.FC<ReporteDiarioFormCardProps> = (props) => {
  const key = props.editingReporte
    ? `rep-edit-${props.editingReporte.id_reporte}`
    : `rep-new-${props.idObra}`;
  return <ReporteDiarioFormCardInner key={key} {...props} />;
};
