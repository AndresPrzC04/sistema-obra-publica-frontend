import React, { useMemo, useState } from 'react';
import {
  RefreshCw,
  MapPin,
  Building2,
  TrendingUp,
  Wallet,
  ClipboardList,
  Info,
  MoreHorizontal,
  ArrowUpRight,
  ShieldCheck,
  FileText,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useObra } from '../context/ObraContext';
import { validarControlPresupuestal } from '../utils/businessRules';
import { StatusBadge } from '../components/common/StatusBadge';
import { toNumber } from '../services/obras.service';

type PreviewTabId = 'resumen' | 'catalogo' | 'bitacora' | 'estimaciones' | 'cierre';

interface ObraInicioPageProps {
  onNavigateSection: (section: string) => void;
}

const PREVIEW_TABS: readonly { id: PreviewTabId; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'catalogo', label: 'Catálogo' },
  { id: 'bitacora', label: 'Bitácora' },
  { id: 'estimaciones', label: 'Estimaciones' },
  { id: 'cierre', label: 'Documentos y Cierre' },
];

const formatMXN = (amount: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(amount);

export const ObraInicioPage: React.FC<ObraInicioPageProps> = ({ onNavigateSection }) => {
  const {
    idObra,
    obras,
    selectedObra,
    selectedObraRaw,
    selectedObraMontoContrato,
    selectedContrato,
    selectedPolizas,
    selectedConceptos,
    resumenPartidas,
    avancesFisicos,
    loadingObras,
    loadingDetail,
    obraError,
    refreshObraData,
  } = useObra();

  const [previewTab, setPreviewTab] = useState<PreviewTabId>('resumen');
  const [infoMenuOpen, setInfoMenuOpen] = useState(false);

  const isRefreshing = loadingObras || loadingDetail;

  const obrasActivasCount = useMemo(
    () => obras.filter((o) => o.estado === 'EN_EJECUCION').length,
    [obras]
  );

  const obrasAlertaCount = useMemo(
    () =>
      obras.filter(
        (o) => o.estado === 'ALERTA_VACANTE_OPERATIVA' || o.estado === 'SUSPENDIDA'
      ).length,
    [obras]
  );

  const presupuestoEnRegla = validarControlPresupuestal(
    selectedObra.avanceFinanciero,
    selectedObra.avanceFisico
  );

  const plazoInfo = useMemo(() => {
    if (!selectedObraRaw) {
      return { diasTranscurridos: 0, diasTotales: 0, pct: 0 };
    }
    const start = new Date(`${selectedObraRaw.fecha_inicio}T00:00:00`).getTime();
    const end = new Date(`${selectedObraRaw.fecha_fin}T00:00:00`).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return { diasTranscurridos: 0, diasTotales: 0, pct: 0 };
    }
    const msPerDay = 1000 * 60 * 60 * 24;
    const diasTotales = Math.max(1, Math.round((end - start) / msPerDay));
    const now = Date.now();
    const diasTranscurridos = Math.min(
      diasTotales,
      Math.max(0, Math.round((now - start) / msPerDay))
    );
    return {
      diasTranscurridos,
      diasTotales,
      pct: Math.min(100, Math.round((diasTranscurridos / diasTotales) * 100)),
    };
  }, [selectedObraRaw]);

  // Avances ordenados cronológicamente para la gráfica SVG
  const avancesCronologicos = useMemo(() => {
    return [...avancesFisicos].sort((a, b) => a.fecha_corte.localeCompare(b.fecha_corte));
  }, [avancesFisicos]);

  const chartWidth = 580;
  const chartHeight = 140;
  const toCoords = (values: number[]) =>
    values.map((val, idx) => {
      const x =
        values.length === 1 ? chartWidth / 2 : (idx / (values.length - 1)) * chartWidth;
      const y = chartHeight - (Math.min(100, Math.max(0, val)) / 100) * chartHeight;
      return { x, y, val };
    });

  const fisicoVals = avancesCronologicos.map((a) => toNumber(a.porcentaje_fisico, 0));
  const financVals = avancesCronologicos.map((a) => toNumber(a.porcentaje_financiero_real, 0));
  const fisicoCoords = toCoords(fisicoVals);
  const financCoords = toCoords(financVals);
  const fisicoPath = fisicoCoords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const financPath = financCoords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const fisicoAreaPath =
    fisicoCoords.length > 0
      ? `${fisicoPath} L ${fisicoCoords[fisicoCoords.length - 1].x} ${chartHeight} L ${fisicoCoords[0].x} ${chartHeight} Z`
      : '';
  const lastFisicoPoint =
    fisicoCoords.length > 0 ? fisicoCoords[fisicoCoords.length - 1] : null;

  const totalCatalogoCalculado = toNumber(resumenPartidas?.total_presupuesto_calculado, 0);

  return (
    <div className="space-y-6">
      {/* Encabezado general de la obra */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted ">
          <span className="font-semibold uppercase tracking-wider">Seguimiento de obra</span>
          <button
            type="button"
            onClick={() => void refreshObraData()}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 hover:text-fg transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Sincronizando...' : 'Actualizar datos'}</span>
          </button>
        </div>

        <div className="space-y-2.5">
          <h1 className="text-2xl font-normal text-fg tracking-tight">
            {selectedObra.nombre}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted ">
            <StatusBadge status={selectedObra.estado} />
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {selectedObra.ubicacion}
            </span>
            <span>Contrato: {selectedObra.contrato}</span>
            {idObra !== null && <span className="font-mono">ID #{idObra}</span>}
          </div>
        </div>
      </div>

      {obraError && (
        <div
          role="alert"
          className="flex items-center gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{obraError}</span>
        </div>
      )}

      {loadingObras && obras.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl py-16 flex items-center justify-center gap-2 text-xs text-fg-muted">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          <span>Cargando información de obra desde el servidor...</span>
        </div>
      ) : (
        <>
          {/* 4 Tarjetas KPI */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs font-medium text-fg-muted ">
                <span>Obras activas</span>
                <Building2 className="w-4 h-4 text-fg-muted" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-normal text-fg ">
                  {String(obrasActivasCount).padStart(2, '0')}
                </span>
                <span className="text-xs text-fg-muted">de {obras.length} visibles</span>
              </div>
              <p className="text-[11px] text-fg-muted ">
                {obrasAlertaCount > 0
                  ? `${obrasAlertaCount} obra(s) con alerta o suspendida`
                  : 'Sin alertas operativas en portafolio'}
              </p>
            </div>

            <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs font-medium text-fg-muted ">
                <span>Avance físico real</span>
                <TrendingUp className="w-4 h-4 text-accent" />
              </div>
              <div className="text-3xl font-normal text-accent">
                {selectedObra.avanceFisico}%
              </div>
              <div className="w-full h-1.5 bg-info-bg rounded-full overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full"
                  style={{ width: `${Math.min(100, selectedObra.avanceFisico)}%` }}
                />
              </div>
              <p className="text-[11px] text-fg-muted ">
                {avancesFisicos.length} corte(s) de avance registrados
              </p>
            </div>

            <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs font-medium text-fg-muted ">
                <span>Avance financiero</span>
                <Wallet className="w-4 h-4 text-fg-muted" />
              </div>
              <div
                className={`text-3xl font-normal ${
                  presupuestoEnRegla ? 'text-fg ' : 'text-danger-fg'
                }`}
              >
                {selectedObra.avanceFinanciero}%
              </div>
              <div className="w-full h-1.5 bg-info-bg rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    presupuestoEnRegla ? 'bg-fg-muted ' : 'bg-danger-solid'
                  }`}
                  style={{ width: `${Math.min(100, selectedObra.avanceFinanciero)}%` }}
                />
              </div>
              <p className="text-[11px] text-fg-muted ">
                Tope contractual: {formatMXN(selectedObraMontoContrato)}
              </p>
            </div>

            <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs font-medium text-fg-muted ">
                <span>Conceptos y pólizas</span>
                <ClipboardList className="w-4 h-4 text-warn-fg" />
              </div>
              <div className="text-3xl font-normal text-fg ">
                {String(selectedConceptos.length).padStart(2, '0')}
              </div>
              <p className="text-[11px] text-fg-muted font-medium">
                {resumenPartidas?.partidas.length ?? 0} partida(s) · {selectedPolizas.length}{' '}
                póliza(s) registrada(s)
              </p>
            </div>
          </div>

          {/* Pestañas horizontales de vista rápida */}
          <div
            role="tablist"
            aria-label="Vista rápida de secciones"
            className="border-b border-line flex items-center gap-6 overflow-x-auto"
          >
            {PREVIEW_TABS.map((tab) => {
              const isActive = previewTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setPreviewTab(tab.id)}
                  className={`pb-3 text-xs font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'border-brand text-accent font-semibold'
                      : 'border-transparent text-fg-muted hover:text-fg '
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 1. TAB RESUMEN */}
          {previewTab === 'resumen' && (
            <div className="space-y-5">
              <div className="flex flex-col xl:flex-row gap-5 items-stretch">
                <div className="flex-1 bg-surface border border-line rounded-xl p-5 flex flex-col justify-between gap-4 min-w-0">
                  <div>
                    <h2 className="text-sm font-semibold text-fg ">
                      Historial de avance físico vs. financiero
                    </h2>
                    <p className="text-[11px] text-fg-muted mt-0.5">
                      Cortes oficiales registrados en backend (`GET /avances-fisicos`)
                    </p>
                  </div>

                  <div className="flex items-center gap-5 text-[11px] text-fg-muted ">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 bg-brand rounded" />
                      Avance físico real
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 bg-fg-muted rounded" />
                      Avance financiero real
                    </span>
                  </div>

                  {avancesCronologicos.length === 0 ? (
                    <div className="py-10 text-center text-xs text-fg-muted border border-dashed border-line rounded-lg">
                      Aún no se han registrado cortes de avance físico para esta obra.
                    </div>
                  ) : (
                    <div className="w-full overflow-x-auto">
                      <div className="min-w-130 flex gap-3">
                        <div className="flex flex-col justify-between h-35 text-[10px] text-fg-muted shrink-0">
                          <span>100%</span>
                          <span>75%</span>
                          <span>50%</span>
                          <span>25%</span>
                          <span>0%</span>
                        </div>

                        <div className="flex-1">
                          <svg
                            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                            className="w-full h-35 overflow-visible"
                          >
                            {[0, 35, 70, 105, 140].map((y) => (
                              <line
                                key={y}
                                x1={0}
                                y1={y}
                                x2={chartWidth}
                                y2={y}
                                stroke="currentColor"
                                className="text-line "
                                strokeWidth="1"
                              />
                            ))}

                            {fisicoAreaPath && (
                              <path
                                d={fisicoAreaPath}
                                className="fill-accent"
                                fillOpacity="0.08"
                              />
                            )}
                            {financPath && (
                              <path
                                d={financPath}
                                fill="none"
                                className="stroke-fg-muted"
                                strokeWidth="2"
                                strokeDasharray="4 4"
                              />
                            )}
                            {fisicoPath && (
                              <path
                                d={fisicoPath}
                                fill="none"
                                className="stroke-accent"
                                strokeWidth="2.5"
                              />
                            )}
                            {lastFisicoPoint && (
                              <>
                                <circle
                                  cx={lastFisicoPoint.x}
                                  cy={lastFisicoPoint.y}
                                  r="4.5"
                                  className="fill-accent"
                                />
                                <g
                                  transform={`translate(${Math.max(0, lastFisicoPoint.x - 40)}, ${Math.max(
                                    4,
                                    lastFisicoPoint.y - 26
                                  )})`}
                                >
                                  <rect width="42" height="18" rx="4" className="fill-accent" />
                                  <text
                                    x="21"
                                    y="12"
                                    textAnchor="middle"
                                    className="fill-surface"
                                    fontSize="10"
                                    fontWeight="600"
                                  >
                                    {lastFisicoPoint.val}%
                                  </text>
                                </g>
                              </>
                            )}
                          </svg>

                          <div className="flex justify-between text-[10px] text-fg-muted mt-2">
                            {avancesCronologicos.map((corte) => (
                              <span key={corte.id_avance}>{corte.fecha_corte}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-[11px] text-fg-muted ">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Candado presupuestal (RN-DIR-01.6):{' '}
                      {presupuestoEnRegla
                        ? 'En regla (Financiero ≤ Físico).'
                        : 'Alerta: Avance financiero supera al físico.'}
                    </span>
                  </div>
                </div>

                {/* Ficha de la obra */}
                <div className="w-full xl:w-90 shrink-0 bg-surface border border-line rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between relative">
                    <h2 className="text-sm font-semibold text-fg ">
                      Información de la obra
                    </h2>
                    <button
                      type="button"
                      aria-label="Opciones de ficha"
                      onClick={() => setInfoMenuOpen((prev) => !prev)}
                      className="p-1 rounded hover:bg-subtle text-fg-muted cursor-pointer"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {infoMenuOpen && (
                      <div className="absolute right-0 top-7 w-48 bg-surface border border-line-strong rounded-lg shadow-lg py-1 z-20 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setInfoMenuOpen(false);
                            onNavigateSection('catalogo');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-subtle cursor-pointer"
                        >
                          Ir a Catálogo completo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInfoMenuOpen(false);
                            onNavigateSection('estimaciones');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-subtle cursor-pointer"
                        >
                          Ir a Estimaciones
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInfoMenuOpen(false);
                            onNavigateSection('cierre');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-subtle cursor-pointer"
                        >
                          Ir a Documentos y Cierre
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <p className="text-[11px] text-fg-muted">Contratista</p>
                      <p className="font-medium text-fg mt-0.5">
                        {selectedObra.contratista}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[11px] text-fg-muted">Inicio de obra</p>
                        <p className="font-medium text-fg mt-0.5">
                          {selectedObra.fechaInicio || 'N/D'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-fg-muted">Término contractual</p>
                        <p className="font-medium text-fg mt-0.5">
                          {selectedObra.fechaTermino || 'N/D'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-line pt-3 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-fg-muted ">Monto contratado</span>
                      <span className="font-semibold text-sm text-fg ">
                        {formatMXN(selectedObraMontoContrato)}
                      </span>
                    </div>

                    {selectedContrato && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-fg-muted">Anticipo</span>
                        <span className="font-medium text-fg-soft">
                          {formatMXN(toNumber(selectedContrato.monto_anticipo, 0))}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-fg-muted">Plazo transcurrido</span>
                        <span className="font-medium text-fg-soft ">
                          {plazoInfo.diasTranscurridos} de {plazoInfo.diasTotales} días
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-subtle rounded-full overflow-hidden">
                        <div
                          className="h-full bg-fg-muted rounded-full"
                          style={{ width: `${plazoInfo.pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Resumen de partidas en vista principal */}
              <div className="bg-surface border border-line rounded-xl overflow-hidden">
                <div className="px-5 py-4 flex items-center justify-between border-b border-line">
                  <h2 className="text-sm font-semibold text-fg ">
                    Resumen presupuestal por partidas
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('catalogo')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
                  >
                    <span>Abrir catálogo completo</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {!resumenPartidas || resumenPartidas.partidas.length === 0 ? (
                  <p className="p-5 text-xs text-fg-muted">
                    Esta obra aún no tiene conceptos cargados en su catálogo.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-canvas text-[10px] font-medium text-fg-muted uppercase border-b border-line">
                          <th className="py-2 px-5">Partida</th>
                          <th className="py-2 px-3 text-right">Conceptos</th>
                          <th className="py-2 px-5 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {resumenPartidas.partidas.map((part) => (
                          <tr key={part.partida} className="hover:bg-subtle/60">
                            <td className="py-3 px-5 font-medium text-fg">{part.partida}</td>
                            <td className="py-3 px-3 text-right text-fg-muted">
                              {part.cantidad_conceptos}
                            </td>
                            <td className="py-3 px-5 text-right font-semibold text-fg">
                              {formatMXN(toNumber(part.importe_subtotal, 0))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
                <span>Datos sincronizados directamente con el backend de Obras y Contratos.</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-ok-fg" />
                  Conexión activa con FastAPI
                </span>
              </div>
            </div>
          )}

          {/* 2. MINI-RESUMEN CATÁLOGO */}
          {previewTab === 'catalogo' && (
            <div className="bg-surface border border-line rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-fg ">
                    Síntesis del Catálogo de Conceptos
                  </h2>
                  <p className="text-[11px] text-fg-muted">
                    {selectedConceptos.length} concepto(s) · Total calculado:{' '}
                    {formatMXN(totalCatalogoCalculado)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('catalogo')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Abrir catálogo completo</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedConceptos.length === 0 ? (
                <p className="text-xs text-fg-muted">
                  Aún no hay conceptos vinculados a esta obra.
                </p>
              ) : (
                <div className="divide-y divide-line text-xs">
                  {selectedConceptos.slice(0, 5).map((item) => (
                    <div
                      key={item.id_obra_concepto}
                      className="py-2.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-accent mr-2">{item.clave}</span>
                        <span className="text-fg-soft ">{item.descripcion}</span>
                      </div>
                      <span className="font-semibold text-fg shrink-0">
                        {formatMXN(
                          (item.cantidadPresupuestada + item.cantidadAdicionalAutorizada) *
                            item.precioUnitario
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. MINI-RESUMEN BITÁCORA */}
          {previewTab === 'bitacora' && (
            <div className="bg-surface border border-line rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-fg ">
                  Bitácora de Obra y Reportes de Supervisión
                </h2>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Consulta notas inmutables, ensayos de laboratorio y cortes de avance físico.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('bitacora')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
              >
                <span>Abrir bitácora completa</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 4. MINI-RESUMEN ESTIMACIONES */}
          {previewTab === 'estimaciones' && (
            <div className="bg-surface border border-line rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-fg ">
                  Estimaciones y Facturación CFDI
                </h2>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Avance financiero actual: {selectedObra.avanceFinanciero}% · Tope físico:{' '}
                  {selectedObra.avanceFisico}%.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('estimaciones')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
              >
                <span>Abrir estimaciones completas</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 5. MINI-RESUMEN DOCUMENTOS Y CIERRE */}
          {previewTab === 'cierre' && (
            <div className="bg-surface border border-line rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-fg ">
                    Expediente Legal, Pólizas y Finiquito
                  </h2>
                  <p className="text-[11px] text-fg-muted">
                    {selectedContrato
                      ? `Contrato ${selectedContrato.numero_contrato} · ${selectedPolizas.length} póliza(s) registrada(s)`
                      : 'Sin contrato registrado para esta obra'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('cierre')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Abrir documentos y cierre</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedPolizas.length > 0 && (
                <div className="divide-y divide-line text-xs">
                  {selectedPolizas.slice(0, 3).map((pol) => (
                    <div
                      key={pol.id_poliza}
                      className="py-2.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-accent shrink-0" />
                        <span className="truncate text-fg-soft font-mono">
                          Póliza {pol.numero_poliza}
                        </span>
                      </div>
                      <span className="text-[11px] text-fg-muted shrink-0">
                        Vence: {pol.fecha_vencimiento}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
