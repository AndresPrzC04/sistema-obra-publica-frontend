import React, { useState } from 'react';
import { FileSignature, Loader2, Plus, ShieldAlert, Trash2, X } from 'lucide-react';
import type {
  AnticipoEjercicioFiscal,
  ContratistaRecord,
  ContratoObra,
} from '../../types/obra.types';
import { useToast } from '../../hooks/useToast';
import { formatMXN, formatPercent } from '../../utils/formatters';
import { validarMontoPositivo } from '../../utils/validators';

interface AnticipoDraftRow {
  id: string;
  anio: string;
  monto: string;
  porcentaje_amortizacion: string;
}

interface ContratoFormModalProps {
  open: boolean;
  selectedContrato: ContratoObra | null;
  obraContratoFallback?: string;
  obraUbicacionFallback?: string;
  obraFechaInicioFallback?: string;
  obraMontoFallback: number;
  contratistas: ContratistaRecord[];
  onSaveContrato: (
    input: Omit<ContratoObra, 'id' | 'obraId'>,
    lugarObra?: string
  ) => Promise<ContratoObra>;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

const ContratoFormModalInner: React.FC<Omit<ContratoFormModalProps, 'open'>> = ({
  selectedContrato,
  obraContratoFallback,
  obraUbicacionFallback,
  obraFechaInicioFallback,
  obraMontoFallback,
  contratistas,
  onSaveContrato,
  onClose,
  onSaved,
}) => {
  const { notifySuccess, notifyError } = useToast();

  const defaultAnio = (obraFechaInicioFallback ?? '2024-05-06').slice(0, 4);
  const existingEjercicios = selectedContrato?.anticipos_por_ejercicio ?? [];

  const [contratoForm, setContratoForm] = useState({
    numero_contrato: selectedContrato?.numero_contrato ?? obraContratoFallback ?? '',
    id_contratista: selectedContrato?.id_contratista ?? contratistas[0]?.id ?? '',
    lugar_obra: obraUbicacionFallback ?? '',
    monto_contrato: String(selectedContrato?.monto_contrato ?? obraMontoFallback),
    fecha_contrato:
      selectedContrato?.fecha_contrato ??
      selectedContrato?.fecha_firma ??
      obraFechaInicioFallback ??
      '2024-05-02',
    adendum: selectedContrato?.adendum ?? '',
  });
  const [anticiposDraft, setAnticiposDraft] = useState<AnticipoDraftRow[]>(() =>
    existingEjercicios.length > 0
      ? existingEjercicios.map((row) => ({
          id: row.id,
          anio: String(row.anio),
          monto: String(row.monto),
          porcentaje_amortizacion: String(row.porcentaje_amortizacion),
        }))
      : [
          {
            id: `ant-${Date.now()}`,
            anio: defaultAnio,
            monto: String(
              selectedContrato?.monto_anticipo ?? Math.round(obraMontoFallback * 0.3)
            ),
            porcentaje_amortizacion: '10',
          },
        ]
  );
  const [contratoFieldErrors, setContratoFieldErrors] = useState<Record<string, string>>({});
  const [contratoError, setContratoError] = useState<string | null>(null);
  const [savingContrato, setSavingContrato] = useState(false);

  const handleAddEjercicioRow = () => {
    const maxAnio = anticiposDraft.reduce(
      (max, r) => Math.max(max, Number(r.anio) || 2024),
      2023
    );
    setAnticiposDraft((prev) => [
      ...prev,
      {
        id: `ant-${Date.now()}-${prev.length}`,
        anio: String(maxAnio + 1),
        monto: '0',
        porcentaje_amortizacion: '10',
      },
    ]);
  };

  const totalAnticipoDraft = anticiposDraft.reduce(
    (sum, r) => sum + Math.max(0, Number(r.monto) || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContratoError(null);

    const numero = contratoForm.numero_contrato.trim();
    const montoContrato = Number(contratoForm.monto_contrato);

    const errs: Record<string, string> = {};
    if (!numero) {
      errs.numero_contrato = 'Captura el número de contrato.';
    }
    if (!contratoForm.id_contratista) {
      errs.id_contratista = 'Selecciona la empresa contratista.';
    }
    if (!contratoForm.fecha_contrato) {
      errs.fecha_contrato = 'Captura la fecha de contrato.';
    }
    const montoCheck = validarMontoPositivo(
      contratoForm.monto_contrato,
      'El monto del contrato'
    );
    if (!montoCheck.valido) {
      errs.monto_contrato = montoCheck.error ?? 'El monto del contrato debe ser mayor a $0.00 MXN.';
    }
    setContratoFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const parsedEjercicios: AnticipoEjercicioFiscal[] = [];
    const seenYears = new Set<number>();
    for (const row of anticiposDraft) {
      const anio = Math.floor(Number(row.anio));
      const monto = Number(row.monto);
      const pct = Number(row.porcentaje_amortizacion);

      if (Number.isNaN(anio) || anio < 2000 || anio > 2100) {
        setContratoError('Verifica que cada ejercicio fiscal tenga un año válido (ej. 2024).');
        return;
      }
      if (seenYears.has(anio)) {
        setContratoError(`El ejercicio fiscal ${anio} está duplicado en la tabla de anticipos.`);
        return;
      }
      if (Number.isNaN(monto) || monto < 0) {
        setContratoError(`El monto de anticipo del año ${anio} no puede ser negativo.`);
        return;
      }
      if (Number.isNaN(pct) || pct <= 0 || pct > 100) {
        setContratoError(
          `El % de amortización del año ${anio} debe estar entre 1% y 100% (default 10%).`
        );
        return;
      }
      seenYears.add(anio);
      parsedEjercicios.push({
        id: row.id,
        anio,
        monto,
        porcentaje_amortizacion: pct,
      });
    }

    const montoAnticipoTotal = parsedEjercicios.reduce((s, r) => s + r.monto, 0);
    if (montoAnticipoTotal > montoContrato) {
      setContratoError(
        `La suma de anticipos por ejercicio (${formatMXN(
          montoAnticipoTotal
        )}) no puede superar el monto total del contrato (${formatMXN(montoContrato)}).`
      );
      return;
    }

    setSavingContrato(true);
    try {
      const saved = await onSaveContrato(
        {
          numero_contrato: numero,
          id_contratista: contratoForm.id_contratista,
          monto_contrato: montoContrato,
          monto_anticipo: montoAnticipoTotal,
          fecha_contrato: contratoForm.fecha_contrato,
          fecha_firma: contratoForm.fecha_contrato,
          adendum: contratoForm.adendum.trim() || undefined,
          anticipos_por_ejercicio: parsedEjercicios,
        },
        contratoForm.lugar_obra
      );

      const okMsg = `Contrato ${saved.numero_contrato} guardado correctamente (Monto: ${formatMXN(
        saved.monto_contrato
      )} · Anticipo total: ${formatMXN(saved.monto_anticipo)} en ${
        saved.anticipos_por_ejercicio.length
      } ejercicio(s)).`;
      notifySuccess('Guardar contrato de obra', okMsg);
      await onSaved(okMsg);
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : 'No se pudo guardar el contrato en el servidor.';
      setContratoError(errText);
      notifyError('Guardar contrato de obra', errText);
    } finally {
      setSavingContrato(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => !savingContrato && onClose()}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-xl w-full p-5 shadow-xl space-y-3.5 text-xs max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-accent" />
            <h3 className="text-sm font-semibold text-fg">
              {selectedContrato ? 'Editar Contrato de Obra' : 'Alta de Contrato de Obra'}
            </h3>
          </div>
          <button
            type="button"
            disabled={savingContrato}
            onClick={onClose}
            aria-label="Cerrar"
            className="text-fg-muted hover:text-fg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Número de contrato *
            </label>
            <input
              type="text"
              value={contratoForm.numero_contrato}
              onChange={(e) => {
                setContratoForm({ ...contratoForm, numero_contrato: e.target.value });
                setContratoFieldErrors((p) => ({ ...p, numero_contrato: '' }));
              }}
              placeholder="Ej. SOP-LP-024/2024"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {contratoFieldErrors.numero_contrato && (
              <p className="text-[11px] text-danger-fg mt-1">
                {contratoFieldErrors.numero_contrato}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Fecha de contrato *
            </label>
            <input
              type="date"
              value={contratoForm.fecha_contrato}
              onChange={(e) => {
                setContratoForm({ ...contratoForm, fecha_contrato: e.target.value });
                setContratoFieldErrors((p) => ({ ...p, fecha_contrato: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {contratoFieldErrors.fecha_contrato && (
              <p className="text-[11px] text-danger-fg mt-1">
                {contratoFieldErrors.fecha_contrato}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Empresa Contratista *
            </label>
            <select
              value={contratoForm.id_contratista}
              onChange={(e) => {
                setContratoForm({ ...contratoForm, id_contratista: e.target.value });
                setContratoFieldErrors((p) => ({ ...p, id_contratista: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              {contratistas
                .filter((c) => c.activo || c.id === contratoForm.id_contratista)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.razon_social} ({c.rfc})
                  </option>
                ))}
            </select>
            {contratoFieldErrors.id_contratista && (
              <p className="text-[11px] text-danger-fg mt-1">
                {contratoFieldErrors.id_contratista}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Lugar de la obra
            </label>
            <input
              type="text"
              value={contratoForm.lugar_obra}
              onChange={(e) =>
                setContratoForm({ ...contratoForm, lugar_obra: e.target.value })
              }
              placeholder="Ej. San Pedro, Nuevo León"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Monto del contrato MXN *
            </label>
            <input
              type="number"
              min={1}
              step="0.01"
              value={contratoForm.monto_contrato}
              onChange={(e) => {
                setContratoForm({ ...contratoForm, monto_contrato: e.target.value });
                setContratoFieldErrors((p) => ({ ...p, monto_contrato: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {contratoFieldErrors.monto_contrato && (
              <p className="text-[11px] text-danger-fg mt-1">
                {contratoFieldErrors.monto_contrato}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Adendum (opcional)
            </label>
            <input
              type="text"
              value={contratoForm.adendum}
              onChange={(e) =>
                setContratoForm({ ...contratoForm, adendum: e.target.value })
              }
              placeholder="Ej. Convenio Modificatorio CM-01/2024"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>
        </div>

        {/* Tabla editable de Anticipo por ejercicio fiscal */}
        <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-fg text-xs">
                Anticipo por ejercicio fiscal
              </p>
              <p className="text-[10px] text-fg-muted">
                Año + Monto + % amortización (default 10%) · Total anticipo:{' '}
                <strong className="text-ok-fg">{formatMXN(totalAnticipoDraft)}</strong>
                {Number(contratoForm.monto_contrato) > 0 && (
                  <span>
                    {' '}
                    (
                    {formatPercent(
                      (totalAnticipoDraft / Number(contratoForm.monto_contrato)) * 100,
                      1
                    )}
                    )
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddEjercicioRow}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-brand text-accent text-[11px] font-semibold hover:bg-info-bg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar año</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-line rounded-lg bg-surface">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-canvas text-[10px] uppercase text-fg-muted border-b border-line">
                  <th className="py-1.5 px-2.5 w-24">Año</th>
                  <th className="py-1.5 px-2.5">Monto MXN</th>
                  <th className="py-1.5 px-2.5 w-28">% Amortización</th>
                  <th className="py-1.5 px-2 w-10 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {anticiposDraft.map((row) => (
                  <tr key={row.id}>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        min={2000}
                        max={2100}
                        value={row.anio}
                        onChange={(e) =>
                          setAnticiposDraft((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, anio: e.target.value } : r
                            )
                          )
                        }
                        className="w-full px-2 py-1 rounded border border-line-strong bg-canvas"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.monto}
                        onChange={(e) =>
                          setAnticiposDraft((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, monto: e.target.value } : r
                            )
                          )
                        }
                        className="w-full px-2 py-1 rounded border border-line-strong bg-canvas text-right"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        step="0.5"
                        value={row.porcentaje_amortizacion}
                        onChange={(e) =>
                          setAnticiposDraft((prev) =>
                            prev.map((r) =>
                              r.id === row.id
                                ? { ...r, porcentaje_amortizacion: e.target.value }
                                : r
                            )
                          )
                        }
                        className="w-full px-2 py-1 rounded border border-line-strong bg-canvas text-right"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {anticiposDraft.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Quitar año ${row.anio}`}
                          onClick={() =>
                            setAnticiposDraft((prev) =>
                              prev.filter((r) => r.id !== row.id)
                            )
                          }
                          className="p-1 text-fg-muted hover:text-danger-fg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {contratoError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{contratoError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-line">
          <button
            type="button"
            disabled={savingContrato}
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={savingContrato}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
          >
            {savingContrato && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{savingContrato ? 'Guardando...' : 'Guardar contrato'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const ContratoFormModal: React.FC<ContratoFormModalProps> = (props) => {
  if (!props.open) return null;
  const key = props.selectedContrato
    ? `contrato-${props.selectedContrato.id}`
    : `contrato-new-${props.obraMontoFallback}`;
  return <ContratoFormModalInner key={key} {...props} />;
};
