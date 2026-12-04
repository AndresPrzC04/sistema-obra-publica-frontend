import React, { useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import {
  estimacionesService,
  type BackendEstimacion,
} from '../../services/estimaciones.service';
import type { BackendConceptoObra } from '../../services/obras.service';
import type { BackendTipoEstimacion } from '../../services/admin.service';
import { useToast } from '../../hooks/useToast';
import { formatMXN, getTodayLocalISO } from '../../utils/formatters';
import { validarMontoNoNegativo, validarRangoFechas } from '../../utils/validators';

const TASA_IVA = 0.16;
const TASA_RETENCION_SFP = 0.005;
const DEFAULT_AMORTIZACION_PCT = 10;

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

export interface EstimacionInitialDraft {
  id_tipo_estimacion: string;
  periodo_inicio: string;
  periodo_fin: string;
  retencion_atraso: string;
  amortizacion_manual: string | null;
  selectedConceptIds: number[];
  cantidadesDraft: Record<number, string>;
}

interface EstimacionFormModalProps {
  open: boolean;
  idObra: number | null;
  editingEst: BackendEstimacion | null;
  initialDraft: EstimacionInitialDraft;
  estimaciones: BackendEstimacion[];
  tiposEstimacion: BackendTipoEstimacion[];
  conceptosObra: BackendConceptoObra[];
  defaultAmortizacionPct?: number;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

const EstimacionFormModalInner: React.FC<Omit<EstimacionFormModalProps, 'open'>> = ({
  idObra,
  editingEst,
  initialDraft,
  estimaciones,
  tiposEstimacion,
  conceptosObra,
  defaultAmortizacionPct = DEFAULT_AMORTIZACION_PCT,
  onClose,
  onSaved,
  onError,
}) => {
  const { notifySuccess, notifyError } = useToast();

  const [savingEditor, setSavingEditor] = useState(false);
  const [editorForm, setEditorForm] = useState({
    id_tipo_estimacion: initialDraft.id_tipo_estimacion,
    periodo_inicio: initialDraft.periodo_inicio || getTodayLocalISO(),
    periodo_fin: initialDraft.periodo_fin || getTodayLocalISO(),
    retencion_atraso: initialDraft.retencion_atraso || '0',
  });
  const [amortizacionManual, setAmortizacionManual] = useState<string | null>(
    initialDraft.amortizacion_manual
  );
  const [conceptSearch, setConceptSearch] = useState('');
  const [selectedConceptIds, setSelectedConceptIds] = useState<number[]>(
    initialDraft.selectedConceptIds
  );
  const [cantidadesDraft, setCantidadesDraft] = useState<Record<number, string>>(
    initialDraft.cantidadesDraft
  );
  const [editorFieldErrors, setEditorFieldErrors] = useState<Record<string, string>>({});

  const conceptosById = useMemo(() => {
    const map: Record<number, BackendConceptoObra> = {};
    for (const c of conceptosObra) map[c.id_obra_concepto] = c;
    return map;
  }, [conceptosObra]);

  const siguienteNumeroParaTipo = useMemo(() => {
    const selectedTipoNum = Number(editorForm.id_tipo_estimacion);
    if (!Number.isInteger(selectedTipoNum) || selectedTipoNum <= 0) return 1;
    const sameType = estimaciones.filter((e) => e.id_tipo_estimacion === selectedTipoNum);
    return Math.max(0, ...sameType.map((e) => e.numero_estimacion)) + 1;
  }, [estimaciones, editorForm.id_tipo_estimacion]);

  const editorPreview = useMemo(() => {
    let importeBruto = 0;
    for (const idConc of selectedConceptIds) {
      const c = conceptosById[idConc];
      const qty = Math.max(0, Number(cantidadesDraft[idConc] ?? 0) || 0);
      if (c && qty > 0) {
        importeBruto += qty * Number(c.precio_unitario ?? 0);
      }
    }

    const amortSugerida = Number(((importeBruto * defaultAmortizacionPct) / 100).toFixed(2));
    const amortActiva =
      amortizacionManual !== null
        ? Math.max(0, Number(amortizacionManual) || 0)
        : amortSugerida;
    const retAtraso = Math.max(0, Number(editorForm.retencion_atraso) || 0);
    const subtotal = Math.max(0, importeBruto - amortActiva);
    const iva = Number((subtotal * TASA_IVA).toFixed(2));
    const retSfp = Number((importeBruto * TASA_RETENCION_SFP).toFixed(2));
    const montoNeto = Math.max(
      0,
      Number((subtotal + iva - retAtraso - retSfp).toFixed(2))
    );

    return {
      importeBruto,
      defaultPct: defaultAmortizacionPct,
      amortSugerida,
      amortActiva,
      subtotal,
      iva,
      retAtraso,
      retSfp,
      montoNeto,
    };
  }, [
    selectedConceptIds,
    conceptosById,
    cantidadesDraft,
    defaultAmortizacionPct,
    amortizacionManual,
    editorForm.retencion_atraso,
  ]);

  const filteredConceptosCatalog = useMemo(() => {
    const q = conceptSearch.trim().toLowerCase();
    if (!q) return conceptosObra;
    return conceptosObra.filter(
      (c) =>
        c.clave_concepto.toLowerCase().includes(q) ||
        c.descripcion.toLowerCase().includes(q) ||
        c.partida.toLowerCase().includes(q)
    );
  }, [conceptosObra, conceptSearch]);

  const toggleConceptSelection = (idConcepto: number) => {
    setSelectedConceptIds((prev) =>
      prev.includes(idConcepto)
        ? prev.filter((id) => id !== idConcepto)
        : [...prev, idConcepto]
    );
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!idObra) {
      onError?.('Selecciona una obra válida antes de guardar una estimación.');
      return;
    }

    const detallesPayload = selectedConceptIds
      .map((idConc) => ({
        id_obra_concepto: idConc,
        cantidad_estimada: Number(cantidadesDraft[idConc] ?? 0),
      }))
      .filter((d) => !Number.isNaN(d.cantidad_estimada) && d.cantidad_estimada > 0);

    const errs: Record<string, string> = {};
    if (!editingEst && !editorForm.id_tipo_estimacion) {
      errs.id_tipo_estimacion = 'Selecciona el tipo de estimación.';
    }
    if (!editorForm.periodo_inicio) {
      errs.periodo_inicio = 'Captura la fecha de inicio.';
    }
    if (!editorForm.periodo_fin) {
      errs.periodo_fin = 'Captura la fecha de fin.';
    } else if (editorForm.periodo_inicio) {
      const rangeCheck = validarRangoFechas(editorForm.periodo_inicio, editorForm.periodo_fin, {
        inicioLabel: 'fecha de inicio',
        finLabel: 'fecha de fin',
      });
      if (!rangeCheck.valido) {
        errs.periodo_fin = rangeCheck.error ?? 'La fecha de fin no puede ser anterior al inicio.';
      }
    }
    const retCheck = validarMontoNoNegativo(
      editorForm.retencion_atraso || '0',
      'La retención por atraso'
    );
    if (!retCheck.valido) {
      errs.retencion_atraso = retCheck.error ?? 'La retención por atraso debe ser mayor o igual a $0.00.';
    }
    if (detallesPayload.length === 0) {
      errs.conceptos =
        'Selecciona al menos un concepto y captura una cantidad mayor a 0 en "De esta estimación".';
    }
    setEditorFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingEditor(true);
    const opName = editingEst ? 'Corregir estimación' : 'Crear borrador de estimación';
    try {
      let msg = '';
      if (editingEst) {
        await estimacionesService.corregirEstimacion(editingEst.id_estimacion, {
          periodo_inicio: editorForm.periodo_inicio,
          periodo_fin: editorForm.periodo_fin,
          monto_amortizacion: editorPreview.amortActiva,
          retencion_atraso: editorPreview.retAtraso,
          detalles: detallesPayload,
        });
        msg = `Estimación #${editingEst.numero_estimacion} actualizada correctamente (lista para envío a revisión).`;
      } else {
        const created = await estimacionesService.createBorrador({
          id_obra: idObra,
          id_tipo_estimacion: Number(editorForm.id_tipo_estimacion),
          numero_estimacion: siguienteNumeroParaTipo,
          periodo_inicio: editorForm.periodo_inicio,
          periodo_fin: editorForm.periodo_fin,
          monto_amortizacion: editorPreview.amortActiva,
          retencion_atraso: editorPreview.retAtraso,
          detalles: detallesPayload,
        });
        msg = `Borrador de Estimación #${created.numero_estimacion} guardado correctamente.`;
      }

      notifySuccess(opName, msg);
      await onSaved(msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la estimación en el servidor.';
      onError?.(msg);
      notifyError(opName, msg);
    } finally {
      setSavingEditor(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => !savingEditor && onClose()}
    >
      <form
        onSubmit={(e) => void handleSaveEditor(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-4xl w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <h3 className="text-sm font-semibold text-fg">
              {editingEst
                ? `Corregir / Subsanar Estimación #${editingEst.numero_estimacion}`
                : `Nuevo Borrador · Estimación #${siguienteNumeroParaTipo}`}
            </h3>
            <p className="text-[11px] text-fg-muted mt-0.5">
              Busca y selecciona los conceptos de obra capturando únicamente la cantidad
              &quot;De esta estimación&quot;. Guardado manual como BORRADOR.
            </p>
          </div>
          <button
            type="button"
            disabled={savingEditor}
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1 text-fg-muted hover:text-fg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`grid grid-cols-1 gap-3 ${
            editingEst ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
          }`}
        >
          {!editingEst && (
            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Tipo de estimación *
              </label>
              <select
                value={editorForm.id_tipo_estimacion}
                disabled={savingEditor}
                onChange={(e) => {
                  setEditorForm({ ...editorForm, id_tipo_estimacion: e.target.value });
                  setEditorFieldErrors((p) => ({ ...p, id_tipo_estimacion: '' }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                <option value="">Selecciona tipo</option>
                {tiposEstimacion.map((t) => (
                  <option key={t.id_tipo_estimacion} value={String(t.id_tipo_estimacion)}>
                    {t.nombre}
                  </option>
                ))}
              </select>
              {editorFieldErrors.id_tipo_estimacion && (
                <p className="text-[11px] text-danger-fg mt-1">
                  {editorFieldErrors.id_tipo_estimacion}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Periodo inicio *
            </label>
            <input
              type="date"
              disabled={savingEditor}
              value={editorForm.periodo_inicio}
              onChange={(e) => {
                setEditorForm({ ...editorForm, periodo_inicio: e.target.value });
                setEditorFieldErrors((p) => ({ ...p, periodo_inicio: '', periodo_fin: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {editorFieldErrors.periodo_inicio && (
              <p className="text-[11px] text-danger-fg mt-1">
                {editorFieldErrors.periodo_inicio}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Periodo fin *
            </label>
            <input
              type="date"
              disabled={savingEditor}
              value={editorForm.periodo_fin}
              onChange={(e) => {
                setEditorForm({ ...editorForm, periodo_fin: e.target.value });
                setEditorFieldErrors((p) => ({ ...p, periodo_fin: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {editorFieldErrors.periodo_fin && (
              <p className="text-[11px] text-danger-fg mt-1">
                {editorFieldErrors.periodo_fin}
              </p>
            )}
          </div>
        </div>

        {/* Amortización editable y Retención por atraso */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-canvas border border-line">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Amortización anticipo MXN (default {editorPreview.defaultPct}%)
              </label>
              {amortizacionManual !== null && (
                <button
                  type="button"
                  onClick={() => setAmortizacionManual(null)}
                  className="text-[10px] text-accent hover:underline cursor-pointer"
                >
                  Usar {editorPreview.defaultPct}%
                </button>
              )}
            </div>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={savingEditor}
              onKeyDown={blockNegativeKey}
              value={
                amortizacionManual !== null
                  ? amortizacionManual
                  : editorPreview.amortSugerida.toFixed(2)
              }
              onChange={(e) => setAmortizacionManual(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Retención por atraso MXN
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={savingEditor}
              onKeyDown={blockNegativeKey}
              value={editorForm.retencion_atraso}
              onChange={(e) => {
                setEditorForm({ ...editorForm, retencion_atraso: e.target.value });
                setEditorFieldErrors((p) => ({ ...p, retencion_atraso: '' }));
              }}
              placeholder="0.00"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
            />
            {editorFieldErrors.retencion_atraso && (
              <p className="text-[11px] text-danger-fg mt-1">
                {editorFieldErrors.retencion_atraso}
              </p>
            )}
          </div>
        </div>

        {/* Buscador + selector de conceptos */}
        <div className="space-y-2.5">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={conceptSearch}
              onChange={(e) => setConceptSearch(e.target.value)}
              placeholder="Buscar concepto por clave, descripción o partida..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>

          <div className="border border-line rounded-xl overflow-hidden max-h-64 overflow-y-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="sticky top-0 bg-canvas border-b border-line text-[10px] uppercase text-fg-muted">
                <tr>
                  <th className="py-2 px-3 w-10" />
                  <th className="py-2 px-2">Clave / Concepto</th>
                  <th className="py-2 px-2 text-right">Presup.</th>
                  <th className="py-2 px-2 text-right">P.U.</th>
                  <th className="py-2 px-3 text-right text-accent w-36">
                    De esta estimación *
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredConceptosCatalog.map((c) => {
                  const checked = selectedConceptIds.includes(c.id_obra_concepto);
                  const maxVol =
                    Number(c.cantidad_presupuestada) +
                    Number(c.cantidad_adicional_autorizada);
                  return (
                    <tr
                      key={c.id_obra_concepto}
                      className={checked ? 'bg-info-bg/30' : 'hover:bg-subtle/40'}
                    >
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleConceptSelection(c.id_obra_concepto)}
                          className="cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <span className="font-mono font-semibold text-accent mr-1.5">
                          {c.clave_concepto}
                        </span>
                        <span className="text-fg">{c.descripcion}</span>
                      </td>
                      <td className="py-2 px-2 text-right text-fg-muted whitespace-nowrap">
                        {maxVol.toLocaleString('es-MX')}
                      </td>
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        {formatMXN(c.precio_unitario)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={!checked || savingEditor}
                          onKeyDown={blockNegativeKey}
                          value={cantidadesDraft[c.id_obra_concepto] ?? ''}
                          onChange={(e) =>
                            setCantidadesDraft((prev) => ({
                              ...prev,
                              [c.id_obra_concepto]: e.target.value,
                            }))
                          }
                          placeholder="0.00"
                          className="w-28 px-2 py-1 rounded border border-line-strong bg-surface text-right disabled:opacity-40"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {editorFieldErrors.conceptos && (
            <p className="text-[11px] text-danger-fg">{editorFieldErrors.conceptos}</p>
          )}
        </div>

        {/* Vista previa de totales */}
        <div className="p-3.5 rounded-xl bg-canvas border border-line grid grid-cols-2 sm:grid-cols-5 gap-3 text-[11px]">
          <div>
            <span className="text-fg-muted block">Importe Bruto</span>
            <strong className="text-fg">{formatMXN(editorPreview.importeBruto)}</strong>
          </div>
          <div>
            <span className="text-fg-muted block">Amortización</span>
            <strong className="text-warn-fg">-{formatMXN(editorPreview.amortActiva)}</strong>
          </div>
          <div>
            <span className="text-fg-muted block">IVA 16%</span>
            <strong className="text-fg">+{formatMXN(editorPreview.iva)}</strong>
          </div>
          <div>
            <span className="text-fg-muted block">Retención 0.5% SFP</span>
            <strong className="text-danger-fg">-{formatMXN(editorPreview.retSfp)}</strong>
          </div>
          <div>
            <span className="text-fg-muted block">Total Neto Estimado</span>
            <strong className="text-ok-fg text-xs">{formatMXN(editorPreview.montoNeto)}</strong>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            disabled={savingEditor}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-line-strong cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={savingEditor}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
          >
            {savingEditor && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{editingEst ? 'Guardar correcciones' : 'Guardar borrador'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const EstimacionFormModal: React.FC<EstimacionFormModalProps> = (props) => {
  if (!props.open) return null;
  const key = props.editingEst
    ? `edit-${props.editingEst.id_estimacion}-${props.editingEst.version_subsanacion}`
    : `new-${props.initialDraft.id_tipo_estimacion}-${props.initialDraft.periodo_inicio}`;
  return <EstimacionFormModalInner key={key} {...props} />;
};
