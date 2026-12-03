import React, { useEffect, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Loader2,
  ShieldAlert,
  AlertTriangle,
  Receipt,
  Banknote,
  History,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { StatusBadge, type BadgeVariant } from '../common/StatusBadge';
import {
  estimacionesService,
  type BackendEstimacionCaratula,
  type BackendEstimacionDetalle,
  type BackendRevisionEstimacion,
} from '../../services/estimaciones.service';
import { obrasService } from '../../services/obras.service';
import { exportarEstimacionExcel, triggerBlobDownload } from '../../utils/excelExport';

interface EstimacionDetalleModalProps {
  idEstimacion: number | null;
  onClose: () => void;
}

const formatMXN = (amount: number | string | null | undefined) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(Number(amount ?? 0));

const EstimacionDetalleModalInner: React.FC<{
  idEstimacion: number;
  onClose: () => void;
}> = ({ idEstimacion, onClose }) => {
  const [detalle, setDetalle] = useState<BackendEstimacionDetalle | null>(null);
  const [caratula, setCaratula] = useState<BackendEstimacionCaratula | null>(null);
  const [revisiones, setRevisiones] = useState<BackendRevisionEstimacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [downloadingCfdi, setDownloadingCfdi] = useState<'FACTURA_PDF' | 'FACTURA_XML' | null>(null);

  const handleDownloadCfdi = async (categoria: 'FACTURA_PDF' | 'FACTURA_XML') => {
    if (!detalle?.facturacion) return;
    setDownloadingCfdi(categoria);
    setErrorMsg(null);
    try {
      const ext = categoria === 'FACTURA_PDF' ? 'pdf' : 'xml';
      const { blob, fileName } = await obrasService.downloadDocumentoObra(
        detalle.id_obra,
        categoria,
        detalle.facturacion.id_factura
      );
      triggerBlobDownload(
        blob,
        fileName || `cfdi_estimacion_${detalle.numero_estimacion}.${ext}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el comprobante fiscal desde el servidor.'
      );
    } finally {
      setDownloadingCfdi(null);
    }
  };

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      estimacionesService.getDetalle(idEstimacion),
      estimacionesService.getCaratula(idEstimacion).catch(() => null),
      estimacionesService.listRevisiones(idEstimacion).catch(() => [] as BackendRevisionEstimacion[]),
    ])
      .then(([det, car, revs]) => {
        if (cancelled) return;
        setDetalle(det);
        setCaratula(car);
        setRevisiones(revs.length > 0 ? revs : det.revisiones);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el detalle y carátula de la estimación.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idEstimacion]);

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    setExportSuccess(null);
    try {
      const res = await exportarEstimacionExcel(idEstimacion);
      setExportSuccess(`Archivo Excel descargado desde el servidor (${res.fileName}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar la carátula en formato Excel (.xlsx).'
      );
    } finally {
      setExporting(false);
    }
  };

  const estatusClave = (detalle?.clave_estatus ?? 'BORRADOR') as BadgeVariant;
  const tipoLabel =
    caratula?.tipo_estimacion ?? detalle?.clave_tipo_estimacion ?? 'ESTIMACIÓN';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-5xl w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
      >
        {/* Encabezado */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-fg">
                Carátula y Detalle · {tipoLabel} #{detalle?.numero_estimacion ?? idEstimacion}
              </h3>
              {detalle && <StatusBadge status={estatusClave} />}
              {detalle && (
                <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-mono text-fg-muted">
                  Versión {detalle.version_subsanacion}
                </span>
              )}
            </div>
            {caratula && (
              <p className="text-[11px] text-fg-muted mt-0.5">
                {caratula.nombre_obra} · Contrato {caratula.numero_contrato ?? 'Sin contrato'} ·{' '}
                {caratula.razon_social_contratista ?? 'Sin contratista'}
                {caratula.rfc_contratista ? ` (RFC: ${caratula.rfc_contratista})` : ''}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting || loading}
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              <span>{exporting ? 'Exportando...' : 'Exportar Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar carátula"
              className="p-1 text-fg-muted hover:text-fg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {exportSuccess && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-ok-bg border border-ok-line text-ok-fg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{exportSuccess}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-2 text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Cargando carátula, conceptos y revisiones...</span>
          </div>
        ) : !detalle ? (
          <div className="p-8 text-center text-fg-muted">
            No se pudo obtener la información de esta estimación.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Motivo de rechazo visible si aplica */}
            {detalle.ultimo_motivo_rechazo && detalle.clave_estatus === 'RECHAZADA' && (
              <div className="p-3 rounded-lg bg-danger-bg/60 border border-danger-line text-danger-fg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Motivo del último rechazo:</p>
                  <p className="mt-0.5">{detalle.ultimo_motivo_rechazo}</p>
                </div>
              </div>
            )}

            {/* Advertencias de calidad */}
            {detalle.advertencias_calidad.length > 0 && (
              <div className="p-3 rounded-lg bg-warn-bg border border-warn-line text-warn-fg space-y-1">
                <p className="font-semibold inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Advertencias de laboratorio / calidad en la obra</span>
                </p>
                <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                  {detalle.advertencias_calidad.map((adv, idx) => (
                    <li key={idx}>{adv}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 3 Bloques financieros de carátula */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
              <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                <p className="font-semibold text-accent uppercase text-[10px]">
                  Generales y Garantías
                </p>
                <p>
                  <span className="text-fg-muted">Periodo:</span>{' '}
                  <strong>
                    {detalle.periodo_inicio} al {detalle.periodo_fin}
                  </strong>
                </p>
                <p>
                  <span className="text-fg-muted">Presentación:</span>{' '}
                  <strong>{detalle.fecha_presentacion}</strong>
                </p>
                {caratula && (
                  <>
                    <p>
                      <span className="text-fg-muted">Fianza anticipo:</span>{' '}
                      <strong>{caratula.numero_fianza_anticipo ?? 'No registrada'}</strong>
                    </p>
                    <p>
                      <span className="text-fg-muted">Fianza cumplimiento:</span>{' '}
                      <strong>{caratula.numero_fianza_cumplimiento ?? 'No registrada'}</strong>
                    </p>
                    {caratula.numero_adendum && (
                      <p>
                        <span className="text-fg-muted">Adendum:</span>{' '}
                        <strong>{caratula.numero_adendum}</strong>
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                <p className="font-semibold text-accent uppercase text-[10px]">
                  Avance Contractual (MXN)
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Monto contrato:</span>
                  <strong>{formatMXN(caratula?.monto_contrato ?? 0)}</strong>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Acumulado anterior:</span>
                  <span>{formatMXN(caratula?.acumulado_anterior ?? 0)}</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Importe esta estimación:</span>
                  <strong className="text-accent">
                    {formatMXN(caratula?.importe_estimado ?? detalle.monto_bruto)}
                  </strong>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Acumulado actual:</span>
                  <strong>{formatMXN(caratula?.acumulado_actual ?? detalle.monto_bruto)}</strong>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Saldo por estimar:</span>
                  <span>{formatMXN(caratula?.saldo_por_estimar ?? 0)}</span>
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                <p className="font-semibold text-accent uppercase text-[10px]">
                  Amortización, Impuestos y Neto
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Amortización anticipo:</span>
                  <span className="text-warn-fg">
                    -{formatMXN(caratula?.amortizacion_actual ?? detalle.monto_amortizacion)}
                  </span>
                </p>
                {caratula && (
                  <p className="flex justify-between gap-2">
                    <span className="text-fg-muted">
                      Saldo por amortizar ({caratula.ejercicio_fiscal}):
                    </span>
                    <span>{formatMXN(caratula.saldo_por_amortizar)}</span>
                  </p>
                )}
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">IVA 16%:</span>
                  <span>+{formatMXN(caratula?.iva ?? detalle.iva)}</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Retención 0.5% SFP:</span>
                  <span className="text-danger-fg">
                    -{formatMXN(caratula?.retencion_sfp ?? detalle.retencion_sfp)}
                  </span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-fg-muted">Retención atraso:</span>
                  <span className="text-danger-fg">
                    -{formatMXN(caratula?.retencion_atraso ?? detalle.retencion_atraso)}
                  </span>
                </p>
                <p className="flex justify-between gap-2 pt-1.5 border-t border-line font-bold text-ok-fg text-xs">
                  <span>TOTAL NETO A PAGAR:</span>
                  <span>{formatMXN(caratula?.total_neto ?? detalle.monto_neto)}</span>
                </p>
              </div>
            </div>

            {/* Desglose de conceptos */}
            {caratula && caratula.detalles.length > 0 && (
              <div className="border border-line rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-canvas border-b border-line font-semibold text-fg">
                  Desglose de conceptos de esta estimación ({caratula.detalles.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-200 text-[11px]">
                    <thead>
                      <tr className="bg-canvas/70 text-[10px] uppercase text-fg-muted border-b border-line">
                        <th className="py-2 px-3">Clave</th>
                        <th className="py-2 px-2">Concepto</th>
                        <th className="py-2 px-2">Uni.</th>
                        <th className="py-2 px-2 text-right">Acum. Ant.</th>
                        <th className="py-2 px-2 text-right text-accent">De esta est.</th>
                        <th className="py-2 px-2 text-right">Acum. Act.</th>
                        <th className="py-2 px-2 text-right">Saldo</th>
                        <th className="py-2 px-2 text-right">P.U.</th>
                        <th className="py-2 px-3 text-right">Importe</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {caratula.detalles.map((d) => (
                        <tr key={d.id_obra_concepto}>
                          <td className="py-2 px-3 font-mono font-semibold text-accent whitespace-nowrap">
                            {d.clave_concepto}
                          </td>
                          <td className="py-2 px-2 max-w-64">{d.descripcion}</td>
                          <td className="py-2 px-2 text-fg-muted">{d.unidad}</td>
                          <td className="py-2 px-2 text-right">
                            {Number(d.acumulado_anterior).toLocaleString('es-MX')}
                          </td>
                          <td className="py-2 px-2 text-right font-semibold text-accent">
                            {Number(d.cantidad_estimada).toLocaleString('es-MX')}
                          </td>
                          <td className="py-2 px-2 text-right">
                            {Number(d.acumulado_actual).toLocaleString('es-MX')}
                          </td>
                          <td className="py-2 px-2 text-right text-fg-muted">
                            {Number(d.saldo).toLocaleString('es-MX')}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            {formatMXN(d.precio_unitario)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold whitespace-nowrap">
                            {formatMXN(d.importe)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Facturación CFDI y Pago Liquidado */}
            {(detalle.facturacion || detalle.pago) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                {detalle.facturacion && (
                  <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1">
                    <p className="font-semibold text-fg inline-flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-accent" />
                      <span>Comprobante Fiscal CFDI registrado</span>
                    </p>
                    <p>
                      <span className="text-fg-muted">Folio fiscal (UUID):</span>{' '}
                      <strong className="font-mono">{detalle.facturacion.folio_fiscal}</strong>
                    </p>
                    <p>
                      <span className="text-fg-muted">Monto factura:</span>{' '}
                      <strong>{formatMXN(detalle.facturacion.monto_factura)}</strong>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={downloadingCfdi !== null}
                        onClick={() => void handleDownloadCfdi('FACTURA_PDF')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line-strong bg-surface hover:border-brand text-[10px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                      >
                        {downloadingCfdi === 'FACTURA_PDF' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>Descargar PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingCfdi !== null}
                        onClick={() => void handleDownloadCfdi('FACTURA_XML')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line-strong bg-surface hover:border-brand text-[10px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                      >
                        {downloadingCfdi === 'FACTURA_XML' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>Descargar XML</span>
                      </button>
                    </div>
                  </div>
                )}

                {detalle.pago && (
                  <div className="p-3.5 rounded-xl bg-ok-bg/40 border border-ok-line space-y-1">
                    <p className="font-semibold text-ok-fg inline-flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5" />
                      <span>Pago liquidado</span>
                    </p>
                    <p>
                      <span className="text-fg-muted">Referencia bancaria / folio:</span>{' '}
                      <strong className="font-mono">{detalle.pago.folio_estimacion}</strong>
                    </p>
                    <p>
                      <span className="text-fg-muted">Monto pagado:</span>{' '}
                      <strong className="text-ok-fg">{formatMXN(detalle.pago.monto_pagado)}</strong>
                    </p>
                    <p>
                      <span className="text-fg-muted">Fecha de pago:</span>{' '}
                      <strong>{detalle.pago.fecha_pago}</strong>
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Historial de revisiones y dictámenes */}
            <div className="border border-line rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-canvas border-b border-line flex items-center gap-2 font-semibold text-fg">
                <History className="w-4 h-4 text-accent" />
                <span>Historial de revisiones y dictámenes ({revisiones.length})</span>
              </div>

              {revisiones.length === 0 ? (
                <div className="p-4 text-center text-fg-muted">
                  Aún no hay dictámenes registrados para esta estimación.
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {revisiones.map((rev) => (
                    <div key={rev.id_revision} className="p-3.5 space-y-1 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-fg">
                            Revisión #{rev.id_revision} (v{rev.version_revisada})
                          </span>
                          <StatusBadge
                            status={(rev.clave_estatus_revision ?? 'EN_REVISION') as BadgeVariant}
                          />
                        </div>
                        <span className="text-fg-muted">
                          Recepción: {rev.fecha_recepcion}
                          {rev.fecha_autorizacion ? ` · Dictamen: ${rev.fecha_autorizacion}` : ''}
                        </span>
                      </div>
                      <p>
                        <span className="text-fg-muted">Monto autorizado neto:</span>{' '}
                        <strong>{formatMXN(rev.monto_autorizado_neto)}</strong>
                      </p>
                      {rev.observaciones_rechazo && (
                        <p className="text-danger-fg">
                          <strong>Observaciones:</strong> {rev.observaciones_rechazo}
                        </p>
                      )}
                      {rev.sello_firma_supervisor && (
                        <p className="font-mono text-[10px] text-ok-fg truncate">
                          Sello SAT: {rev.sello_firma_supervisor}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const EstimacionDetalleModal: React.FC<EstimacionDetalleModalProps> = ({
  idEstimacion,
  onClose,
}) => {
  if (idEstimacion === null) return null;
  return (
    <EstimacionDetalleModalInner
      key={idEstimacion}
      idEstimacion={idEstimacion}
      onClose={onClose}
    />
  );
};
