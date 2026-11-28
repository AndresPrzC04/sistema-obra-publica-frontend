import React, { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  BarChart3,
  ShieldCheck,
  TrendingUp,
  RefreshCw,
  Loader2,
  ShieldAlert,
  AlertTriangle,
  FileText,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  obrasService,
  toNumber,
  type DashboardObraItem,
  type ReporteGerencialFinanciero,
} from '../services/obras.service';

interface ExportAuditEntry {
  id: string;
  fechaUtc: string;
  formato: 'EXCEL (CSV)' | 'PDF' | 'REPORTE FINANCIERO API';
  actor: string;
  detalle: string;
}

const formatMXN = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(n);

export const ReportesPage: React.FC = () => {
  const { user } = useAuth();
  const [dashboardRows, setDashboardRows] = useState<DashboardObraItem[]>([]);
  const [reportesPorObra, setReportesPorObra] = useState<
    Record<number, ReporteGerencialFinanciero>
  >({});
  const [selectedReporte, setSelectedReporte] = useState<ReporteGerencialFinanciero | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingObraId, setLoadingObraId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [auditExports, setAuditExports] = useState<ExportAuditEntry[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await obrasService.getDashboardDirectivo();
      setDashboardRows(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el tablero ejecutivo directivo.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const totalContratado = dashboardRows.reduce(
    (s, r) => s + toNumber(r.monto_contrato || r.presupuesto_total),
    0
  );
  const totalPresupuesto = dashboardRows.reduce(
    (s, r) => s + toNumber(r.presupuesto_total),
    0
  );
  const promedioFisico =
    dashboardRows.length > 0
      ? Number(
          (
            dashboardRows.reduce((s, r) => s + toNumber(r.avance_fisico_real_pct), 0) /
            dashboardRows.length
          ).toFixed(1)
        )
      : 0;
  const totalAlertasPlazo = dashboardRows.reduce(
    (s, r) => s + r.alertas_plazo_revision.length,
    0
  );

  const registerExportLog = (
    formato: ExportAuditEntry['formato'],
    detalle: string
  ) => {
    setAuditExports((prev) => [
      {
        id: `exp-${Date.now()}`,
        fechaUtc: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
        formato,
        actor: user?.nombre ?? 'Directivo',
        detalle,
      },
      ...prev,
    ]);
  };

  const handleLoadReporteFinanciero = async (idObra: number) => {
    setErrorMsg(null);
    setLoadingObraId(idObra);
    try {
      const rep = await obrasService.getReporteFinanciero(idObra);
      setReportesPorObra((prev) => ({ ...prev, [idObra]: rep }));
      setSelectedReporte(rep);
      registerExportLog(
        'REPORTE FINANCIERO API',
        `Obra #${rep.id_obra} · ${rep.nombre_obra} (auditado en backend)`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo generar el reporte financiero de la obra.'
      );
    } finally {
      setLoadingObraId(null);
    }
  };

  const handleExportCsv = async () => {
    setErrorMsg(null);
    try {
      const detailedList = await Promise.all(
        dashboardRows.map(async (row) => {
          if (reportesPorObra[row.id_obra]) return reportesPorObra[row.id_obra];
          try {
            return await obrasService.getReporteFinanciero(row.id_obra);
          } catch {
            return null;
          }
        })
      );

      const headers = [
        'ID Obra',
        'Obra',
        'Contrato',
        'Contratista',
        'Estatus',
        'Avance Fisico (%)',
        'Avance Financiero (%)',
        'Presupuesto Contratado',
        'Monto Bruto Estimado',
        'Amortizacion Anticipo',
        'Monto Neto Autorizado',
        'Monto Liquidado',
        'Saldo por Ejercer',
      ];

      const lines = dashboardRows.map((r, idx) => {
        const rep = detailedList[idx];
        return [
          r.id_obra,
          `"${r.nombre_obra.replace(/"/g, '""')}"`,
          `"${(rep?.numero_contrato ?? 'Sin contrato').replace(/"/g, '""')}"`,
          `"${(rep?.contratista ?? 'N/D').replace(/"/g, '""')}"`,
          r.estado_general,
          toNumber(r.avance_fisico_real_pct),
          toNumber(r.avance_financiero_real_pct),
          toNumber(rep?.presupuesto_total_contratado ?? r.monto_contrato),
          toNumber(rep?.monto_bruto_estimado ?? 0),
          toNumber(rep?.amortizacion_anticipo_descontada ?? 0),
          toNumber(rep?.monto_neto_autorizado ?? 0),
          toNumber(rep?.monto_efectivamente_liquidado ?? 0),
          toNumber(rep?.saldo_pendiente_por_ejercer ?? 0),
        ];
      });

      const csvContent =
        '\uFEFF' + [headers.join(','), ...lines.map((row) => row.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `reporte_gerencial_obras_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      registerExportLog('EXCEL (CSV)', `${dashboardRows.length} obra(s) exportadas`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo exportar el archivo CSV.'
      );
    }
  };

  const handleExportPdf = () => {
    registerExportLog('PDF', `Impresión de tablero directivo (${dashboardRows.length} obras)`);
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted ">
            Tablero directivo y consolidado financiero (RF-DIR-01 / RF-DIR-04)
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Reportes gerenciales
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:bg-subtle text-xs text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={loading || dashboardRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-semibold text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-ok-fg" />
            <span>Exportar Excel (.csv)</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={loading || dashboardRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            <span>Exportar PDF</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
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

      {/* Resumen ejecutivo global */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-fg-muted">Presupuesto total de obras</p>
          <p className="text-xl font-bold text-fg mt-1">{formatMXN(totalPresupuesto)}</p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-fg-muted">Monto total contratado</p>
          <p className="text-xl font-bold text-ok-fg mt-1">{formatMXN(totalContratado)}</p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <div className="flex items-center justify-between text-fg-muted">
            <span>Avance físico promedio</span>
            <TrendingUp className="w-4 h-4 text-accent" />
          </div>
          <p className="text-xl font-bold text-accent mt-1">{promedioFisico}%</p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <div className="flex items-center justify-between text-fg-muted">
            <span>Alertas de plazo de revisión</span>
            <AlertTriangle className="w-4 h-4 text-warn-fg" />
          </div>
          <p className="text-xl font-bold text-fg mt-1">{totalAlertasPlazo}</p>
        </div>
      </div>

      {/* Tabla ejecutiva del dashboard directivo */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-fg ">
              Tablero ejecutivo por obra ({dashboardRows.length})
            </h2>
          </div>
        </div>

        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Consultando tablero directivo en FastAPI...</span>
          </div>
        ) : dashboardRows.length === 0 ? (
          <div className="py-12 text-center text-xs text-fg-muted">
            No hay obras registradas para mostrar en el tablero directivo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-220 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line ">
                  <th className="py-3 px-4">Obra</th>
                  <th className="py-3 px-3">Estatus</th>
                  <th className="py-3 px-3">Físico / Financ.</th>
                  <th className="py-3 px-3 text-right">Presupuesto</th>
                  <th className="py-3 px-3 text-right">Contratado</th>
                  <th className="py-3 px-3">Candado / Alertas</th>
                  <th className="py-3 px-4 text-right">Reporte Financiero</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line ">
                {dashboardRows.map((r) => {
                  const fis = toNumber(r.avance_fisico_real_pct);
                  const fin = toNumber(r.avance_financiero_real_pct);
                  const isRowLoading = loadingObraId === r.id_obra;

                  return (
                    <tr key={r.id_obra} className="hover:bg-subtle/60 ">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-accent font-mono">Obra #{r.id_obra}</p>
                        <p className="font-medium text-fg ">{r.nombre_obra}</p>
                        <p className="text-[10px] text-fg-muted">
                          {r.fecha_inicio} → {r.fecha_fin}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge status={r.estado_general} />
                      </td>
                      <td className="py-3.5 px-3 w-44">
                        <div className="space-y-1.5 text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-fg-muted">Físico</span>
                            <span className="font-semibold text-accent">{fis}%</span>
                          </div>
                          <div className="h-1.5 bg-info-bg rounded-full overflow-hidden">
                            <div
                              className="h-full bg-brand"
                              style={{ width: `${Math.min(100, fis)}%` }}
                            />
                          </div>
                          <div className="flex justify-between">
                            <span className="text-fg-muted">Financ.</span>
                            <span className="font-semibold">{fin}%</span>
                          </div>
                          <div className="h-1.5 bg-subtle rounded-full overflow-hidden">
                            <div
                              className="h-full bg-fg-muted"
                              style={{ width: `${Math.min(100, fin)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {formatMXN(toNumber(r.presupuesto_total))}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-semibold">
                        {formatMXN(toNumber(r.monto_contrato))}
                      </td>
                      <td className="py-3.5 px-3 space-y-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                            r.cumple_candado_fisico_financiero
                              ? 'bg-ok-bg text-ok-fg'
                              : 'bg-danger-bg text-danger-fg'
                          }`}
                        >
                          {r.cumple_candado_fisico_financiero
                            ? 'Candado en regla'
                            : 'Desfase financiero'}
                        </span>
                        {r.alertas_plazo_revision.length > 0 && (
                          <div className="text-[10px] text-warn-fg">
                            {r.alertas_plazo_revision.length} alerta(s) de revisión
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={isRowLoading}
                          onClick={() => void handleLoadReporteFinanciero(r.id_obra)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong hover:border-brand text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
                        >
                          {isRowLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-accent" />
                          )}
                          <span>Ver reporte</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trazabilidad de descargas */}
      <div className="bg-surface border border-line rounded-xl p-5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-fg inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-accent" />
            Trazabilidad de consultas y exportaciones (RN-DIR-04.2)
          </span>
          <span className="text-[10px] text-fg-muted">Registrado en Auditoría Logs del backend</span>
        </div>

        {auditExports.length === 0 ? (
          <p className="text-[11px] text-fg-muted">
            Al consultar un reporte financiero detallado o exportar el tablero, el backend registra
            el evento automáticamente en la bitácora de auditoría.
          </p>
        ) : (
          <div className="divide-y divide-line ">
            {auditExports.map((log) => (
              <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-fg-muted">{log.fechaUtc}</span>
                <span className="font-medium text-fg ">{log.actor}</span>
                <span className="px-2 py-0.5 rounded bg-info-bg text-accent text-[10px] font-semibold">
                  {log.formato}
                </span>
                <span className="text-[11px] text-fg-muted">{log.detalle}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Detalle del Reporte Gerencial Financiero */}
      {selectedReporte && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setSelectedReporte(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-2xl w-full p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <h3 className="text-sm font-semibold text-fg">
                  Reporte Gerencial Financiero · Obra #{selectedReporte.id_obra}
                </h3>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  {selectedReporte.nombre_obra} · Generado: {selectedReporte.fecha_generacion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReporte(null)}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div className="p-3 rounded-lg bg-canvas border border-line">
                <span className="text-fg-muted block">Número de contrato</span>
                <strong className="text-fg">
                  {selectedReporte.numero_contrato ?? 'Sin contrato'}
                </strong>
              </div>
              <div className="p-3 rounded-lg bg-canvas border border-line">
                <span className="text-fg-muted block">Empresa contratista</span>
                <strong className="text-fg">{selectedReporte.contratista ?? 'N/D'}</strong>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                {
                  label: 'Presupuesto contratado',
                  value: formatMXN(toNumber(selectedReporte.presupuesto_total_contratado)),
                },
                {
                  label: 'Monto bruto estimado',
                  value: formatMXN(toNumber(selectedReporte.monto_bruto_estimado)),
                },
                {
                  label: 'Amortización anticipo',
                  value: `-${formatMXN(toNumber(selectedReporte.amortizacion_anticipo_descontada))}`,
                },
                {
                  label: 'Monto neto autorizado',
                  value: formatMXN(toNumber(selectedReporte.monto_neto_autorizado)),
                },
                {
                  label: 'Efectivamente liquidado',
                  value: formatMXN(toNumber(selectedReporte.monto_efectivamente_liquidado)),
                },
                {
                  label: 'Saldo por ejercer',
                  value: formatMXN(toNumber(selectedReporte.saldo_pendiente_por_ejercer)),
                },
              ].map((item) => (
                <div key={item.label} className="p-3 rounded-lg bg-canvas border border-line">
                  <p className="text-[10px] text-fg-muted">{item.label}</p>
                  <p className="font-semibold text-fg mt-1">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-line text-[11px] text-fg-muted">
              <span>
                Avance físico: <strong className="text-accent">{toNumber(selectedReporte.avance_fisico_real_pct)}%</strong> ·
                Avance financiero: <strong className="text-fg">{toNumber(selectedReporte.avance_financiero_real_pct)}%</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedReporte(null)}
                className="px-3.5 py-1.5 rounded-lg bg-brand text-white font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
