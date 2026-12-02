import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  BarChart3,
  ShieldCheck,
  TrendingUp,
  Loader2,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { useToast } from '../components/common/ToastProvider';
import {
  obrasService,
  type BackendDashboardObraItem,
  type BackendReporteFinanciero,
} from '../services/obras.service';

interface ExportAuditEntry {
  id: string;
  fechaUtc: string;
  formato: 'XLSX' | 'PDF';
  fileName: string;
  actor: string;
  obraLabel: string;
}

const formatMXN = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(n);

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const ReportesPage: React.FC = () => {
  const { user } = useAuth();
  const { obras, selectedObra } = useObra();
  const { notifySuccess, notifyError } = useToast();

  const [selectedReportObraId, setSelectedReportObraId] = useState<string>('');
  const [dashboardRows, setDashboardRows] = useState<BackendDashboardObraItem[]>([]);
  const [reporte, setReporte] = useState<BackendReporteFinanciero | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'xlsx' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [auditExports, setAuditExports] = useState<ExportAuditEntry[]>([]);

  const effectiveObraId = useMemo<number | null>(() => {
    const manual = Number(selectedReportObraId);
    if (Number.isInteger(manual) && manual > 0) return manual;

    const fromSelected = selectedObra.idObra ?? Number(selectedObra.id);
    if (Number.isInteger(fromSelected) && fromSelected > 0) return fromSelected;

    const fromFirst = obras[0]?.idObra ?? Number(obras[0]?.id);
    if (Number.isInteger(fromFirst) && fromFirst > 0) return fromFirst;

    return dashboardRows[0]?.id_obra ?? null;
  }, [selectedReportObraId, selectedObra.id, selectedObra.idObra, obras, dashboardRows]);

  const loadReportData = useCallback(async (targetId: number | null) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const dash = await obrasService
        .getDirectivoDashboard()
        .catch(() => [] as BackendDashboardObraItem[]);
      setDashboardRows(dash);

      const resolvedId = targetId ?? dash[0]?.id_obra ?? null;
      if (resolvedId) {
        const rep = await obrasService.getReporteFinanciero(resolvedId);
        setReporte(rep);
      } else {
        setReporte(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo obtener el reporte financiero gerencial desde FastAPI.'
      );
      setReporte(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchAll = async () => {
      try {
        const dash = await obrasService
          .getDirectivoDashboard()
          .catch(() => [] as BackendDashboardObraItem[]);
        if (cancelled) return;
        setDashboardRows(dash);

        const resolvedId = effectiveObraId ?? dash[0]?.id_obra ?? null;
        if (resolvedId) {
          const rep = await obrasService.getReporteFinanciero(resolvedId);
          if (!cancelled) {
            setReporte(rep);
            setErrorMsg(null);
          }
        } else if (!cancelled) {
          setReporte(null);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo obtener el reporte financiero gerencial desde FastAPI.'
          );
          setReporte(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchAll();
    return () => {
      cancelled = true;
    };
  }, [effectiveObraId]);

  const handleDownloadReporte = async (formato: 'pdf' | 'xlsx') => {
    const idTarget = reporte?.id_obra ?? effectiveObraId;
    if (!idTarget) return;

    setExportingFormat(formato);
    setErrorMsg(null);
    try {
      const { blob, fileName } = await obrasService.exportReporteFinanciero(idTarget, formato);
      const resolvedName =
        fileName || `reporte_financiero_obra_${idTarget}.${formato}`;
      triggerBlobDownload(blob, resolvedName);
      notifySuccess(
        `Exportar reporte financiero (${formato.toUpperCase()})`,
        `Archivo "${resolvedName}" descargado correctamente.`
      );

      setAuditExports((prev) => [
        {
          id: `exp-${Date.now()}`,
          fechaUtc: `${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`,
          formato: formato === 'pdf' ? 'PDF' : 'XLSX',
          fileName: resolvedName,
          actor: user?.nombre ?? 'Usuario autenticado',
          obraLabel: reporte ? `#${reporte.id_obra} · ${reporte.nombre_obra}` : `Obra #${idTarget}`,
        },
        ...prev,
      ]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `No se pudo exportar el reporte financiero en formato ${formato.toUpperCase()}.`;
      setErrorMsg(msg);
      notifyError(`Exportar reporte financiero (${formato.toUpperCase()})`, msg);
    } finally {
      setExportingFormat(null);
    }
  };

  const selectableObras = useMemo(() => {
    if (dashboardRows.length > 0) {
      return dashboardRows.map((d) => ({ id: d.id_obra, nombre: d.nombre_obra }));
    }
    return obras
      .map((o) => ({ id: o.idObra ?? Number(o.id), nombre: o.nombre }))
      .filter((o) => Number.isInteger(o.id) && o.id > 0);
  }, [dashboardRows, obras]);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            Reporte financiero gerencial y exportación oficial (RF-DIR-03)
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Reportes gerenciales
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadReportData(effectiveObraId)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            disabled={!effectiveObraId || exportingFormat !== null}
            onClick={() => void handleDownloadReporte('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand disabled:opacity-50 text-xs font-semibold text-fg-soft cursor-pointer"
          >
            {exportingFormat === 'xlsx' ? (
              <Loader2 className="w-4 h-4 animate-spin text-ok-fg" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-ok-fg" />
            )}
            <span>Exportar Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={!effectiveObraId || exportingFormat !== null}
            onClick={() => void handleDownloadReporte('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>Exportar PDF</span>
          </button>
        </div>
      </div>

      {/* Selector de obra para el reporte financiero */}
      <div className="bg-surface border border-line rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-accent shrink-0" />
          <label htmlFor="reporte-obra-select" className="font-semibold text-fg">
            Obra para reporte financiero gerencial:
          </label>
        </div>

        <select
          id="reporte-obra-select"
          value={effectiveObraId ? String(effectiveObraId) : ''}
          onChange={(e) => {
            setLoading(true);
            setSelectedReportObraId(e.target.value);
          }}
          className="w-full sm:w-auto sm:min-w-64 px-3 py-2 rounded-lg border border-line-strong bg-canvas text-xs text-fg cursor-pointer"
        >
          {selectableObras.length === 0 ? (
            <option value="">Sin obras disponibles</option>
          ) : (
            selectableObras.map((o) => (
              <option key={o.id} value={String(o.id)}>
                Obra #{o.id} · {o.nombre}
              </option>
            ))
          )}
        </select>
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
            onClick={() => void loadReportData(effectiveObraId)}
            className="underline font-medium cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Vista resumen desde GET /directivo/obras/{id}/reporte-financiero */}
      {loading ? (
        <div className="bg-surface border border-line rounded-xl p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
          <Loader2 className="w-5 h-5 animate-spin text-accent" />
          <span>Consultando reporte financiero gerencial...</span>
        </div>
      ) : !reporte ? (
        <div className="bg-surface border border-line rounded-xl p-10 text-center text-xs text-fg-muted">
          No hay información financiera disponible para la obra seleccionada.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
            <div className="bg-surface border border-line rounded-xl p-4">
              <p className="text-fg-muted">Presupuesto total contratado</p>
              <p className="text-xl font-bold text-fg mt-1">
                {formatMXN(Number(reporte.presupuesto_total_contratado))}
              </p>
              <p className="text-[10px] text-fg-muted mt-0.5">
                Contrato: {reporte.numero_contrato ?? 'Sin contrato'}
              </p>
            </div>

            <div className="bg-surface border border-line rounded-xl p-4">
              <p className="text-fg-muted">Monto efectivamente liquidado</p>
              <p className="text-xl font-bold text-ok-fg mt-1">
                {formatMXN(Number(reporte.monto_efectivamente_liquidado))}
              </p>
              <p className="text-[10px] text-fg-muted mt-0.5">
                Neto autorizado: {formatMXN(Number(reporte.monto_neto_autorizado))}
              </p>
            </div>

            <div className="bg-surface border border-line rounded-xl p-4">
              <p className="text-fg-muted">Saldo pendiente por ejercer</p>
              <p className="text-xl font-bold text-fg mt-1">
                {formatMXN(Number(reporte.saldo_pendiente_por_ejercer))}
              </p>
              <p className="text-[10px] text-fg-muted mt-0.5">
                Amortización descontada:{' '}
                {formatMXN(Number(reporte.amortizacion_anticipo_descontada))}
              </p>
            </div>

            <div className="bg-surface border border-line rounded-xl p-4">
              <div className="flex items-center justify-between text-fg-muted">
                <span>Avance Físico vs. Financiero</span>
                <TrendingUp className="w-4 h-4 text-accent" />
              </div>
              <p className="text-xl font-bold text-accent mt-1">
                Físico: {Number(reporte.avance_fisico_real_pct).toFixed(2)}%
              </p>
              <p className="text-[10px] text-fg-muted mt-0.5">
                Financiero real:{' '}
                <strong className="text-ok-fg">
                  {Number(reporte.avance_financiero_real_pct).toFixed(2)}%
                </strong>
              </p>
            </div>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  Detalle Financiero · Obra #{reporte.id_obra} — {reporte.nombre_obra}
                </h2>
                <p className="text-[11px] text-fg-muted">
                  Contratista: {reporte.contratista ?? 'Sin contratista asignado'} · Fecha de
                  generación: {reporte.fecha_generacion}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded bg-info-bg text-accent text-[11px] font-semibold">
                GET /directivo/obras/{reporte.id_obra}/reporte-financiero
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-canvas border border-line">
                <span className="text-[10px] text-fg-muted uppercase block">
                  Monto bruto estimado
                </span>
                <strong className="text-sm text-fg">
                  {formatMXN(Number(reporte.monto_bruto_estimado))}
                </strong>
              </div>
              <div className="p-3 rounded-lg bg-canvas border border-line">
                <span className="text-[10px] text-fg-muted uppercase block">
                  Amortización anticipo descontada
                </span>
                <strong className="text-sm text-warn-fg">
                  -{formatMXN(Number(reporte.amortizacion_anticipo_descontada))}
                </strong>
              </div>
              <div className="p-3 rounded-lg bg-canvas border border-line">
                <span className="text-[10px] text-fg-muted uppercase block">
                  Monto neto autorizado
                </span>
                <strong className="text-sm text-accent">
                  {formatMXN(Number(reporte.monto_neto_autorizado))}
                </strong>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Consolidado de todas las obras desde GET /directivo/dashboard */}
      {dashboardRows.length > 0 && (
        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-fg">
              Resumen del Portafolio Directivo ({dashboardRows.length} obra(s))
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-220 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                  <th className="py-3 px-4">Obra</th>
                  <th className="py-3 px-3">Estatus</th>
                  <th className="py-3 px-3 text-right">Fís. Prog.</th>
                  <th className="py-3 px-3 text-right">Fís. Real</th>
                  <th className="py-3 px-3 text-right">Fin. Aut.</th>
                  <th className="py-3 px-3 text-right">Fin. Pagado</th>
                  <th className="py-3 px-4 text-right">Contrato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {dashboardRows.map((row) => (
                  <tr
                    key={row.id_obra}
                    onClick={() => {
                      setLoading(true);
                      setSelectedReportObraId(String(row.id_obra));
                    }}
                    className={`hover:bg-subtle/60 cursor-pointer ${
                      row.id_obra === effectiveObraId ? 'bg-info-bg/30' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <p className="font-semibold text-accent">Obra #{row.id_obra}</p>
                      <p className="font-medium text-fg">{row.nombre_obra}</p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                        {row.estado_general}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {Number(row.avance_fisico_programado_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-accent">
                      {Number(row.avance_fisico_real_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {Number(row.avance_financiero_autorizado_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-ok-fg">
                      {Number(row.avance_financiero_pagado_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatMXN(Number(row.monto_contrato))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Trazabilidad de descargas (RN-DIR-04.2) */}
      <div className="bg-surface border border-line rounded-xl p-5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-fg inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-accent" />
            Trazabilidad de exportaciones (RN-DIR-04.2)
          </span>
          <span className="text-[10px] text-fg-muted">
            Auditado automáticamente en servidor (Auditoria_Logs)
          </span>
        </div>

        {auditExports.length === 0 ? (
          <p className="text-[11px] text-fg-muted">
            Cada descarga en PDF o Excel (.xlsx) es generada y auditada directamente por el
            backend FastAPI con sello de tiempo, usuario e IP de origen.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {auditExports.map((log) => (
              <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-fg-muted">{log.fechaUtc}</span>
                <span className="font-medium text-fg">{log.actor}</span>
                <span className="text-[11px] text-fg-soft">{log.obraLabel}</span>
                <span className="px-2 py-0.5 rounded bg-info-bg text-accent text-[10px] font-semibold">
                  {log.formato} · {log.fileName}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
