import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  ShieldAlert,
  CheckCircle2,
  Clock,
  FileUp,
  Send,
  ShieldCheck,
  XCircle,
  Eye,
  Calculator,
  Trash2,
  Pencil,
  Banknote,
  RefreshCw,
  Loader2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { FileDropzone } from '../components/common/FileDropzone';
import { ConfirmActionModal } from '../components/common/ConfirmActionModal';
import { adminService, type TipoEstimacionPublic } from '../services/admin.service';
import { toNumber } from '../services/obras.service';
import {
  estimacionesService,
  type AlertaPlazoRevisionPublic,
  type EstimacionCaratulaPublic,
  type EstimacionPublic,
  type RevisionEstimacionPublic,
} from '../services/estimaciones.service';

// Constantes fiscales / normativas empatadas con backend
const TASA_IVA = 0.16;
const TASA_RETENCION_SFP = 0.005;

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

const formatMXN = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(n);

export const EstimacionesPage: React.FC = () => {
  const { user } = useAuth();
  const {
    idObra,
    selectedObra,
    selectedObraMontoContrato,
    selectedContrato,
    selectedConceptos,
    refreshObraData,
  } = useObra();

  const [estimaciones, setEstimaciones] = useState<EstimacionPublic[]>([]);
  const [tiposEstimacion, setTiposEstimacion] = useState<TipoEstimacionPublic[]>([]);
  const [revisionesByEst, setRevisionesByEst] = useState<
    Record<number, RevisionEstimacionPublic[]>
  >({});
  const [alertasPlazo, setAlertasPlazo] = useState<AlertaPlazoRevisionPublic[]>([]);

  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal de carátula real (`GET /estimaciones/{id_estimacion}/caratula`)
  const [caratulaTarget, setCaratulaTarget] = useState<{
    estimacion: EstimacionPublic;
    caratula: EstimacionCaratulaPublic;
  } | null>(null);
  const [loadingCaratulaId, setLoadingCaratulaId] = useState<number | null>(null);

  // Modal crear o corregir estimación (`POST /estimaciones/` o `PATCH /corregir`)
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEst, setEditingEst] = useState<EstimacionPublic | null>(null);
  const [formState, setFormState] = useState({
    idTipoEstimacion: '',
    numeroEstimacion: '1',
    periodoInicio: new Date().toISOString().slice(0, 10),
    periodoFin: new Date().toISOString().slice(0, 10),
    montoAmortizacion: '',
    retencionAtraso: '0',
  });
  const [capturaPorConcepto, setCapturaPorConcepto] = useState<Record<number, string>>({});
  const [submittingForm, setSubmittingForm] = useState(false);

  // Modal confirmación / firma (Supervisor o Residente)
  const [signAction, setSignAction] = useState<{
    item: EstimacionPublic;
    type: 'APROBAR_SUP' | 'RECHAZAR_SUP' | 'AUTORIZAR_RES';
  } | null>(null);

  // Modal facturación CFDI (`POST /estimaciones/facturacion`)
  const [cfdiTarget, setCfdiTarget] = useState<EstimacionPublic | null>(null);
  const [cfdiUuid, setCfdiUuid] = useState('');
  const [cfdiMonto, setCfdiMonto] = useState('');
  const [cfdiFiles, setCfdiFiles] = useState<File[]>([]);
  const [submittingCfdi, setSubmittingCfdi] = useState(false);

  // Modal registrar pago (`POST /estimaciones/pagos`)
  const [pagoTarget, setPagoTarget] = useState<EstimacionPublic | null>(null);
  const [pagoFolio, setPagoFolio] = useState('');
  const [pagoMonto, setPagoMonto] = useState('');
  const [pagoFecha, setPagoFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [submittingPago, setSubmittingPago] = useState(false);

  const isSuperintendente = user?.rol === 'SUPERINTENDENTE';
  const isSupervisor = user?.rol === 'SUPERVISOR';
  const isResidente = user?.rol === 'RESIDENTE';
  const isAdmin = user?.rol === 'ADMINISTRADOR';
  const canQueryAlerts = Boolean(
    user && ['SUPERVISOR', 'RESIDENTE', 'DIRECTIVO', 'ADMINISTRADOR'].includes(user.rol)
  );

  const loadEstimaciones = useCallback(async () => {
    if (idObra === null) {
      setEstimaciones([]);
      setRevisionesByEst({});
      setAlertasPlazo([]);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [estData, tiposData, alertasData] = await Promise.all([
        estimacionesService.getEstimacionesObra(idObra),
        adminService.getTiposEstimacion().catch(() => [] as TipoEstimacionPublic[]),
        canQueryAlerts
          ? estimacionesService
              .getAlertasPlazo15Dias(idObra)
              .catch(() => [] as AlertaPlazoRevisionPublic[])
          : Promise.resolve([] as AlertaPlazoRevisionPublic[]),
      ]);

      setEstimaciones(estData);
      setTiposEstimacion(tiposData);
      setAlertasPlazo(alertasData);

      const revEntries = await Promise.all(
        estData.map(async (est) => {
          try {
            const revs = await estimacionesService.getRevisiones(est.id_estimacion);
            return [est.id_estimacion, revs] as const;
          } catch {
            return [est.id_estimacion, [] as RevisionEstimacionPublic[]] as const;
          }
        })
      );
      const revMap: Record<number, RevisionEstimacionPublic[]> = {};
      for (const [id, list] of revEntries) {
        revMap[id] = list;
      }
      setRevisionesByEst(revMap);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las estimaciones de la obra.'
      );
    } finally {
      setLoading(false);
    }
  }, [idObra, canQueryAlerts]);

  useEffect(() => {
    void loadEstimaciones();
  }, [loadEstimaciones]);

  const alertaByEstId = useMemo(() => {
    const map = new Map<number, AlertaPlazoRevisionPublic>();
    for (const al of alertasPlazo) {
      map.set(al.id_estimacion, al);
    }
    return map;
  }, [alertasPlazo]);

  const montoContrato = selectedObraMontoContrato;
  const montoAnticipo = toNumber(selectedContrato?.monto_anticipo, 0);
  const porcentajeAnticipo = montoContrato > 0 ? montoAnticipo / montoContrato : 0;

  const acumuladoEjercidoBruto = useMemo(
    () =>
      estimaciones
        .filter((e) => {
          const st = (e.clave_estatus ?? '').toUpperCase();
          return st === 'LIQUIDADA' || st === 'PAGADA' || st === 'AUTORIZADA_PAGO';
        })
        .reduce((acc, e) => acc + toNumber(e.monto_bruto), 0),
    [estimaciones]
  );

  const siguienteNumeroEstimacion = useMemo(
    () => estimaciones.reduce((max, item) => Math.max(max, item.numero_estimacion), 0) + 1,
    [estimaciones]
  );

  // Cálculo en vivo en el modal de alta/corrección
  const importeBrutoEnVivo = useMemo(() => {
    return selectedConceptos.reduce((acc, c) => {
      const qty = Number(capturaPorConcepto[c.id_obra_concepto] || 0);
      if (Number.isNaN(qty) || qty <= 0) return acc;
      return acc + qty * c.precioUnitario;
    }, 0);
  }, [selectedConceptos, capturaPorConcepto]);

  const amortizacionEnVivo = useMemo(() => {
    if (formState.montoAmortizacion.trim() !== '') {
      const custom = Number(formState.montoAmortizacion);
      return Number.isNaN(custom) || custom < 0 ? 0 : custom;
    }
    return Number((importeBrutoEnVivo * porcentajeAnticipo).toFixed(2));
  }, [formState.montoAmortizacion, importeBrutoEnVivo, porcentajeAnticipo]);

  const retencionAtrasoEnVivo = Math.max(0, Number(formState.retencionAtraso || 0));
  const subtotalTrasAmort = Math.max(0, importeBrutoEnVivo - amortizacionEnVivo);
  const ivaEnVivo = Number((subtotalTrasAmort * TASA_IVA).toFixed(2));
  const retencionSfpEnVivo = Number((importeBrutoEnVivo * TASA_RETENCION_SFP).toFixed(2));
  const montoNetoEnVivo = Math.max(
    0,
    Number(
      (subtotalTrasAmort + ivaEnVivo - retencionAtrasoEnVivo - retencionSfpEnVivo).toFixed(2)
    )
  );

  const handleOpenCreateModal = () => {
    setErrorMsg(null);
    setEditingEst(null);
    setCapturaPorConcepto({});
    const today = new Date().toISOString().slice(0, 10);
    setFormState({
      idTipoEstimacion: tiposEstimacion[0] ? String(tiposEstimacion[0].id_tipo_estimacion) : '',
      numeroEstimacion: String(siguienteNumeroEstimacion),
      periodoInicio: today,
      periodoFin: today,
      montoAmortizacion: '',
      retencionAtraso: '0',
    });
    setShowFormModal(true);
  };

  const handleOpenCorrectModal = async (est: EstimacionPublic) => {
    setErrorMsg(null);
    setEditingEst(est);
    setFormState({
      idTipoEstimacion: String(est.id_tipo_estimacion),
      numeroEstimacion: String(est.numero_estimacion),
      periodoInicio: est.periodo_inicio,
      periodoFin: est.periodo_fin,
      montoAmortizacion: String(toNumber(est.monto_amortizacion, 0)),
      retencionAtraso: String(toNumber(est.retencion_atraso, 0)),
    });
    try {
      const detail = await estimacionesService.getEstimacionDetalle(est.id_estimacion);
      const map: Record<number, string> = {};
      for (const d of detail.detalles) {
        map[d.id_obra_concepto] = String(toNumber(d.cantidad_estimada, 0));
      }
      setCapturaPorConcepto(map);
    } catch {
      setCapturaPorConcepto({});
    }
    setShowFormModal(true);
  };

  const handleSubmitForm = async (e: React.FormEvent, sendAfterCreate: boolean) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (idObra === null) {
      setErrorMsg('No hay una obra seleccionada.');
      return;
    }

    const detalles = selectedConceptos
      .map((c) => ({
        id_obra_concepto: c.id_obra_concepto,
        cantidad_estimada: Number(capturaPorConcepto[c.id_obra_concepto] || 0),
      }))
      .filter((d) => !Number.isNaN(d.cantidad_estimada) && d.cantidad_estimada > 0);

    if (detalles.length === 0) {
      setErrorMsg('Captura cantidad estimada (> 0) en al menos un concepto.');
      return;
    }

    setSubmittingForm(true);
    try {
      if (editingEst) {
        await estimacionesService.corregirEstimacion(editingEst.id_estimacion, {
          monto_amortizacion: amortizacionEnVivo,
          retencion_atraso: retencionAtrasoEnVivo,
          detalles,
        });
        if (sendAfterCreate) {
          await estimacionesService.enviarRevision(editingEst.id_estimacion);
        }
        setSuccessMsg(
          sendAfterCreate
            ? `Estimación N.º ${editingEst.numero_estimacion} corregida y reenviada a revisión.`
            : `Estimación N.º ${editingEst.numero_estimacion} actualizada correctamente.`
        );
      } else {
        const idTipo = Number(
          formState.idTipoEstimacion || tiposEstimacion[0]?.id_tipo_estimacion || 0
        );
        const numeroEst = Number(formState.numeroEstimacion);
        if (!idTipo || !numeroEst || numeroEst <= 0) {
          throw new Error('Selecciona el tipo de estimación y un número válido (> 0).');
        }
        if (formState.periodoFin < formState.periodoInicio) {
          throw new Error('La fecha de fin de periodo no puede ser anterior al inicio.');
        }

        const created = await estimacionesService.createEstimacion({
          id_obra: idObra,
          id_tipo_estimacion: idTipo,
          numero_estimacion: numeroEst,
          periodo_inicio: formState.periodoInicio,
          periodo_fin: formState.periodoFin,
          monto_amortizacion: amortizacionEnVivo,
          retencion_atraso: retencionAtrasoEnVivo,
          detalles,
        });

        if (sendAfterCreate) {
          await estimacionesService.enviarRevision(created.id_estimacion);
        }

        setSuccessMsg(
          sendAfterCreate
            ? `Estimación N.º ${created.numero_estimacion} creada y enviada a EN REVISIÓN.`
            : `Borrador de Estimación N.º ${created.numero_estimacion} guardado correctamente.`
        );
      }

      setShowFormModal(false);
      await loadEstimaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar la estimación.'
      );
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleOpenCaratula = async (est: EstimacionPublic) => {
    setErrorMsg(null);
    setLoadingCaratulaId(est.id_estimacion);
    try {
      const caratula = await estimacionesService.getEstimacionCaratula(est.id_estimacion);
      setCaratulaTarget({ estimacion: est, caratula });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo obtener la carátula de la estimación.'
      );
    } finally {
      setLoadingCaratulaId(null);
    }
  };

  const handleEnviarRevision = async (est: EstimacionPublic) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(est.id_estimacion);
    try {
      await estimacionesService.enviarRevision(est.id_estimacion);
      setSuccessMsg(`Estimación N.º ${est.numero_estimacion} enviada a revisión técnica.`);
      await loadEstimaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo enviar la estimación a revisión.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBorrador = async (est: EstimacionPublic) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(est.id_estimacion);
    try {
      await estimacionesService.deleteBorrador(est.id_estimacion);
      setSuccessMsg(`Borrador de Estimación N.º ${est.numero_estimacion} eliminado.`);
      await loadEstimaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo eliminar el borrador.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDecision = async ({
    firma,
    motivo,
  }: {
    firma?: string;
    motivo?: string;
  }) => {
    if (!signAction || !firma) return;
    const { item, type } = signAction;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(item.id_estimacion);

    try {
      if (type === 'APROBAR_SUP' || type === 'RECHAZAR_SUP') {
        const rev = await estimacionesService.dictaminarEstimacion(item.id_estimacion, {
          estatus_dictamen: type === 'APROBAR_SUP' ? 'APROBADA' : 'RECHAZADA',
          firma_electronica_supervisor: firma,
          observaciones_rechazo: type === 'RECHAZAR_SUP' ? motivo ?? null : null,
        });
        setSuccessMsg(
          type === 'APROBAR_SUP'
            ? `Estimación N.º ${item.numero_estimacion} aprobada por Supervisión.${
                rev.advertencia_calidad ? ` ${rev.advertencia_calidad}` : ''
              }`
            : `Estimación N.º ${item.numero_estimacion} rechazada. Se habilitó la subsanación al Superintendente.`
        );
      } else {
        await estimacionesService.autorizarPago(item.id_estimacion, {
          firma_electronica_residente: firma,
        });
        setSuccessMsg(
          `Estimación N.º ${item.numero_estimacion} autorizada para pago por el Residente.`
        );
      }
      setSignAction(null);
      await Promise.all([loadEstimaciones(), refreshObraData()]);
    } catch (err) {
      setSignAction(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo registrar el dictamen o autorización.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitCfdi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfdiTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const uuidNorm = cfdiUuid.trim().toUpperCase();
    const montoCapturado = Number(cfdiMonto);
    const pdfFile = cfdiFiles.find((f) => f.name.toLowerCase().endsWith('.pdf'));
    const xmlFile = cfdiFiles.find((f) => f.name.toLowerCase().endsWith('.xml'));

    if (!uuidNorm || uuidNorm.length < 12) {
      setErrorMsg('Captura un folio fiscal (UUID del SAT) válido (RN-SUPT-06.1).');
      return;
    }

    if (!pdfFile || !xmlFile) {
      setErrorMsg(
        'Par fiscal obligatorio (RN-SUPT-06.1): debes adjuntar tanto el archivo .pdf como el .xml del CFDI.'
      );
      return;
    }

    if (Number.isNaN(montoCapturado) || montoCapturado <= 0) {
      setErrorMsg('Captura un monto de factura válido (> 0).');
      return;
    }

    setSubmittingCfdi(true);
    try {
      await estimacionesService.adjuntarFacturacion({
        id_estimacion: cfdiTarget.id_estimacion,
        folio_fiscal: uuidNorm,
        monto_factura: montoCapturado,
        ruta_pdf: `cfdi/est_${cfdiTarget.id_estimacion}/${pdfFile.name}`,
        ruta_xml: `cfdi/est_${cfdiTarget.id_estimacion}/${xmlFile.name}`,
      });
      setSuccessMsg(
        `CFDI (${uuidNorm}) registrado para la Estimación N.º ${cfdiTarget.numero_estimacion}.`
      );
      setCfdiTarget(null);
      setCfdiUuid('');
      setCfdiMonto('');
      setCfdiFiles([]);
      await loadEstimaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo registrar el comprobante CFDI.'
      );
    } finally {
      setSubmittingCfdi(false);
    }
  };

  const handleSubmitPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagoTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const monto = Number(pagoMonto);
    if (!pagoFolio.trim() || Number.isNaN(monto) || monto <= 0) {
      setErrorMsg('Captura el folio de pago y un monto pagado mayor a 0.');
      return;
    }

    setSubmittingPago(true);
    try {
      await estimacionesService.registrarPago({
        id_estimacion: pagoTarget.id_estimacion,
        folio_estimacion: pagoFolio.trim(),
        monto_pagado: monto,
        fecha_pago: pagoFecha,
      });
      setSuccessMsg(
        `Pago liquidado registrado para Estimación N.º ${pagoTarget.numero_estimacion} (Folio ${pagoFolio.trim()}).`
      );
      setPagoTarget(null);
      setPagoFolio('');
      setPagoMonto('');
      await Promise.all([loadEstimaciones(), refreshObraData()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo registrar el pago de la estimación.'
      );
    } finally {
      setSubmittingPago(false);
    }
  };

  const avanceFisicoVigente = selectedObra.avanceFisico;
  const avanceFinancieroActual =
    montoContrato > 0
      ? Number(((acumuladoEjercidoBruto / montoContrato) * 100).toFixed(2))
      : selectedObra.avanceFinanciero;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {selectedObra.contrato} · Candado Avance Financiero ≤ Avance Físico Real (
            {avanceFisicoVigente}%)
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Estimaciones de obra y facturación
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => void loadEstimaciones()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:bg-subtle text-xs text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {isSuperintendente && idObra !== null && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva estimación</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra comparativa Físico vs Financiero + Datos base del contrato */}
      <div className="bg-surface border border-line rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div>
          <p className="text-[11px] text-fg-muted">Avance físico real (tope legal)</p>
          <p className="text-xl font-semibold text-accent mt-0.5">{avanceFisicoVigente}%</p>
          <p className="text-[10px] text-fg-muted mt-0.5">
            Plazo transcurrido: {selectedObra.avanceProgramado}%
          </p>
        </div>
        <div>
          <p className="text-[11px] text-fg-muted">Avance financiero ejercido</p>
          <p className="text-xl font-semibold text-fg mt-0.5">{avanceFinancieroActual}%</p>
          <p className="text-[10px] text-fg-muted mt-0.5">
            {formatMXN(acumuladoEjercidoBruto)} de {formatMXN(montoContrato)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-fg-muted">Margen disponible para estimar</p>
          <p className="text-xl font-semibold text-ok-fg mt-0.5">
            {formatMXN(
              Math.max(0, (avanceFisicoVigente / 100) * montoContrato - acumuladoEjercidoBruto)
            )}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-fg-muted">Anticipo contractual</p>
          <p className="text-sm font-semibold text-fg mt-1">
            {formatMXN(montoAnticipo)} ({(porcentajeAnticipo * 100).toFixed(0)}%)
          </p>
          <p className="text-[10px] text-fg-muted mt-0.5 truncate">
            {selectedObra.contratista}
          </p>
        </div>
      </div>

      {/* Alertas */}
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

      {successMsg && (
        <div className="flex items-start justify-between gap-3 p-3 rounded-lg bg-ok-bg border border-ok-line text-ok-fg text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Listado real de Estimaciones */}
      {loading ? (
        <div className="bg-surface border border-line rounded-xl py-14 flex items-center justify-center gap-2 text-xs text-fg-muted">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          <span>Cargando estimaciones desde FastAPI...</span>
        </div>
      ) : estimaciones.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl py-12 text-center text-xs text-fg-muted">
          No hay estimaciones registradas para esta obra.
        </div>
      ) : (
        <div className="space-y-3">
          {estimaciones.map((est) => {
            const estadoUpper = (est.clave_estatus ?? 'BORRADOR').toUpperCase();
            const alerta = alertaByEstId.get(est.id_estimacion);
            const revisiones = revisionesByEst[est.id_estimacion] ?? [];
            const isBusy = busyId === est.id_estimacion;

            return (
              <div
                key={est.id_estimacion}
                className="bg-surface border border-line rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-fg">
                        Estimación N.º {String(est.numero_estimacion).padStart(2, '0')}
                      </span>
                      <StatusBadge status={estadoUpper} />
                      <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                        {est.clave_tipo_estimacion ?? `TIPO #${est.id_tipo_estimacion}`} · v
                        {est.version_subsanacion}
                      </span>

                      {alerta && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            alerta.nivel_alerta.toUpperCase().includes('CRIT') ||
                            alerta.dias_restantes_plazo_15 <= 0
                              ? 'bg-danger-bg text-danger-fg'
                              : 'bg-warn-bg text-warn-fg'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {alerta.mensaje}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-fg-muted">
                      Presentación: <strong>{est.fecha_presentacion}</strong> · Periodo:{' '}
                      <strong>{est.periodo_inicio}</strong> al <strong>{est.periodo_fin}</strong>
                    </p>
                    <p className="text-[11px] text-fg-muted">
                      Bruto: <strong>{formatMXN(toNumber(est.monto_bruto))}</strong> ·
                      Amortización: -{formatMXN(toNumber(est.monto_amortizacion))} · IVA 16%:{' '}
                      +{formatMXN(toNumber(est.iva))} · Ret. 0.5% SFP: -
                      {formatMXN(toNumber(est.retencion_sfp))}
                      {toNumber(est.retencion_atraso) > 0
                        ? ` · Ret. atraso: -${formatMXN(toNumber(est.retencion_atraso))}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="text-right mr-1">
                      <p className="text-[10px] text-fg-muted uppercase">Total neto</p>
                      <p className="text-base font-bold text-fg">
                        {formatMXN(toNumber(est.monto_neto))}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={loadingCaratulaId === est.id_estimacion}
                      onClick={() => void handleOpenCaratula(est)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong hover:border-brand text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
                    >
                      {loadingCaratulaId === est.id_estimacion ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      <span>Carátula</span>
                    </button>

                    {isSuperintendente &&
                      (estadoUpper === 'BORRADOR' || estadoUpper === 'RECHAZADA') && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleOpenCorrectModal(est)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line-strong text-xs cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{estadoUpper === 'RECHAZADA' ? 'Subsanar' : 'Editar'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleEnviarRevision(est)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Enviar a revisión</span>
                          </button>
                        </>
                      )}

                    {isSuperintendente && estadoUpper === 'BORRADOR' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteBorrador(est)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-danger-line text-danger-fg hover:bg-danger-bg text-xs cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    )}

                    {isSupervisor && estadoUpper === 'EN_REVISION' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setSignAction({ item: est, type: 'RECHAZAR_SUP' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-danger-line text-danger-fg hover:bg-danger-bg text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rechazar</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setSignAction({ item: est, type: 'APROBAR_SUP' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Aprobar</span>
                        </button>
                      </div>
                    )}

                    {isResidente && estadoUpper === 'APROBADA' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setSignAction({ item: est, type: 'AUTORIZAR_RES' })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Autorizar pago</span>
                      </button>
                    )}

                    {isSuperintendente && estadoUpper === 'AUTORIZADA_PAGO' && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setCfdiTarget(est);
                          setCfdiMonto(toNumber(est.monto_neto).toFixed(2));
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Adjuntar CFDI</span>
                      </button>
                    )}

                    {(isResidente || isAdmin) && estadoUpper === 'AUTORIZADA_PAGO' && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setPagoTarget(est);
                          setPagoFolio(`PAGO-EST-${est.numero_estimacion}`);
                          setPagoMonto(toNumber(est.monto_neto).toFixed(2));
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>Registrar pago</span>
                      </button>
                    )}
                  </div>
                </div>

                {revisiones.length > 0 && (
                  <div className="pt-3 border-t border-line space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase text-fg-muted">
                      Historial de revisiones (inmutable)
                    </p>
                    {revisiones.map((rev) => (
                      <div
                        key={rev.id_revision}
                        className="text-[11px] flex flex-wrap items-center gap-2 text-fg-soft"
                      >
                        <span className="font-semibold">v{rev.version_revisada}</span>
                        <span
                          className={
                            (rev.clave_estatus_revision ?? '').toUpperCase() === 'APROBADA'
                              ? 'text-ok-fg font-semibold'
                              : (rev.clave_estatus_revision ?? '').toUpperCase() === 'RECHAZADA'
                                ? 'text-danger-fg font-semibold'
                                : 'text-accent font-semibold'
                          }
                        >
                          {rev.clave_estatus_revision ?? `Estatus #${rev.id_estatus_revision}`}
                        </span>
                        <span className="text-fg-muted">
                          · Recepción: {rev.fecha_recepcion} · Supervisor #{rev.id_supervisor}
                        </span>
                        {rev.observaciones_rechazo && <span>· {rev.observaciones_rechazo}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL 1: CREAR / CORREGIR ESTIMACIÓN */}
      {showFormModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingForm && setShowFormModal(false)}
        >
          <form
            onSubmit={(e) => void handleSubmitForm(e, true)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-5xl w-full p-5 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-accent shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    {editingEst
                      ? `Corregir / Subsanar Estimación N.º ${editingEst.numero_estimacion}`
                      : `Nueva Estimación N.º ${formState.numeroEstimacion}`}
                  </h3>
                  <p className="text-[11px] text-fg-muted">
                    Captura la cantidad estimada por concepto; el backend validará y consolidará
                    la carátula oficial.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                disabled={submittingForm}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Columna 1 */}
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                  1. Datos de la Estimación
                </p>

                {!editingEst && (
                  <>
                    <div>
                      <label className="block text-[10px] text-fg-muted mb-1">
                        Tipo de estimación *
                      </label>
                      <select
                        value={formState.idTipoEstimacion}
                        onChange={(e) =>
                          setFormState({ ...formState, idTipoEstimacion: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface cursor-pointer"
                      >
                        {tiposEstimacion.map((t) => (
                          <option key={t.id_tipo_estimacion} value={t.id_tipo_estimacion}>
                            {t.clave} · {t.nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-fg-muted mb-1">
                        Número de estimación *
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={formState.numeroEstimacion}
                        onKeyDown={blockNegativeKey}
                        onChange={(e) =>
                          setFormState({ ...formState, numeroEstimacion: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-fg-muted mb-1">
                          Periodo inicio *
                        </label>
                        <input
                          type="date"
                          value={formState.periodoInicio}
                          onChange={(e) =>
                            setFormState({ ...formState, periodoInicio: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-fg-muted mb-1">
                          Periodo fin *
                        </label>
                        <input
                          type="date"
                          value={formState.periodoFin}
                          onChange={(e) =>
                            setFormState({ ...formState, periodoFin: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface"
                        />
                      </div>
                    </div>
                  </>
                )}

                {editingEst && (
                  <div className="text-[11px] space-y-1">
                    <p>
                      <span className="text-fg-muted">Periodo:</span> {editingEst.periodo_inicio} →{' '}
                      {editingEst.periodo_fin}
                    </p>
                    <p>
                      <span className="text-fg-muted">Versión:</span> v
                      {editingEst.version_subsanacion}
                    </p>
                  </div>
                )}
              </div>

              {/* Columna 2 */}
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                  2. Importes y Amortización
                </p>
                <div className="flex justify-between text-[11px]">
                  <span className="text-fg-muted">Importe estimado (bruto):</span>
                  <strong className="text-accent">{formatMXN(importeBrutoEnVivo)}</strong>
                </div>
                <div>
                  <label className="block text-[10px] text-fg-muted mb-1">
                    Amortización de anticipo (MXN, vacío = proporcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder={String(amortizacionEnVivo)}
                    value={formState.montoAmortizacion}
                    onKeyDown={blockNegativeKey}
                    onChange={(e) =>
                      setFormState({ ...formState, montoAmortizacion: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface text-right"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-fg-muted mb-1">
                    Retención por atraso (MXN, ≥ 0)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={formState.retencionAtraso}
                    onKeyDown={blockNegativeKey}
                    onChange={(e) =>
                      setFormState({ ...formState, retencionAtraso: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface text-right"
                  />
                </div>
              </div>

              {/* Columna 3 */}
              <div className="p-4 rounded-xl bg-canvas border border-line flex flex-col justify-between gap-3">
                <div className="space-y-1.5 text-[11px]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                    3. Impuestos y Retenciones (Vista previa)
                  </p>
                  <div className="flex justify-between">
                    <span className="text-fg-muted">Subtotal (Bruto − Amort.):</span>
                    <span>{formatMXN(subtotalTrasAmort)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-fg-muted">IVA 16%:</span>
                    <span>+{formatMXN(ivaEnVivo)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-fg-muted">Retención 0.5% SFP:</span>
                    <span className="text-danger-fg">-{formatMXN(retencionSfpEnVivo)}</span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-info-bg border border-brand/30">
                  <p className="text-[10px] font-semibold uppercase text-fg-muted">
                    Total neto estimado
                  </p>
                  <p className="text-xl font-bold text-accent mt-0.5">
                    {formatMXN(montoNetoEnVivo)}
                  </p>
                </div>
              </div>
            </div>

            {/* Tabla de conceptos reales de la obra */}
            <div className="border border-line rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-180 text-xs">
                  <thead>
                    <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                      <th className="py-2.5 px-3">Concepto</th>
                      <th className="py-2.5 px-2 text-right">Contratado (+Adic.)</th>
                      <th className="py-2.5 px-2 text-right text-accent">Cantidad Estimada</th>
                      <th className="py-2.5 px-2 text-right">P.U.</th>
                      <th className="py-2.5 px-3 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {selectedConceptos.map((c) => {
                      const qty = Number(capturaPorConcepto[c.id_obra_concepto] || 0);
                      const imp = Number.isNaN(qty) || qty < 0 ? 0 : qty * c.precioUnitario;
                      return (
                        <tr key={c.id_obra_concepto}>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-accent mr-1.5">{c.clave}</span>
                            <span className="text-fg">{c.descripcion}</span>
                            <span className="ml-1 text-[10px] text-fg-muted">({c.unidad})</span>
                          </td>
                          <td className="py-2.5 px-2 text-right text-fg-muted">
                            {(
                              c.cantidadPresupuestada + c.cantidadAdicionalAutorizada
                            ).toLocaleString('es-MX')}
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              placeholder="0"
                              value={capturaPorConcepto[c.id_obra_concepto] ?? ''}
                              onKeyDown={blockNegativeKey}
                              onChange={(e) =>
                                setCapturaPorConcepto((prev) => ({
                                  ...prev,
                                  [c.id_obra_concepto]: e.target.value,
                                }))
                              }
                              className="w-24 px-2 py-1 rounded-md border border-line-strong text-right bg-canvas"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-right whitespace-nowrap">
                            {formatMXN(c.precioUnitario)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                            {formatMXN(imp)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-line">
              <button
                type="button"
                disabled={submittingForm}
                onClick={() => setShowFormModal(false)}
                className="px-3.5 py-2 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submittingForm}
                onClick={(e) => void handleSubmitForm(e, false)}
                className="px-3.5 py-2 text-xs rounded-lg border border-line-strong text-fg-soft hover:bg-subtle font-medium cursor-pointer disabled:opacity-50"
              >
                Guardar borrador
              </button>
              <button
                type="submit"
                disabled={submittingForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingForm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Guardar y enviar a revisión</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: CARÁTULA REAL (`GET /estimaciones/{id_estimacion}/caratula`) */}
      {caratulaTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setCaratulaTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-4xl w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-fg">
                    Carátula Oficial · Estimación N.º{' '}
                    {String(caratulaTarget.caratula.numero_estimacion).padStart(2, '0')}
                  </h3>
                  <StatusBadge status={caratulaTarget.estimacion.clave_estatus ?? 'BORRADOR'} />
                </div>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Contrato {caratulaTarget.caratula.numero_contrato ?? 'N/D'} ·{' '}
                  {caratulaTarget.caratula.razon_social_contratista ?? 'N/D'} (RFC:{' '}
                  {caratulaTarget.caratula.rfc_contratista ?? 'N/D'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCaratulaTarget(null)}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
                aria-label="Cerrar carátula"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
              <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                <p className="font-semibold text-accent uppercase text-[10px]">Generales</p>
                <p>
                  <span className="text-fg-muted">Fianza anticipo:</span>{' '}
                  <strong className="font-mono">
                    {caratulaTarget.caratula.numero_fianza_anticipo ?? 'N/D'}
                  </strong>
                </p>
                <p>
                  <span className="text-fg-muted">Presentación:</span>{' '}
                  <strong>{caratulaTarget.caratula.fecha_presentacion}</strong>
                </p>
                <p>
                  <span className="text-fg-muted">Tipo:</span>{' '}
                  <strong>{caratulaTarget.caratula.tipo_estimacion}</strong>
                </p>
                <p>
                  <span className="text-fg-muted">Monto contrato:</span>{' '}
                  <strong>{formatMXN(toNumber(caratulaTarget.caratula.monto_contrato))}</strong>
                </p>
                <p>
                  <span className="text-fg-muted">Monto anticipo:</span>{' '}
                  <strong>{formatMXN(toNumber(caratulaTarget.caratula.monto_anticipo))}</strong>
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                <p className="font-semibold text-accent uppercase text-[10px]">
                  Avance y Amortización
                </p>
                <p>
                  <span className="text-fg-muted">Importe estimado:</span>{' '}
                  <strong>
                    {formatMXN(toNumber(caratulaTarget.caratula.importe_estimado))}
                  </strong>
                </p>
                <p>
                  <span className="text-fg-muted">Acumulado anterior:</span>{' '}
                  {formatMXN(toNumber(caratulaTarget.caratula.acumulado_anterior))}
                </p>
                <p>
                  <span className="text-fg-muted">Acumulado actual:</span>{' '}
                  <strong>
                    {formatMXN(toNumber(caratulaTarget.caratula.acumulado_actual))}
                  </strong>
                </p>
                <p>
                  <span className="text-fg-muted">Saldo por estimar:</span>{' '}
                  <strong className="text-ok-fg">
                    {formatMXN(toNumber(caratulaTarget.caratula.saldo_por_estimar))}
                  </strong>
                </p>
                <p>
                  <span className="text-fg-muted">Amort. actual / Saldo:</span>{' '}
                  {formatMXN(toNumber(caratulaTarget.caratula.amortizacion_actual))} /{' '}
                  {formatMXN(toNumber(caratulaTarget.caratula.saldo_por_amortizar))}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5">
                <p className="font-semibold text-accent uppercase text-[10px]">
                  Impuestos y Total
                </p>
                <p>
                  <span className="text-fg-muted">IVA (16%):</span> +
                  {formatMXN(toNumber(caratulaTarget.caratula.iva))}
                </p>
                <p>
                  <span className="text-fg-muted">Retención atraso:</span> -
                  {formatMXN(toNumber(caratulaTarget.caratula.retencion_atraso))}
                </p>
                <p>
                  <span className="text-fg-muted">Retención 0.5% SFP:</span> -
                  {formatMXN(toNumber(caratulaTarget.caratula.retencion_sfp))}
                </p>
                <div className="pt-2 mt-2 border-t border-line">
                  <span className="text-fg-muted block text-[10px] uppercase">Total neto</span>
                  <span className="text-base font-bold text-accent">
                    {formatMXN(toNumber(caratulaTarget.caratula.total_neto))}
                  </span>
                </div>
              </div>
            </div>

            <div className="border border-line rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-170 text-xs">
                  <thead>
                    <tr className="bg-canvas text-[10px] uppercase text-fg-muted border-b border-line">
                      <th className="py-2 px-3">Concepto</th>
                      <th className="py-2 px-2 text-right">Ac. Ant.</th>
                      <th className="py-2 px-2 text-right">Estimación</th>
                      <th className="py-2 px-2 text-right">Ac. Actual</th>
                      <th className="py-2 px-2 text-right">Saldo</th>
                      <th className="py-2 px-2 text-right">P.U.</th>
                      <th className="py-2 px-3 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {caratulaTarget.caratula.detalles.map((d) => (
                      <tr key={d.id_obra_concepto}>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-accent mr-1.5">
                            {d.clave_concepto}
                          </span>
                          <span>{d.descripcion}</span>
                          <span className="ml-1 text-[10px] text-fg-muted">({d.unidad})</span>
                        </td>
                        <td className="py-2.5 px-2 text-right text-fg-muted">
                          {toNumber(d.acumulado_anterior).toLocaleString('es-MX')}
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-accent">
                          {toNumber(d.cantidad_estimada).toLocaleString('es-MX')}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {toNumber(d.acumulado_actual).toLocaleString('es-MX')}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {toNumber(d.saldo).toLocaleString('es-MX')}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {formatMXN(toNumber(d.precio_unitario))}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {formatMXN(toNumber(d.importe))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: FACTURACIÓN CFDI (`POST /estimaciones/facturacion`) */}
      {cfdiTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !submittingCfdi && setCfdiTarget(null)}
        >
          <form
            onSubmit={(e) => void handleSubmitCfdi(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 space-y-3.5 shadow-xl"
          >
            <h3 className="text-sm font-semibold text-fg">
              Facturación · Estimación N.º {cfdiTarget.numero_estimacion} (RF-SUPT-06)
            </h3>
            <p className="text-[11px] text-fg-muted">
              Adjunta el par fiscal obligatorio (PDF + XML) y captura el UUID irrepetible del SAT.
              Total neto autorizado: <strong>{formatMXN(toNumber(cfdiTarget.monto_neto))}</strong>.
            </p>

            <input
              type="text"
              placeholder="Folio fiscal UUID del SAT"
              value={cfdiUuid}
              onChange={(e) => setCfdiUuid(e.target.value)}
              disabled={submittingCfdi}
              className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-canvas font-mono"
            />

            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="Monto total de factura (MXN)"
              value={cfdiMonto}
              onKeyDown={blockNegativeKey}
              onChange={(e) => setCfdiMonto(e.target.value)}
              disabled={submittingCfdi}
              className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-canvas"
            />

            <FileDropzone
              files={cfdiFiles}
              onChange={setCfdiFiles}
              maxFiles={2}
              minFiles={2}
              accept=".pdf,.xml"
              helperText="Obligatorio cargar 1 archivo .PDF y 1 archivo .XML (máx. 10 MB cada uno)"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={submittingCfdi}
                onClick={() => setCfdiTarget(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingCfdi}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-lg bg-ok-solid text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingCfdi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Validar y registrar CFDI</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: REGISTRAR PAGO (`POST /estimaciones/pagos`) */}
      {pagoTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !submittingPago && setPagoTarget(null)}
        >
          <form
            onSubmit={(e) => void handleSubmitPago(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 space-y-3.5 shadow-xl text-xs"
          >
            <h3 className="text-sm font-semibold text-fg">
              Registrar pago liquidado · Estimación N.º {pagoTarget.numero_estimacion}
            </h3>

            <div className="space-y-1">
              <label className="text-[11px] text-fg-soft">Folio de pago / estimación *</label>
              <input
                type="text"
                value={pagoFolio}
                onChange={(e) => setPagoFolio(e.target.value)}
                disabled={submittingPago}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-fg-soft">Monto pagado (MXN) *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={pagoMonto}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => setPagoMonto(e.target.value)}
                  disabled={submittingPago}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-fg-soft">Fecha de pago *</label>
                <input
                  type="date"
                  value={pagoFecha}
                  onChange={(e) => setPagoFecha(e.target.value)}
                  disabled={submittingPago}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={submittingPago}
                onClick={() => setPagoTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingPago}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingPago && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar liquidación</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de firma electrónica para dictámenes y autorizaciones */}
      <ConfirmActionModal
        open={signAction !== null}
        title={
          signAction?.type === 'APROBAR_SUP'
            ? `Aprobar Estimación N.º ${signAction.item.numero_estimacion}`
            : signAction?.type === 'RECHAZAR_SUP'
              ? `Rechazar Estimación N.º ${signAction.item.numero_estimacion}`
              : `Autorizar pago · Estimación N.º ${signAction?.item.numero_estimacion}`
        }
        description={
          signAction?.type === 'RECHAZAR_SUP'
            ? 'El rechazo quedará registrado de forma inmutable y habilitará al Superintendente para cargar una versión corregida.'
            : `Total neto a pagar: ${formatMXN(
                toNumber(signAction?.item.monto_neto, 0)
              )}. Se validará tu firma electrónica en FastAPI (RNF-SEG-04).`
        }
        confirmLabel={
          signAction?.type === 'RECHAZAR_SUP'
            ? 'Firmar rechazo'
            : signAction?.type === 'APROBAR_SUP'
              ? 'Firmar aprobación'
              : 'Firmar autorización'
        }
        tone={signAction?.type === 'RECHAZAR_SUP' ? 'danger' : 'brand'}
        requireSignature
        requireReason={signAction?.type === 'RECHAZAR_SUP'}
        reasonLabel="Motivo técnico detallado del rechazo (obligatorio)"
        onCancel={() => setSignAction(null)}
        onConfirm={(payload) => void handleConfirmDecision(payload)}
      />
    </div>
  );
};
