import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  ShieldAlert,
  CheckCircle2,
  Clock,
  FileUp,
  RotateCcw,
  ShieldCheck,
  XCircle,
  Eye,
  Calculator,
  X,
  Search,
  Trash2,
  FileSpreadsheet,
  Send,
  Pencil,
  Banknote,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Receipt,
  Download,
  FolderOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { exportarEstimacionExcel } from '../utils/excelExport';
import { StatusBadge, type BadgeVariant } from '../components/common/StatusBadge';
import { FileDropzone } from '../components/common/FileDropzone';
import { SatFirmaModal, type SatFirmaPayload } from '../components/common/SatFirmaModal';
import { EstimacionDetalleModal } from '../components/obra/EstimacionDetalleModal';
import { useToast } from '../components/common/ToastProvider';
import {
  estimacionesService,
  type BackendAlertaPlazoRevision,
  type BackendEstimacion,
  type BackendFacturacionEstimacion,
} from '../services/estimaciones.service';
import {
  obrasService,
  type BackendConceptoObra,
} from '../services/obras.service';
import {
  adminService,
  type BackendTipoEstimacion,
} from '../services/admin.service';

const TASA_IVA = 0.16;
const TASA_RETENCION_SFP = 0.005; // 0.5% vigilancia SFP (empatado con backend)
const DEFAULT_AMORTIZACION_PCT = 10;

const formatMXN = (n: number | string | null | undefined) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(Number(n ?? 0));

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const trimmed = iso.trim();

  // Fecha pura (YYYY-MM-DD) o medianoche (00:00:00): evitar desfase de zona horaria (-06:00 -> día anterior 6:00 p.m.)
  const dateOnlyOrMidnight =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      trimmed
    );
  if (dateOnlyOrMidnight) {
    const [, y, m, d] = dateOnlyOrMidnight;
    const localDate = new Date(Number(y), Number(m) - 1, Number(d));
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('es-MX', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      });
    }
  }

  // Fecha y hora sin zona horaria explícita: interpretar como hora local
  const naiveDateTime = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const d =
    naiveDateTime && !hasExplicitTz
      ? new Date(
          Number(naiveDateTime[1]),
          Number(naiveDateTime[2]) - 1,
          Number(naiveDateTime[3]),
          Number(naiveDateTime[4]),
          Number(naiveDateTime[5]),
          Number(naiveDateTime[6] ?? 0)
        )
      : new Date(trimmed);

  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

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

type FirmaActionIntent =
  | { kind: 'DICTAMINAR'; est: BackendEstimacion; decision: 'APROBADA' | 'RECHAZADA' }
  | { kind: 'AUTORIZAR_PAGO'; est: BackendEstimacion };

interface EstimacionesPageProps {
  onNavigateSection?: (section: string) => void;
}

export const EstimacionesPage: React.FC<EstimacionesPageProps> = ({
  onNavigateSection,
}) => {
  const { user } = useAuth();
  const { selectedObra, hasSelectedObra, selectedContrato } = useObra();
  const { notifySuccess, notifyError } = useToast();

  const idObraNum = useMemo(() => {
    const id = selectedObra.idObra ?? Number(selectedObra.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [selectedObra.id, selectedObra.idObra]);

  const isSuperintendente = user?.rol === 'SUPERINTENDENTE';
  const isSupervisor = user?.rol === 'SUPERVISOR';
  const isResidente = user?.rol === 'RESIDENTE';
  const isAdmin = user?.rol === 'ADMINISTRADOR';
  const isDirectivo = user?.rol === 'DIRECTIVO';
  const canRegisterManualPayment = isResidente || isAdmin;
  const canSeeAlertasPlazo = isSupervisor || isResidente || isDirectivo || isAdmin;

  // Datos desde FastAPI
  const [estimaciones, setEstimaciones] = useState<BackendEstimacion[]>([]);
  const [tiposEstimacion, setTiposEstimacion] = useState<BackendTipoEstimacion[]>([]);
  const [conceptosObra, setConceptosObra] = useState<BackendConceptoObra[]>([]);
  const [alertasPlazo, setAlertasPlazo] = useState<BackendAlertaPlazoRevision[]>([]);
  const [facturasByEstId, setFacturasByEstId] = useState<
    Record<number, BackendFacturacionEstimacion>
  >({});

  const [tipoFilterId, setTipoFilterId] = useState<number | 'TODOS'>('TODOS');
  const [loading, setLoading] = useState(true);
  const [busyEstId, setBusyEstId] = useState<number | null>(null);
  const [downloadingCfdiKey, setDownloadingCfdiKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modales
  const [detailTargetId, setDetailTargetId] = useState<number | null>(null);
  const [firmaIntent, setFirmaIntent] = useState<FirmaActionIntent | null>(null);

  // Modal Crear / Corregir Borrador o Rechazada (RF-SUPT-03 / RF-SUPT-07 / RNF-USA-01)
  const [showEditorModal, setShowEditorModal] = useState(false);
  const [editingEst, setEditingEst] = useState<BackendEstimacion | null>(null);
  const [savingEditor, setSavingEditor] = useState(false);
  const [editorForm, setEditorForm] = useState({
    id_tipo_estimacion: '',
    periodo_inicio: '',
    periodo_fin: '',
    retencion_atraso: '0',
  });
  const [amortizacionManual, setAmortizacionManual] = useState<string | null>(null);
  const [conceptSearch, setConceptSearch] = useState('');
  const [selectedConceptIds, setSelectedConceptIds] = useState<number[]>([]);
  const [cantidadesDraft, setCantidadesDraft] = useState<Record<number, string>>({});
  const [editorFieldErrors, setEditorFieldErrors] = useState<Record<string, string>>({});

  // Modal Facturación CFDI (.pdf + .xml + UUID + monto) (RF-SUPT-05)
  const [cfdiTarget, setCfdiTarget] = useState<BackendEstimacion | null>(null);
  const [cfdiUuid, setCfdiUuid] = useState('');
  const [cfdiMonto, setCfdiMonto] = useState('');
  const [cfdiPdfFiles, setCfdiPdfFiles] = useState<File[]>([]);
  const [cfdiXmlFiles, setCfdiXmlFiles] = useState<File[]>([]);
  const [uploadingCfdi, setUploadingCfdi] = useState(false);
  const [cfdiError, setCfdiError] = useState<string | null>(null);
  const [cfdiFieldErrors, setCfdiFieldErrors] = useState<Record<string, string>>({});

  // Modal Registro Manual de Pago (RF-RES-06)
  const [pagoTarget, setPagoTarget] = useState<BackendEstimacion | null>(null);
  const [pagoFecha, setPagoFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [pagoMonto, setPagoMonto] = useState('');
  const [pagoReferencia, setPagoReferencia] = useState('');
  const [savingPago, setSavingPago] = useState(false);
  const [pagoError, setPagoError] = useState<string | null>(null);
  const [pagoFieldErrors, setPagoFieldErrors] = useState<Record<string, string>>({});

  const fetchFacturasParaAutorizadas = useCallback(async (list: BackendEstimacion[]) => {
    const candidates = list.filter(
      (e) =>
        e.clave_estatus === 'AUTORIZADA_PAGO' ||
        e.clave_estatus === 'LIQUIDADA'
    );
    if (candidates.length === 0) {
      setFacturasByEstId({});
      return;
    }

    const entries = await Promise.all(
      candidates.map(async (e) => {
        try {
          const f = await estimacionesService.getFacturacion(e.id_estimacion);
          return [e.id_estimacion, f] as const;
        } catch {
          return null;
        }
      })
    );

    const map: Record<number, BackendFacturacionEstimacion> = {};
    for (const entry of entries) {
      if (entry) map[entry[0]] = entry[1];
    }
    setFacturasByEstId(map);
  }, []);

  const loadEstimacionesData = useCallback(async () => {
    if (!idObraNum) {
      setEstimaciones([]);
      setConceptosObra([]);
      setAlertasPlazo([]);
      setFacturasByEstId({});
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [estList, tiposList, concList, alertasList] = await Promise.all([
        estimacionesService.listByObra(
          idObraNum,
          tipoFilterId === 'TODOS' ? undefined : tipoFilterId
        ),
        adminService.listTiposEstimacion().catch(() => [] as BackendTipoEstimacion[]),
        obrasService.listConceptosObra(idObraNum).catch(() => [] as BackendConceptoObra[]),
        canSeeAlertasPlazo
          ? estimacionesService
              .listAlertasPlazo(idObraNum)
              .catch(() => [] as BackendAlertaPlazoRevision[])
          : Promise.resolve([] as BackendAlertaPlazoRevision[]),
      ]);

      setEstimaciones(estList);
      setTiposEstimacion(tiposList);
      setConceptosObra(concList);
      setAlertasPlazo(alertasList);
      await fetchFacturasParaAutorizadas(estList);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el módulo de estimaciones desde el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [idObraNum, tipoFilterId, canSeeAlertasPlazo, fetchFacturasParaAutorizadas]);

  useEffect(() => {
    let cancelled = false;

    if (!idObraNum) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setEstimaciones([]);
          setConceptosObra([]);
          setAlertasPlazo([]);
          setFacturasByEstId({});
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const fetchInitial = async () => {
      try {
        const [estList, tiposList, concList, alertasList] = await Promise.all([
          estimacionesService.listByObra(
            idObraNum,
            tipoFilterId === 'TODOS' ? undefined : tipoFilterId
          ),
          adminService.listTiposEstimacion().catch(() => [] as BackendTipoEstimacion[]),
          obrasService.listConceptosObra(idObraNum).catch(() => [] as BackendConceptoObra[]),
          canSeeAlertasPlazo
            ? estimacionesService
                .listAlertasPlazo(idObraNum)
                .catch(() => [] as BackendAlertaPlazoRevision[])
            : Promise.resolve([] as BackendAlertaPlazoRevision[]),
        ]);

        if (cancelled) return;
        setEstimaciones(estList);
        setTiposEstimacion(tiposList);
        setConceptosObra(concList);
        setAlertasPlazo(alertasList);
        setErrorMsg(null);
        await fetchFacturasParaAutorizadas(estList);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el módulo de estimaciones desde el servidor.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [idObraNum, tipoFilterId, canSeeAlertasPlazo, fetchFacturasParaAutorizadas]);

  const tiposById = useMemo(() => {
    const map: Record<number, BackendTipoEstimacion> = {};
    for (const t of tiposEstimacion) map[t.id_tipo_estimacion] = t;
    return map;
  }, [tiposEstimacion]);

  const conceptosById = useMemo(() => {
    const map: Record<number, BackendConceptoObra> = {};
    for (const c of conceptosObra) map[c.id_obra_concepto] = c;
    return map;
  }, [conceptosObra]);

  // Siguiente consecutivo independiente por tipo de estimación (1..n)
  const siguienteNumeroParaTipo = useMemo(() => {
    const selectedTipoNum = Number(editorForm.id_tipo_estimacion);
    if (!Number.isInteger(selectedTipoNum) || selectedTipoNum <= 0) return 1;
    const sameType = estimaciones.filter((e) => e.id_tipo_estimacion === selectedTipoNum);
    return Math.max(0, ...sameType.map((e) => e.numero_estimacion)) + 1;
  }, [estimaciones, editorForm.id_tipo_estimacion]);

  // Cálculo financiero en vivo del modal de creación/edición
  const editorPreview = useMemo(() => {
    let importeBruto = 0;
    for (const idConc of selectedConceptIds) {
      const c = conceptosById[idConc];
      const qty = Math.max(0, Number(cantidadesDraft[idConc] ?? 0) || 0);
      if (c && qty > 0) {
        importeBruto += qty * Number(c.precio_unitario ?? 0);
      }
    }

    const defaultPct =
      selectedContrato?.anticipos_por_ejercicio?.[0]?.porcentaje_amortizacion ??
      DEFAULT_AMORTIZACION_PCT;
    const amortSugerida = Number(((importeBruto * defaultPct) / 100).toFixed(2));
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
      defaultPct,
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
    selectedContrato,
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

  const openCreateBorradorModal = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingEst(null);
    const today = new Date().toISOString().slice(0, 10);
    const defaultTipo =
      tipoFilterId !== 'TODOS'
        ? String(tipoFilterId)
        : tiposEstimacion[0]
        ? String(tiposEstimacion[0].id_tipo_estimacion)
        : '';

    setEditorForm({
      id_tipo_estimacion: defaultTipo,
      periodo_inicio: today,
      periodo_fin: today,
      retencion_atraso: '0',
    });
    setAmortizacionManual(null);
    setConceptSearch('');
    setSelectedConceptIds([]);
    setCantidadesDraft({});
    setShowEditorModal(true);
  };

  const openEditOrSubsanarModal = async (est: BackendEstimacion) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyEstId(est.id_estimacion);
    try {
      const detalle = await estimacionesService.getDetalle(est.id_estimacion);
      setEditingEst(est);
      setEditorForm({
        id_tipo_estimacion: String(est.id_tipo_estimacion),
        periodo_inicio: est.periodo_inicio,
        periodo_fin: est.periodo_fin,
        retencion_atraso: String(est.retencion_atraso ?? 0),
      });
      setAmortizacionManual(String(est.monto_amortizacion ?? 0));
      setConceptSearch('');
      const ids = detalle.detalles.map((d) => d.id_obra_concepto);
      const qtyMap: Record<number, string> = {};
      for (const d of detalle.detalles) {
        qtyMap[d.id_obra_concepto] = String(d.cantidad_estimada);
      }
      setSelectedConceptIds(ids);
      setCantidadesDraft(qtyMap);
      setShowEditorModal(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el detalle de la estimación para edición.'
      );
    } finally {
      setBusyEstId(null);
    }
  };

  const toggleConceptSelection = (idConcepto: number) => {
    setSelectedConceptIds((prev) =>
      prev.includes(idConcepto)
        ? prev.filter((id) => id !== idConcepto)
        : [...prev, idConcepto]
    );
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!idObraNum) {
      setErrorMsg('Selecciona una obra válida antes de guardar una estimación.');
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
    } else if (editorForm.periodo_inicio && editorForm.periodo_fin < editorForm.periodo_inicio) {
      errs.periodo_fin = 'La fecha de fin no puede ser anterior al inicio.';
    }
    const retAtrasoNum = Number(editorForm.retencion_atraso || 0);
    if (Number.isNaN(retAtrasoNum) || retAtrasoNum < 0) {
      errs.retencion_atraso = 'La retención por atraso debe ser mayor o igual a $0.00.';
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
      if (editingEst) {
        await estimacionesService.corregirEstimacion(editingEst.id_estimacion, {
          periodo_inicio: editorForm.periodo_inicio,
          periodo_fin: editorForm.periodo_fin,
          monto_amortizacion: editorPreview.amortActiva,
          retencion_atraso: editorPreview.retAtraso,
          detalles: detallesPayload,
        });
        const msg = `Estimación #${editingEst.numero_estimacion} actualizada correctamente (lista para envío a revisión).`;
        setSuccessMsg(msg);
        notifySuccess(opName, msg);
      } else {
        const created = await estimacionesService.createBorrador({
          id_obra: idObraNum,
          id_tipo_estimacion: Number(editorForm.id_tipo_estimacion),
          numero_estimacion: siguienteNumeroParaTipo,
          periodo_inicio: editorForm.periodo_inicio,
          periodo_fin: editorForm.periodo_fin,
          monto_amortizacion: editorPreview.amortActiva,
          retencion_atraso: editorPreview.retAtraso,
          detalles: detallesPayload,
        });
        const msg = `Borrador de Estimación #${created.numero_estimacion} guardado correctamente.`;
        setSuccessMsg(msg);
        notifySuccess(opName, msg);
      }

      setShowEditorModal(false);
      setEditingEst(null);
      await loadEstimacionesData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la estimación en el servidor.';
      setErrorMsg(msg);
      notifyError(opName, msg);
    } finally {
      setSavingEditor(false);
    }
  };

  const handleDeleteBorrador = async (est: BackendEstimacion) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyEstId(est.id_estimacion);
    try {
      await estimacionesService.deleteBorrador(est.id_estimacion);
      const msg = `Borrador de Estimación #${est.numero_estimacion} eliminado correctamente.`;
      setSuccessMsg(msg);
      notifySuccess('Eliminar borrador', msg);
      await loadEstimacionesData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo eliminar el borrador.';
      setErrorMsg(msg);
      notifyError('Eliminar borrador', msg);
    } finally {
      setBusyEstId(null);
    }
  };

  const handleEnviarRevision = async (est: BackendEstimacion) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyEstId(est.id_estimacion);
    try {
      await estimacionesService.enviarRevision(est.id_estimacion);
      const msg = `Estimación #${est.numero_estimacion} enviada a EN_REVISION para dictamen de Supervisión.`;
      setSuccessMsg(msg);
      notifySuccess('Enviar estimación a revisión', msg);
      await loadEstimacionesData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo enviar la estimación a revisión.';
      setErrorMsg(msg);
      notifyError('Enviar estimación a revisión', msg);
    } finally {
      setBusyEstId(null);
    }
  };

  const handleConfirmSatFirma = async (payload: SatFirmaPayload) => {
    if (!firmaIntent) return;

    if (firmaIntent.kind === 'DICTAMINAR') {
      const { est, decision } = firmaIntent;
      const rev = await estimacionesService.dictaminar(est.id_estimacion, {
        estatus_dictamen: decision,
        correo_confirmacion: payload.correo_confirmacion,
        password_confirmacion: payload.password_confirmacion,
        monto_autorizado_neto:
          decision === 'APROBADA' ? Number(est.monto_neto) : undefined,
        observaciones_rechazo:
          decision === 'RECHAZADA' ? payload.motivo : undefined,
      });

      const qualityNote =
        rev.advertencias_calidad.length > 0
          ? ` (${rev.advertencias_calidad.length} advertencia(s) de calidad registradas)`
          : '';
      const msg =
        decision === 'APROBADA'
          ? `Estimación #${est.numero_estimacion} APROBADA con firma SAT de Supervisión${qualityNote}.`
          : `Estimación #${est.numero_estimacion} RECHAZADA y devuelta a Superintendente para subsanación.`;
      setSuccessMsg(msg);
      notifySuccess(
        decision === 'APROBADA' ? 'Dictamen SAT (Aprobada)' : 'Dictamen SAT (Rechazada)',
        msg
      );
    } else if (firmaIntent.kind === 'AUTORIZAR_PAGO') {
      const { est } = firmaIntent;
      await estimacionesService.autorizarPago(est.id_estimacion, {
        correo_confirmacion: payload.correo_confirmacion,
        password_confirmacion: payload.password_confirmacion,
      });
      const msg = `Estimación #${est.numero_estimacion} marcada como AUTORIZADA_PAGO con firma SAT del Residente (pendiente CFDI y registro manual de pago).`;
      setSuccessMsg(msg);
      notifySuccess('Autorización de pago SAT', msg);
    }

    setFirmaIntent(null);
    await loadEstimacionesData();
  };

  const handleUploadCfdi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfdiTarget) return;
    setCfdiError(null);

    const monto = Number(cfdiMonto);
    const errs: Record<string, string> = {};
    if (!cfdiUuid.trim()) {
      errs.cfdiUuid = 'Captura el Folio Fiscal UUID del comprobante CFDI.';
    }
    if (!cfdiMonto || Number.isNaN(monto) || monto <= 0) {
      errs.cfdiMonto = 'El monto de la factura debe ser mayor a $0 MXN.';
    }
    if (cfdiPdfFiles.length === 0) {
      errs.cfdiPdf = 'Adjunta el archivo PDF del CFDI.';
    }
    if (cfdiXmlFiles.length === 0) {
      errs.cfdiXml = 'Adjunta el archivo XML timbrado del CFDI.';
    }
    setCfdiFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setUploadingCfdi(true);
    try {
      await estimacionesService.uploadFacturacionCfdi({
        idEstimacion: cfdiTarget.id_estimacion,
        folioFiscalUuid: cfdiUuid.trim(),
        montoFactura: monto,
        archivoPdf: cfdiPdfFiles[0],
        archivoXml: cfdiXmlFiles[0],
      });
      const msg = `Factura CFDI (${cfdiUuid.trim()}) registrada para Estimación #${cfdiTarget.numero_estimacion}. Ya puede registrarse el pago manual.`;
      setSuccessMsg(msg);
      notifySuccess('Carga de factura CFDI', msg);
      setCfdiTarget(null);
      setCfdiUuid('');
      setCfdiMonto('');
      setCfdiPdfFiles([]);
      setCfdiXmlFiles([]);
      await loadEstimacionesData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el comprobante fiscal CFDI en el servidor.';
      setCfdiError(msg);
      notifyError('Carga de factura CFDI', msg);
    } finally {
      setUploadingCfdi(false);
    }
  };

  const handleRegistrarPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagoTarget) return;
    setPagoError(null);

    const monto = Number(pagoMonto);
    const errs: Record<string, string> = {};
    if (!pagoFecha) {
      errs.pagoFecha = 'Selecciona la fecha de pago.';
    }
    if (!pagoMonto || Number.isNaN(monto) || monto <= 0) {
      errs.pagoMonto = 'El monto pagado debe ser mayor a $0 MXN.';
    }
    if (!pagoReferencia.trim()) {
      errs.pagoReferencia = 'Captura la referencia bancaria o folio de transferencia.';
    }
    setPagoFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingPago(true);
    try {
      await estimacionesService.registrarPago({
        id_estimacion: pagoTarget.id_estimacion,
        folio_estimacion: pagoReferencia.trim(),
        monto_pagado: monto,
        fecha_pago: pagoFecha,
      });
      const msg = `Pago manual registrado (${pagoReferencia.trim()}). La Estimación #${pagoTarget.numero_estimacion} pasó a LIQUIDADA.`;
      setSuccessMsg(msg);
      notifySuccess('Registrar pago manual', msg);
      setPagoTarget(null);
      setPagoReferencia('');
      setPagoMonto('');
      await loadEstimacionesData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el pago manual en el servidor.';
      setPagoError(msg);
      notifyError('Registrar pago manual', msg);
    } finally {
      setSavingPago(false);
    }
  };

  const handleExportExcel = async (est: BackendEstimacion) => {
    setBusyEstId(est.id_estimacion);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await exportarEstimacionExcel(est.id_estimacion);
      const msg = `Carátula exportada correctamente (${res.fileName}).`;
      setSuccessMsg(msg);
      notifySuccess('Exportar estimación Excel', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo exportar la estimación en formato Excel (.xlsx).';
      setErrorMsg(msg);
      notifyError('Exportar estimación Excel', msg);
    } finally {
      setBusyEstId(null);
    }
  };

  const handleDownloadCfdiFile = async (
    factura: BackendFacturacionEstimacion,
    categoria: 'FACTURA_PDF' | 'FACTURA_XML'
  ) => {
    if (!idObraNum) return;
    const key = `${categoria}-${factura.id_factura}`;
    setDownloadingCfdiKey(key);
    try {
      const { blob, fileName } = await obrasService.downloadDocumentoObra(
        idObraNum,
        categoria,
        factura.id_factura
      );
      const ext = categoria === 'FACTURA_PDF' ? 'pdf' : 'xml';
      const resolvedName = fileName || `CFDI_${factura.folio_fiscal}.${ext}`;
      triggerBlobDownload(blob, resolvedName);
      notifySuccess('Descargar comprobante CFDI', `Archivo "${resolvedName}" descargado.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el archivo CFDI desde el servidor.';
      setErrorMsg(msg);
      notifyError('Descargar comprobante CFDI', msg);
    } finally {
      setDownloadingCfdiKey(null);
    }
  };

  const globalAdvertenciasCalidad = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const est of estimaciones) {
      for (const adv of est.advertencias_calidad) {
        const clean = adv.trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          list.push(clean);
        }
      }
    }
    return list;
  }, [estimaciones]);

  // Totales del listado cargado
  const resumenTotales = useMemo(() => {
    const bruto = estimaciones.reduce((s, e) => s + Number(e.monto_bruto ?? 0), 0);
    const neto = estimaciones.reduce((s, e) => s + Number(e.monto_neto ?? 0), 0);
    const liquidadas = estimaciones
      .filter((e) => e.clave_estatus === 'LIQUIDADA')
      .reduce((s, e) => s + Number(e.monto_neto ?? 0), 0);
    return { bruto, neto, liquidadas };
  }, [estimaciones]);

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {hasSelectedObra
              ? `${selectedObra.nombre} · Contrato ${selectedContrato?.numero_contrato ?? selectedObra.contrato} · Ciclo financiero y CFDI`
              : 'Módulo de Estimaciones y Pagos'}
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Estimaciones y Control de Pagos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadEstimacionesData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {isSuperintendente && (
            <button
              type="button"
              disabled={!idObraNum}
              onClick={openCreateBorradorModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva estimación (Borrador)</span>
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas de resumen financiero */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-surface border border-line rounded-xl p-4">
          <span className="text-fg-muted block">Total Bruto Estimado</span>
          <strong className="text-lg text-fg mt-0.5 block">
            {formatMXN(resumenTotales.bruto)}
          </strong>
          <span className="text-[10px] text-fg-muted">
            {estimaciones.length} estimación(es) en filtro actual
          </span>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <span className="text-fg-muted block">Total Neto (IVA 16% · Ret. 0.5% SFP)</span>
          <strong className="text-lg text-accent mt-0.5 block">
            {formatMXN(resumenTotales.neto)}
          </strong>
          <span className="text-[10px] text-fg-muted">Importe neto consolidado</span>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <span className="text-fg-muted block">Monto Liquidado</span>
          <strong className="text-lg text-ok-fg mt-0.5 block">
            {formatMXN(resumenTotales.liquidadas)}
          </strong>
          <span className="text-[10px] text-fg-muted">Pagos manuales confirmados</span>
        </div>
      </div>

      {/* Banner global único de advertencias de pruebas de laboratorio rechazadas */}
      {globalAdvertenciasCalidad.length > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-warn-bg/70 border border-warn-line text-warn-fg flex items-start gap-2.5 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Advertencia de calidad en la obra ({globalAdvertenciasCalidad.length} observación(es)
              de laboratorio):
            </p>
            <ul className="list-disc pl-4 text-[11px] space-y-0.5">
              {globalAdvertenciasCalidad.map((adv, idx) => (
                <li key={idx}>{adv}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Alertas de plazo de 15 días (RF-SUP-06) */}
      {alertasPlazo.length > 0 && (
        <div className="space-y-2">
          {alertasPlazo.map((alerta) => {
            const isCritical = alerta.dias_transcurridos >= 15;
            return (
              <div
                key={alerta.id_revision}
                role="alert"
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  isCritical
                    ? 'bg-danger-bg border-danger-line text-danger-fg'
                    : 'bg-warn-bg border-warn-line text-warn-fg'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>Estimación #{alerta.numero_estimacion}:</strong> {alerta.mensaje}
                  </span>
                </div>
                <span className="font-mono font-semibold text-[11px]">
                  {alerta.dias_transcurridos} días transcurridos · {alerta.nivel_alerta}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Feedback */}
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
            className="underline cursor-pointer"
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
            className="underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Filtros por tipo de estimación */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setTipoFilterId('TODOS');
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
            tipoFilterId === 'TODOS'
              ? 'bg-brand text-white'
              : 'bg-surface border border-line text-fg-soft hover:border-brand'
          }`}
        >
          Todas
        </button>
        {tiposEstimacion.map((t) => (
          <button
            key={t.id_tipo_estimacion}
            type="button"
            onClick={() => {
              setLoading(true);
              setTipoFilterId(t.id_tipo_estimacion);
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              tipoFilterId === t.id_tipo_estimacion
                ? 'bg-brand text-white'
                : 'bg-surface border border-line text-fg-soft hover:border-brand'
            }`}
          >
            {t.nombre}
          </button>
        ))}
      </div>

      {/* Listado de Estimaciones */}
      {loading ? (
        <div className="bg-surface border border-line rounded-xl p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
          <Loader2 className="w-5 h-5 animate-spin text-accent" />
          <span>Consultando estimaciones de la obra...</span>
        </div>
      ) : !idObraNum ? (
        <div className="bg-surface border border-line rounded-xl p-10 text-center text-xs text-fg-muted">
          Selecciona una obra en &quot;Mis Obras&quot; para gestionar sus estimaciones.
        </div>
      ) : estimaciones.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-2 text-xs text-fg-muted">
          <Calculator className="w-7 h-7 mx-auto text-fg-muted" />
          <p className="font-semibold text-fg">Sin estimaciones registradas</p>
          <p>
            No hay estimaciones para el filtro actual.
            {isSuperintendente ? ' Crea un borrador con "Nueva estimación (Borrador)".' : ''}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {estimaciones.map((est) => {
            const statusClave = (est.clave_estatus ?? 'BORRADOR') as BadgeVariant;
            const tipoNombre =
              tiposById[est.id_tipo_estimacion]?.nombre ??
              est.clave_tipo_estimacion ??
              'Estimación';
            const factura = facturasByEstId[est.id_estimacion];
            const isBusy = busyEstId === est.id_estimacion;

            const isBorrador = statusClave === 'BORRADOR';
            const isRechazada = statusClave === 'RECHAZADA';
            const isEnRevision = statusClave === 'EN_REVISION';
            const isAprobada = statusClave === 'APROBADA';
            const isAutorizadaPago = statusClave === 'AUTORIZADA_PAGO';

            return (
              <article
                key={est.id_estimacion}
                className="bg-surface border border-line rounded-xl p-5 space-y-3.5 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-accent">
                        {tipoNombre} #{est.numero_estimacion}
                      </span>
                      <StatusBadge status={statusClave} />
                      {est.version_subsanacion > 1 && (
                        <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-mono text-fg-muted">
                          Versión {est.version_subsanacion}
                        </span>
                      )}
                      {factura && (
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-info-bg text-accent text-[10px] font-semibold">
                            <Receipt className="w-3 h-3" />
                            CFDI: {factura.folio_fiscal}
                          </span>
                          <button
                            type="button"
                            disabled={downloadingCfdiKey === `FACTURA_PDF-${factura.id_factura}`}
                            onClick={() => void handleDownloadCfdiFile(factura, 'FACTURA_PDF')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-line-strong bg-canvas hover:border-brand text-[10px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                          >
                            {downloadingCfdiKey === `FACTURA_PDF-${factura.id_factura}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingCfdiKey === `FACTURA_XML-${factura.id_factura}`}
                            onClick={() => void handleDownloadCfdiFile(factura, 'FACTURA_XML')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-line-strong bg-canvas hover:border-brand text-[10px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                          >
                            {downloadingCfdiKey === `FACTURA_XML-${factura.id_factura}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            <span>XML</span>
                          </button>
                          {onNavigateSection && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection('cierre')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium text-fg-muted hover:text-accent hover:underline cursor-pointer"
                            >
                              <FolderOpen className="w-3 h-3" />
                              <span>Ver en Documentos</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-muted">
                      <span>
                        Periodo:{' '}
                        <strong className="text-fg-soft">
                          {est.periodo_inicio} al {est.periodo_fin}
                        </strong>
                      </span>
                      <span>
                        Presentación: <strong>{est.fecha_presentacion}</strong>
                      </span>
                      <span>
                        Última modificación:{' '}
                        <strong>{formatDateTime(est.fecha_ultima_modificacion)}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Totales rápidos */}
                  <div className="text-left lg:text-right shrink-0">
                    <p className="text-[11px] text-fg-muted">
                      Bruto: <strong>{formatMXN(est.monto_bruto)}</strong> · Amort.: -
                      {formatMXN(est.monto_amortizacion)} · IVA: +{formatMXN(est.iva)} · SFP 0.5%: -
                      {formatMXN(est.retencion_sfp)}
                      {Number(est.retencion_atraso) > 0
                        ? ` · Ret. atraso: -${formatMXN(est.retencion_atraso)}`
                        : ''}
                    </p>
                    <p className="text-base font-bold text-ok-fg mt-0.5">
                      Neto: {formatMXN(est.monto_neto)}
                    </p>
                  </div>
                </div>

                {/* Motivo de rechazo visible directamente en el listado cuando estado === RECHAZADA */}
                {isRechazada && est.ultimo_motivo_rechazo && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-danger-bg/60 border border-danger-line text-danger-fg flex items-start gap-2"
                  >
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Motivo del rechazo: </span>
                      <span>{est.ultimo_motivo_rechazo}</span>
                    </div>
                  </div>
                )}

                {/* Barra de acciones por rol y estatus */}
                <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailTargetId(est.id_estimacion)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong bg-canvas hover:border-brand font-medium text-fg-soft cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver carátula y revisiones</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleExportExcel(est)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong bg-canvas hover:border-brand font-medium text-ok-fg cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                      )}
                      <span>Exportar Excel</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* SUPERINTENDENTE: Editar / Eliminar borrador / Enviar a revisión */}
                    {isSuperintendente && (isBorrador || isRechazada) && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void openEditOrSubsanarModal(est)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong hover:border-brand font-semibold text-fg-soft cursor-pointer disabled:opacity-50"
                        >
                          {isRechazada ? (
                            <RotateCcw className="w-3.5 h-3.5 text-accent" />
                          ) : (
                            <Pencil className="w-3.5 h-3.5 text-accent" />
                          )}
                          <span>{isRechazada ? 'Subsanar estimación' : 'Editar borrador'}</span>
                        </button>

                        {isBorrador && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteBorrador(est)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-danger-line text-danger-fg hover:bg-danger-bg font-medium cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar borrador</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleEnviarRevision(est)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar a revisión</span>
                        </button>
                      </>
                    )}

                    {/* SUPERVISOR: Dictamen (Aprobar / Rechazar con SatFirmaModal) */}
                    {isSupervisor && isEnRevision && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setFirmaIntent({
                              kind: 'DICTAMINAR',
                              est,
                              decision: 'RECHAZADA',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-danger-solid hover:bg-rose-700 text-white font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rechazar (SAT)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setFirmaIntent({
                              kind: 'DICTAMINAR',
                              est,
                              decision: 'APROBADA',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Aprobar (SAT)</span>
                        </button>
                      </>
                    )}

                    {/* RESIDENTE: Autorizar pago con SatFirmaModal (APROBADA -> AUTORIZADA_PAGO) */}
                    {isResidente && isAprobada && (
                      <button
                        type="button"
                        onClick={() =>
                          setFirmaIntent({ kind: 'AUTORIZAR_PAGO', est })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Autorizar pago (SAT)</span>
                      </button>
                    )}

                    {/* SUPERINTENDENTE: Subir CFDI (.pdf + .xml) cuando AUTORIZADA_PAGO sin factura */}
                    {isSuperintendente && isAutorizadaPago && !factura && (
                      <button
                        type="button"
                        onClick={() => {
                          setCfdiError(null);
                          setCfdiUuid('');
                          setCfdiMonto(String(est.monto_neto));
                          setCfdiPdfFiles([]);
                          setCfdiXmlFiles([]);
                          setCfdiTarget(est);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Subir factura CFDI (PDF + XML)</span>
                      </button>
                    )}

                    {/* RESIDENTE / ADMIN: Registro manual de pago (RF-RES-06) SOLO si AUTORIZADA_PAGO + factura registrada */}
                    {canRegisterManualPayment && isAutorizadaPago && factura && (
                      <button
                        type="button"
                        onClick={() => {
                          setPagoError(null);
                          setPagoFecha(new Date().toISOString().slice(0, 10));
                          setPagoMonto(String(factura.monto_factura ?? est.monto_neto));
                          setPagoReferencia('');
                          setPagoTarget(est);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>Registrar pago manual</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL 1: CREAR BORRADOR / CORREGIR ESTIMACIÓN */}
      {showEditorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !savingEditor && setShowEditorModal(false)}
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
                onClick={() => setShowEditorModal(false)}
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
                <strong className="text-warn-fg">
                  -{formatMXN(editorPreview.amortActiva)}
                </strong>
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
                <strong className="text-ok-fg text-xs">
                  {formatMXN(editorPreview.montoNeto)}
                </strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={savingEditor}
                onClick={() => setShowEditorModal(false)}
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
                <span>
                  {editingEst ? 'Guardar correcciones' : 'Guardar borrador'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: SUBIDA FÍSICA DE CFDI (.pdf + .xml) (RF-SUPT-05) */}
      {cfdiTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !uploadingCfdi && setCfdiTarget(null)}
        >
          <form
            onSubmit={(e) => void handleUploadCfdi(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div>
                <h3 className="text-sm font-semibold text-fg">
                  Subir Factura CFDI · Estimación #{cfdiTarget.numero_estimacion}
                </h3>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Adjunta la representación impresa en PDF y el comprobante XML timbrado.
                </p>
              </div>
              <button
                type="button"
                disabled={uploadingCfdi}
                onClick={() => setCfdiTarget(null)}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Folio Fiscal UUID *
                </label>
                <input
                  type="text"
                  disabled={uploadingCfdi}
                  value={cfdiUuid}
                  onChange={(e) => {
                    setCfdiUuid(e.target.value);
                    setCfdiFieldErrors((p) => ({ ...p, cfdiUuid: '' }));
                  }}
                  placeholder="Ej. 550E8400-E29B-41D4-A716-446655440000"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
                />
                {cfdiFieldErrors.cfdiUuid && (
                  <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiUuid}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Monto factura MXN *
                </label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  disabled={uploadingCfdi}
                  onKeyDown={blockNegativeKey}
                  value={cfdiMonto}
                  onChange={(e) => {
                    setCfdiMonto(e.target.value);
                    setCfdiFieldErrors((p) => ({ ...p, cfdiMonto: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {cfdiFieldErrors.cfdiMonto && (
                  <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiMonto}</p>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Representación impresa PDF (.pdf) *
                </label>
                <FileDropzone
                  files={cfdiPdfFiles}
                  onChange={(f) => {
                    setCfdiPdfFiles(f);
                    setCfdiFieldErrors((p) => ({ ...p, cfdiPdf: '' }));
                  }}
                  maxFiles={1}
                  accept=".pdf"
                  helperText="Adjunta el archivo PDF de la factura CFDI"
                />
                {cfdiFieldErrors.cfdiPdf && (
                  <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiPdf}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Comprobante fiscal XML (.xml) *
                </label>
                <FileDropzone
                  files={cfdiXmlFiles}
                  onChange={(f) => {
                    setCfdiXmlFiles(f);
                    setCfdiFieldErrors((p) => ({ ...p, cfdiXml: '' }));
                  }}
                  maxFiles={1}
                  accept=".xml"
                  helperText="Adjunta el archivo XML timbrado ante el SAT"
                />
                {cfdiFieldErrors.cfdiXml && (
                  <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiXml}</p>
                )}
              </div>
            </div>

            {cfdiError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cfdiError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={uploadingCfdi}
                onClick={() => setCfdiTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={uploadingCfdi}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {uploadingCfdi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{uploadingCfdi ? 'Subiendo CFDI...' : 'Registrar CFDI'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: REGISTRO MANUAL DE PAGO (RF-RES-06) */}
      {pagoTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !savingPago && setPagoTarget(null)}
        >
          <form
            onSubmit={(e) => void handleRegistrarPago(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-ok-fg" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    Registrar Pago Manual · Estimación #{pagoTarget.numero_estimacion}
                  </h3>
                  <p className="text-[11px] text-fg-muted">
                    Registra el pago efectuado para marcar la estimación como LIQUIDADA.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingPago}
                onClick={() => setPagoTarget(null)}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Fecha de pago *
                </label>
                <input
                  type="date"
                  disabled={savingPago}
                  value={pagoFecha}
                  onChange={(e) => {
                    setPagoFecha(e.target.value);
                    setPagoFieldErrors((p) => ({ ...p, pagoFecha: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {pagoFieldErrors.pagoFecha && (
                  <p className="text-[11px] text-danger-fg mt-1">{pagoFieldErrors.pagoFecha}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Monto pagado MXN *
                </label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  disabled={savingPago}
                  onKeyDown={blockNegativeKey}
                  value={pagoMonto}
                  onChange={(e) => {
                    setPagoMonto(e.target.value);
                    setPagoFieldErrors((p) => ({ ...p, pagoMonto: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {pagoFieldErrors.pagoMonto && (
                  <p className="text-[11px] text-danger-fg mt-1">{pagoFieldErrors.pagoMonto}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Referencia bancaria / Folio de transferencia *
                </label>
                <input
                  type="text"
                  disabled={savingPago}
                  value={pagoReferencia}
                  onChange={(e) => {
                    setPagoReferencia(e.target.value);
                    setPagoFieldErrors((p) => ({ ...p, pagoReferencia: '' }));
                  }}
                  placeholder="Ej. SPEI-20251130-004821"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
                />
                {pagoFieldErrors.pagoReferencia && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {pagoFieldErrors.pagoReferencia}
                  </p>
                )}
              </div>
            </div>

            {pagoError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pagoError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={savingPago}
                onClick={() => setPagoTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPago}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ok-solid hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingPago && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingPago ? 'Registrando pago...' : 'Confirmar liquidación'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: VER CARÁTULA, CONCEPTOS Y REVISIONES */}
      <EstimacionDetalleModal
        idEstimacion={detailTargetId}
        onClose={() => setDetailTargetId(null)}
      />

      {/* MODAL 5: FIRMA ELECTRÓNICA SAT (DICTAMEN SUPERVISOR / AUTORIZACIÓN RESIDENTE) */}
      <SatFirmaModal
        open={firmaIntent !== null}
        title={
          firmaIntent?.kind === 'DICTAMINAR'
            ? firmaIntent.decision === 'APROBADA'
              ? `Aprobar Estimación #${firmaIntent.est.numero_estimacion} (Supervisión)`
              : `Rechazar Estimación #${firmaIntent.est.numero_estimacion} (Supervisión)`
            : firmaIntent?.kind === 'AUTORIZAR_PAGO'
            ? `Autorizar Pago · Estimación #${firmaIntent.est.numero_estimacion} (Residente)`
            : ''
        }
        description={
          firmaIntent?.kind === 'DICTAMINAR'
            ? firmaIntent.decision === 'APROBADA'
              ? 'Al sellar este dictamen de aprobación, la estimación pasará a APROBADA para autorización final del Residente.'
              : 'Al rechazar esta estimación, se devolverá al Superintendente mostrando visible el motivo de rechazo para subsanación.'
            : 'Al autorizar el pago con tu firma SAT, la estimación cambiará a AUTORIZADA_PAGO (no se marcará como liquidada hasta registrar CFDI y pago manual).'
        }
        summaryItems={
          firmaIntent
            ? [
                {
                  label: 'Estimación',
                  value: `Estimación #${firmaIntent.est.numero_estimacion}`,
                },
                {
                  label: 'Periodo',
                  value: `${firmaIntent.est.periodo_inicio} al ${firmaIntent.est.periodo_fin}`,
                },
                {
                  label: 'Monto Bruto',
                  value: formatMXN(firmaIntent.est.monto_bruto),
                },
                {
                  label: 'Monto Neto',
                  value: formatMXN(firmaIntent.est.monto_neto),
                },
              ]
            : []
        }
        warningMessages={
          firmaIntent?.kind === 'DICTAMINAR'
            ? firmaIntent.est.advertencias_calidad
            : []
        }
        tone={
          firmaIntent?.kind === 'DICTAMINAR' && firmaIntent.decision === 'RECHAZADA'
            ? 'danger'
            : 'brand'
        }
        confirmLabel={
          firmaIntent?.kind === 'DICTAMINAR'
            ? firmaIntent.decision === 'APROBADA'
              ? 'Firmar aprobación'
              : 'Firmar rechazo'
            : 'Autorizar pago (SAT)'
        }
        requireReason={
          firmaIntent?.kind === 'DICTAMINAR' && firmaIntent.decision === 'RECHAZADA'
        }
        reasonLabel="Motivo y observaciones técnicas de rechazo"
        onCancel={() => setFirmaIntent(null)}
        onSign={handleConfirmSatFirma}
      />
    </div>
  );
};
