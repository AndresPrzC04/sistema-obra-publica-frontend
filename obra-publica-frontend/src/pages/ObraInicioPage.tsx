import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  MapPin,
  TrendingUp,
  Wallet,
  CalendarClock,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Loader2,
  Bell,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { validarControlPresupuestal } from '../utils/businessRules';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  obrasService,
  type BackendActividadCritica,
  type BackendAlertaInterna,
  type BackendAvanceFisico,
  type BackendDashboardObraItem,
} from '../services/obras.service';

interface ObraInicioPageProps {
  onNavigateSection: (section: string) => void;
}

const formatMXN = (amount: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(amount);

function mapAlertDestination(tipo: string): string {
  const upper = tipo.toUpperCase();
  if (upper.includes('ESTIMACION') || upper.includes('PLAZO')) return 'estimaciones';
  if (upper.includes('PRUEBA') || upper.includes('BITACORA')) return 'bitacora';
  if (upper.includes('VACANTE')) return 'mis-obras';
  return 'inicio';
}

export const ObraInicioPage: React.FC<ObraInicioPageProps> = ({ onNavigateSection }) => {
  const { user } = useAuth();
  const {
    selectedObra,
    hasSelectedObra,
    selectedObraMontoContrato,
    selectedContrato,
    selectedPolizas,
  } = useObra();

  const isDirectivo = user?.rol === 'DIRECTIVO';
  const canQueryDirectivoDashboard =
    user?.rol === 'DIRECTIVO' || user?.rol === 'ADMINISTRADOR';

  const [dashboardItems, setDashboardItems] = useState<BackendDashboardObraItem[]>([]);
  const [avancesFisicos, setAvancesFisicos] = useState<BackendAvanceFisico[]>([]);
  const [alertasInternas, setAlertasInternas] = useState<BackendAlertaInterna[]>([]);
  const [actividadesCriticas, setActividadesCriticas] = useState<BackendActividadCritica[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('Sincronizado con API');

  const selectedIdObra = useMemo(() => {
    const id = selectedObra.idObra ?? Number(selectedObra.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [selectedObra.id, selectedObra.idObra]);

  const fetchDashboardData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      }
      setErrorMsg(null);
      try {
        const [dashRes, alertasRes, avancesRes, criticasRes] = await Promise.all([
          canQueryDirectivoDashboard
            ? obrasService.getDirectivoDashboard().catch(() => [] as BackendDashboardObraItem[])
            : Promise.resolve([] as BackendDashboardObraItem[]),
          obrasService.listAlertasInternas().catch(() => [] as BackendAlertaInterna[]),
          selectedIdObra
            ? obrasService
                .listAvancesFisicos(selectedIdObra)
                .catch(() => [] as BackendAvanceFisico[])
            : Promise.resolve([] as BackendAvanceFisico[]),
          selectedIdObra
            ? obrasService
                .listActividadesCriticas(selectedIdObra)
                .catch(() => [] as BackendActividadCritica[])
            : Promise.resolve([] as BackendActividadCritica[]),
        ]);

        setDashboardItems(dashRes);
        setAlertasInternas(alertasRes);
        setAvancesFisicos(avancesRes);
        setActividadesCriticas(criticasRes);
        setLastUpdated(
          `Actualizado ${new Date().toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
          })} h`
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudo sincronizar el tablero principal con el servidor.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canQueryDirectivoDashboard, selectedIdObra]
  );

  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      try {
        const [dashRes, alertasRes, avancesRes, criticasRes] = await Promise.all([
          canQueryDirectivoDashboard
            ? obrasService.getDirectivoDashboard().catch(() => [] as BackendDashboardObraItem[])
            : Promise.resolve([] as BackendDashboardObraItem[]),
          obrasService.listAlertasInternas().catch(() => [] as BackendAlertaInterna[]),
          selectedIdObra
            ? obrasService
                .listAvancesFisicos(selectedIdObra)
                .catch(() => [] as BackendAvanceFisico[])
            : Promise.resolve([] as BackendAvanceFisico[]),
          selectedIdObra
            ? obrasService
                .listActividadesCriticas(selectedIdObra)
                .catch(() => [] as BackendActividadCritica[])
            : Promise.resolve([] as BackendActividadCritica[]),
        ]);

        if (cancelled) return;
        setDashboardItems(dashRes);
        setAlertasInternas(alertasRes);
        setAvancesFisicos(avancesRes);
        setActividadesCriticas(criticasRes);
        setErrorMsg(null);
        setLastUpdated(
          `Actualizado ${new Date().toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
          })} h`
        );
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo sincronizar el tablero principal con el servidor.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [canQueryDirectivoDashboard, selectedIdObra]);

  // Dashboard item correspondiente a la obra activa (si aplica)
  const currentDashboardObra = useMemo(() => {
    if (!selectedIdObra) return dashboardItems[0] ?? null;
    return dashboardItems.find((d) => d.id_obra === selectedIdObra) ?? null;
  }, [dashboardItems, selectedIdObra]);

  // Orden cronológico de cortes de Avances_Fisicos
  const sortedAvances = useMemo(() => {
    return [...avancesFisicos].sort((a, b) => a.fecha_corte.localeCompare(b.fecha_corte));
  }, [avancesFisicos]);

  const latestAvance =
    sortedAvances.length > 0 ? sortedAvances[sortedAvances.length - 1] : null;

  // Los 4 porcentajes separados requeridos (RF-DIR-01)
  const avanceFisicoProgramado = useMemo(() => {
    if (currentDashboardObra) {
      return Number(Number(currentDashboardObra.avance_fisico_programado_pct).toFixed(2));
    }
    return selectedObra.avanceProgramado;
  }, [currentDashboardObra, selectedObra.avanceProgramado]);

  const avanceFisicoReal = useMemo(() => {
    if (currentDashboardObra) {
      return Number(Number(currentDashboardObra.avance_fisico_real_pct).toFixed(2));
    }
    if (latestAvance) {
      return Number(Number(latestAvance.porcentaje_fisico).toFixed(2));
    }
    return selectedObra.avanceFisico;
  }, [currentDashboardObra, latestAvance, selectedObra.avanceFisico]);

  const avanceFinancieroAutorizado = useMemo(() => {
    if (currentDashboardObra) {
      return Number(Number(currentDashboardObra.avance_financiero_autorizado_pct).toFixed(2));
    }
    if (latestAvance) {
      return Number(Number(latestAvance.porcentaje_financiero_real).toFixed(2));
    }
    return selectedObra.avanceFinanciero;
  }, [currentDashboardObra, latestAvance, selectedObra.avanceFinanciero]);

  const avanceFinancieroPagado = useMemo(() => {
    if (currentDashboardObra) {
      return Number(Number(currentDashboardObra.avance_financiero_pagado_pct).toFixed(2));
    }
    if (latestAvance) {
      return Number(Number(latestAvance.porcentaje_financiero_real).toFixed(2));
    }
    return selectedObra.avanceFinanciero;
  }, [currentDashboardObra, latestAvance, selectedObra.avanceFinanciero]);

  const desviacionFisica = Number((avanceFisicoReal - avanceFisicoProgramado).toFixed(1));
  const cumpleCandado = currentDashboardObra
    ? currentDashboardObra.cumple_candado_fisico_financiero
    : validarControlPresupuestal(avanceFinancieroAutorizado, avanceFisicoReal);

  const alertasRojas = alertasInternas.filter((a) => a.severidad === 'ROJA');
  const alertasAmarillas = alertasInternas.filter((a) => a.severidad === 'AMARILLA');

  // Coordenadas para curva histórica de Avances_Fisicos
  const chartWidth = 580;
  const chartHeight = 155;
  const chartPoints = useMemo(() => {
    if (sortedAvances.length === 0) return [];
    return sortedAvances.map((item, idx) => {
      const x =
        sortedAvances.length === 1
          ? chartWidth / 2
          : (idx / (sortedAvances.length - 1)) * chartWidth;
      const fisico = Math.min(100, Math.max(0, Number(item.porcentaje_fisico)));
      const financiero = Math.min(100, Math.max(0, Number(item.porcentaje_financiero_real)));
      return {
        fecha: item.fecha_corte,
        x,
        fisico,
        financiero,
        yFisico: chartHeight - (fisico / 100) * chartHeight,
        yFinanciero: chartHeight - (financiero / 100) * chartHeight,
      };
    });
  }, [sortedAvances]);

  const fisicoPath = chartPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yFisico}`)
    .join(' ');
  const financieroPath = chartPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yFinanciero}`)
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Encabezado general */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
          <div className="flex items-center gap-2">
            <span className="font-semibold uppercase tracking-wider">
              Tablero de seguimiento de obra
            </span>
            {isDirectivo && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line-strong text-fg-soft text-[10px] font-semibold">
                <Eye className="w-3 h-3" />
                Solo lectura (RF-DIR-02)
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchDashboardData(true)}
            className="inline-flex items-center gap-1.5 hover:text-fg transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{lastUpdated}</span>
          </button>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-normal text-fg tracking-tight">
            {hasSelectedObra ? selectedObra.nombre : 'Portafolio de Obras Públicas'}
          </h1>
          {hasSelectedObra && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted">
              <StatusBadge status={selectedObra.estado} />
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                {selectedObra.ubicacion}
              </span>
              <span>
                Contrato: {selectedContrato?.numero_contrato ?? selectedObra.contrato}
              </span>
              <span>
                Monto: <strong>{formatMXN(selectedObraMontoContrato)} MXN</strong>
              </span>
            </div>
          )}
        </div>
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
            onClick={() => void fetchDashboardData(true)}
            className="underline font-medium cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* 4 Tarjetas KPI separadas: Físico Programado, Físico Real, Financiero Autorizado, Financiero Pagado */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-fg-muted">
            <span>Avance Físico Programado</span>
            <CalendarClock className="w-4 h-4 text-fg-muted" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-normal text-fg">{avanceFisicoProgramado}%</span>
            <span className="text-[11px] text-fg-muted">Contractual</span>
          </div>
          <div className="w-full h-1.5 bg-subtle rounded-full overflow-hidden">
            <div
              className="h-full bg-fg-muted rounded-full"
              style={{ width: `${Math.min(100, avanceFisicoProgramado)}%` }}
            />
          </div>
          <p className="text-[11px] text-fg-muted">
            Calculado por fechas programadas de conceptos
          </p>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-fg-muted">
            <span>Avance Físico Real</span>
            <TrendingUp className="w-4 h-4 text-accent" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-normal text-accent">{avanceFisicoReal}%</span>
            <span
              className={`text-xs font-semibold ${
                desviacionFisica < 0 ? 'text-warn-fg' : 'text-ok-fg'
              }`}
            >
              {desviacionFisica >= 0 ? '+' : ''}
              {desviacionFisica} pp
            </span>
          </div>
          <div className="w-full h-1.5 bg-info-bg rounded-full overflow-hidden">
            <div
              className="h-full bg-brand rounded-full"
              style={{ width: `${Math.min(100, avanceFisicoReal)}%` }}
            />
          </div>
          <p className="text-[11px] text-fg-muted">
            {latestAvance
              ? `Último corte: ${latestAvance.fecha_corte}`
              : 'Sin cortes registrados en avances-fisicos'}
          </p>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-fg-muted">
            <span>Avance Financiero Autorizado</span>
            <Wallet className="w-4 h-4 text-accent" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-3xl font-normal ${
                cumpleCandado ? 'text-fg' : 'text-danger-fg'
              }`}
            >
              {avanceFinancieroAutorizado}%
            </span>
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                cumpleCandado ? 'bg-ok-bg text-ok-fg' : 'bg-danger-bg text-danger-fg'
              }`}
            >
              {cumpleCandado ? 'En regla' : 'Candado'}
            </span>
          </div>
          <div className="w-full h-1.5 bg-subtle rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                cumpleCandado ? 'bg-brand' : 'bg-danger-solid'
              }`}
              style={{ width: `${Math.min(100, avanceFinancieroAutorizado)}%` }}
            />
          </div>
          <p className="text-[11px] text-fg-muted">
            Estimaciones aprobadas/autorizadas a pago
          </p>
        </div>

        <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-fg-muted">
            <span>Avance Financiero Pagado</span>
            <CheckCircle2 className="w-4 h-4 text-ok-fg" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-normal text-ok-fg">{avanceFinancieroPagado}%</span>
            <span className="text-[11px] text-fg-muted">
              {selectedPolizas.length}/3 pólizas
            </span>
          </div>
          <div className="w-full h-1.5 bg-ok-bg rounded-full overflow-hidden">
            <div
              className="h-full bg-ok-solid rounded-full"
              style={{ width: `${Math.min(100, avanceFinancieroPagado)}%` }}
            />
          </div>
          <p className="text-[11px] text-fg-muted">
            Estimaciones efectivamente liquidadas
          </p>
        </div>
      </div>

      {/* Panel de Alertas Visuales Internas (GET /obras-contratos/obras/alertas-internas — RNF-USA-03) */}
      <div className="bg-surface border border-line rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-accent" />
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Alertas internas activas para tu perfil ({alertasInternas.length})
              </h2>
              <p className="text-[11px] text-fg-muted">
                Vacantes operativas, plazos de revisión (10–14 / 15+ días), estimaciones y pruebas rechazadas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded bg-danger-bg text-danger-fg border border-danger-line">
              {alertasRojas.length} Roja(s)
            </span>
            <span className="px-2 py-0.5 rounded bg-warn-bg text-warn-fg border border-warn-line">
              {alertasAmarillas.length} Amarilla(s)
            </span>
          </div>
        </div>

        {loading ? (
          <div className="p-6 flex items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Consultando alertas internas...</span>
          </div>
        ) : alertasInternas.length === 0 ? (
          <div className="p-4 rounded-lg bg-ok-bg/50 border border-ok-line text-ok-fg text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Sin alertas críticas ni preventivas pendientes para tu rol.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
            {alertasInternas.map((alerta, idx) => {
              const isRed = alerta.severidad === 'ROJA';
              return (
                <div
                  key={`${alerta.tipo}-${alerta.id_obra}-${alerta.referencia_id ?? idx}`}
                  className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
                    isRed
                      ? 'bg-danger-bg/60 border-danger-line text-danger-fg'
                      : 'bg-warn-bg/60 border-warn-line text-warn-fg'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[10px] uppercase tracking-wider">
                          {alerta.severidad} · {alerta.tipo}
                        </span>
                        <span className="text-[10px] opacity-80">
                          · Obra #{alerta.id_obra} ({alerta.nombre_obra})
                        </span>
                      </div>
                      <p className="text-xs font-medium">{alerta.mensaje}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigateSection(mapAlertDestination(alerta.tipo))}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold underline shrink-0 cursor-pointer"
                  >
                    <span>Ver</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Evolución histórica de Avances Físicos vs Financiero (GET /obras/{id}/avances-fisicos) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-surface border border-line rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-accent" />
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  Histórico de Avances Físico Real vs. Financiero
                </h2>
                <p className="text-[11px] text-fg-muted">
                  Cortes oficiales registrados en GET /obras-contratos/obras/{selectedIdObra ?? '—'}/avances-fisicos
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-accent">
                <span className="w-3 h-0.5 bg-brand rounded" /> Físico Real
              </span>
              <span className="inline-flex items-center gap-1.5 text-ok-fg">
                <span className="w-3 h-0.5 bg-ok-solid rounded" /> Financiero Real
              </span>
            </div>
          </div>

          {chartPoints.length === 0 ? (
            <div className="p-8 rounded-lg bg-canvas border border-line text-center text-xs text-fg-muted">
              Aún no hay cortes históricos de avance físico registrados para esta obra.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <div className="min-w-120 flex gap-3">
                <div className="flex flex-col justify-between h-40 text-[10px] text-fg-muted shrink-0">
                  <span>100%</span>
                  <span>75%</span>
                  <span>50%</span>
                  <span>25%</span>
                  <span>0%</span>
                </div>
                <div className="flex-1">
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="w-full h-40 overflow-visible"
                  >
                    {[0, 38.75, 77.5, 116.25, 155].map((y) => (
                      <line
                        key={y}
                        x1={0}
                        y1={y}
                        x2={chartWidth}
                        y2={y}
                        stroke="currentColor"
                        className="text-line"
                        strokeWidth="1"
                      />
                    ))}
                    <path d={fisicoPath} fill="none" className="stroke-accent" strokeWidth="2.5" />
                    <path
                      d={financieroPath}
                      fill="none"
                      className="stroke-ok-solid"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                    {chartPoints.map((pt) => (
                      <g key={pt.fecha}>
                        <circle cx={pt.x} cy={pt.yFisico} r="3.5" className="fill-accent" />
                        <text
                          x={pt.x}
                          y={Math.max(10, pt.yFisico - 7)}
                          textAnchor="middle"
                          className="fill-accent"
                          fontSize="9"
                          fontWeight="700"
                        >
                          {pt.fisico}%
                        </text>
                        <circle cx={pt.x} cy={pt.yFinanciero} r="3" className="fill-ok-solid" />
                      </g>
                    ))}
                  </svg>
                  <div className="flex justify-between text-[10px] text-fg-muted mt-2">
                    {chartPoints.map((pt) => (
                      <span key={`lbl-${pt.fecha}`}>{pt.fecha}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Monitoreo rápido de actividades críticas (RF-SUP-05) */}
        <div className="bg-surface border border-line rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-fg">Actividades críticas</h2>
              <button
                type="button"
                onClick={() => onNavigateSection('programa')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline cursor-pointer"
              >
                <span>Ver todas</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {actividadesCriticas.length === 0 ? (
              <p className="text-xs text-fg-muted py-4">
                Sin conceptos con fechas programadas registrados en esta obra.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {actividadesCriticas.slice(0, 4).map((act) => (
                  <div
                    key={act.id_obra_concepto}
                    className={`p-2.5 rounded-lg border space-y-1 ${
                      act.vencida_con_atraso
                        ? 'bg-danger-bg/40 border-danger-line'
                        : 'bg-canvas border-line'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-accent font-mono text-[11px]">
                        {act.clave_concepto}
                      </span>
                      {act.vencida_con_atraso ? (
                        <span className="px-1.5 py-0.5 rounded bg-danger-bg text-danger-fg text-[10px] font-semibold">
                          {act.dias_atraso} d atraso
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-fg-soft">
                          {Number(act.porcentaje_ejecutado).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-fg truncate">{act.descripcion}</p>
                    <p className="text-[10px] text-fg-muted">
                      Fin prog.: {act.fecha_fin_programada ?? 'Sin fecha'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!isDirectivo && (
            <div className="pt-3 border-t border-line flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateSection('catalogo')}
                className="flex-1 px-3 py-1.5 rounded-lg bg-canvas border border-line hover:border-brand text-[11px] font-semibold text-fg-soft cursor-pointer"
              >
                Catálogo
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('estimaciones')}
                className="flex-1 px-3 py-1.5 rounded-lg bg-canvas border border-line hover:border-brand text-[11px] font-semibold text-fg-soft cursor-pointer"
              >
                Estimaciones
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tablero Ejecutivo Global (RF-DIR-01: GET /directivo/dashboard) para DIRECTIVO / ADMINISTRADOR */}
      {canQueryDirectivoDashboard && dashboardItems.length > 0 && (
        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Tablero Ejecutivo Consolidado (RF-DIR-01)
              </h2>
              <p className="text-[11px] text-fg-muted">
                Desglose por obra de los 4 indicadores de avance y validación de candado físico-financiero.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('reportes')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline cursor-pointer"
            >
              <span>Ir a Reportes Gerenciales</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-220 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                  <th className="py-2.5 px-4">Obra</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Fís. Prog.</th>
                  <th className="py-2.5 px-3 text-right">Fís. Real</th>
                  <th className="py-2.5 px-3 text-right">Fin. Aut.</th>
                  <th className="py-2.5 px-3 text-right">Fin. Pagado</th>
                  <th className="py-2.5 px-4 text-right">Candado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {dashboardItems.map((item) => (
                  <tr key={item.id_obra} className="hover:bg-subtle/50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-fg">
                        #{item.id_obra} · {item.nombre_obra}
                      </p>
                      <p className="text-[10px] text-fg-muted">
                        Contrato: {formatMXN(Number(item.monto_contrato))} · {item.fecha_inicio} →{' '}
                        {item.fecha_fin}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                        {item.estado_general}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {Number(item.avance_fisico_programado_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-accent">
                      {Number(item.avance_fisico_real_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      {Number(item.avance_financiero_autorizado_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-ok-fg">
                      {Number(item.avance_financiero_pagado_pct).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          item.cumple_candado_fisico_financiero
                            ? 'bg-ok-bg text-ok-fg'
                            : 'bg-danger-bg text-danger-fg'
                        }`}
                      >
                        {item.cumple_candado_fisico_financiero ? 'Cumple' : 'Excedido'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
        <span>Indicadores calculados directamente por FastAPI.</span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-ok-fg" />
          Sincronizado con el servidor
        </span>
      </div>
    </div>
  );
};
