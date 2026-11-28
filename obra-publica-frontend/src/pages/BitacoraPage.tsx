import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  Lock,
  ShieldCheck,
  ClipboardCheck,
  Save,
  Send,
  AlertTriangle,
  Trash2,
  Image as ImageIcon,
  FlaskConical,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Pencil,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  useObra,
  RESOURCE_CATALOG,
  type ResourceAllocation,
  type ResourceCategory,
} from '../context/ObraContext';
import type { UserRole } from '../types/obra.types';
import { BUSINESS_CONSTANTS } from '../utils/businessRules';
import { StatusBadge } from '../components/common/StatusBadge';
import { FileDropzone } from '../components/common/FileDropzone';
import { ConfirmActionModal } from '../components/common/ConfirmActionModal';
import { toNumber } from '../services/obras.service';
import {
  bitacoraService,
  type BitacoraNotaPublic,
  type ClimaBackend,
  type ControlCalidadPruebaPublic,
  type IncidenteEstatusBackend,
  type ReporteDiarioSupervisionPublic,
  type TipoEnsayoPublic,
  type TipoNotaBitacoraPublic,
} from '../services/bitacora.service';

type BitacoraTab = 'notas' | 'reportes' | 'calidad';
type ClimaOption =
  | 'Soleado'
  | 'Parcialmente nublado'
  | 'Nublado'
  | 'Lluvioso'
  | 'Tormenta eléctrica';

type IncidenciaEstatus = 'RECIENTE' | 'EN_ATENCION' | 'ATENDIDA';

const FALLBACK_NOTE_TYPES_BY_ROLE: Record<UserRole, string[]> = {
  RESIDENTE: [
    'APERTURA',
    'ORDEN_TRABAJO',
    'AUTORIZACION',
    'SUSPENSION_TEMPORAL',
    'REANUDACION',
    'CIERRE',
  ],
  SUPERVISOR: ['SEGUIMIENTO', 'INCIDENCIA_CAMPO', 'ACUERDO_JUNTA', 'DICTAMEN_CALIDAD'],
  SUPERINTENDENTE: ['SOLICITUD', 'INCIDENTE_OPERATIVO', 'RESPUESTA', 'AVISO_TERMINACION'],
  DIRECTIVO: [],
  ADMINISTRADOR: [],
};

const INCIDENCIA_LABELS: Record<IncidenciaEstatus, { label: string; badge: string }> = {
  RECIENTE: {
    label: 'Reciente / Reportada',
    badge: 'bg-danger-bg text-danger-fg border border-danger-line',
  },
  EN_ATENCION: {
    label: 'En proceso de atención',
    badge: 'bg-warn-bg text-warn-fg border border-warn-line',
  },
  ATENDIDA: {
    label: 'Atendida / Resuelta',
    badge: 'bg-ok-bg text-ok-fg border border-ok-line',
  },
};

function mapClimaToBackend(clima: ClimaOption): ClimaBackend {
  switch (clima) {
    case 'Soleado':
      return 'SOLEADO';
    case 'Parcialmente nublado':
    case 'Nublado':
      return 'NUBLADO';
    case 'Lluvioso':
      return 'LLUVIOSO';
    case 'Tormenta eléctrica':
      return 'TORMENTA';
  }
}

function mapClimaFromBackend(clima?: string | null): ClimaOption {
  switch ((clima ?? '').toUpperCase()) {
    case 'SOLEADO':
      return 'Soleado';
    case 'NUBLADO':
      return 'Nublado';
    case 'LLUVIOSO':
      return 'Lluvioso';
    case 'TORMENTA':
      return 'Tormenta eléctrica';
    default:
      return 'Soleado';
  }
}

function mapIncidenteToBackend(est: IncidenciaEstatus): IncidenteEstatusBackend {
  switch (est) {
    case 'RECIENTE':
      return 'CREADO';
    case 'EN_ATENCION':
      return 'EMITIDO';
    case 'ATENDIDA':
      return 'ATENDIDO';
  }
}

function mapIncidenteFromBackend(est?: string | null): IncidenciaEstatus {
  switch ((est ?? '').toUpperCase()) {
    case 'ATENDIDO':
      return 'ATENDIDA';
    case 'EMITIDO':
      return 'EN_ATENCION';
    case 'CREADO':
    default:
      return 'RECIENTE';
  }
}

function sumRecursosByCategory(recursos: ResourceAllocation[]) {
  let maquinaria_cantidad = 0;
  let equipo_cantidad = 0;
  let personal_cantidad = 0;

  for (const rec of recursos) {
    const info = RESOURCE_CATALOG.find((item) => item.id === rec.resourceId);
    if (!info) continue;
    if (info.categoria === 'MAQUINARIA') maquinaria_cantidad += rec.cantidad;
    if (info.categoria === 'EQUIPO') equipo_cantidad += rec.cantidad;
    if (info.categoria === 'PERSONAL') personal_cantidad += rec.cantidad;
  }

  return { maquinaria_cantidad, equipo_cantidad, personal_cantidad };
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
}

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

export const BitacoraPage: React.FC = () => {
  const { user } = useAuth();
  const {
    idObra,
    selectedObra,
    selectedConceptos,
    getAvailableForObra,
    setObraAllocations,
    refreshObraData,
  } = useObra();

  const [subTab, setSubTab] = useState<BitacoraTab>('notas');

  // Datos reales desde FastAPI
  const [notas, setNotas] = useState<BitacoraNotaPublic[]>([]);
  const [reportes, setReportes] = useState<ReporteDiarioSupervisionPublic[]>([]);
  const [pruebasCalidad, setPruebasCalidad] = useState<ControlCalidadPruebaPublic[]>([]);
  const [tiposNotaCatalog, setTiposNotaCatalog] = useState<TipoNotaBitacoraPublic[]>([]);
  const [tiposEnsayoCatalog, setTiposEnsayoCatalog] = useState<TipoEnsayoPublic[]>([]);

  const [loading, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);

  // --- Estado Notas de Bitácora ---
  const [showNewNote, setShowNewNote] = useState(false);
  const [noteType, setNoteType] = useState('');
  const [asunto, setAsunto] = useState('');
  const [contenido, setContenido] = useState('');
  const [adicionalConceptoId, setAdicionalConceptoId] = useState('');
  const [adicionalCantidad, setAdicionalCantidad] = useState('');
  const [noteFiles, setNoteFiles] = useState<File[]>([]);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submittingNote, setSubmittingNote] = useState(false);
  const [notaToSign, setNotaToSign] = useState<BitacoraNotaPublic | null>(null);
  const [pendingNoteSignAfterCreate, setPendingNoteSignAfterCreate] = useState(false);
  const [page, setPage] = useState(1);

  // --- Estado Reportes Diarios de Supervisión ---
  const [editingReporteId, setEditingReporteId] = useState<number | null>(null);
  const [repFecha, setRepFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [repActividades, setRepActividades] = useState('');
  const [repClima, setRepClima] = useState<ClimaOption>('Soleado');
  const [repHorasLluvia, setRepHorasLluvia] = useState('0');
  const [repAvance, setRepAvance] = useState('');

  // Incidencias
  const [huboIncidencia, setHuboIncidencia] = useState(false);
  const [incidenciaTipo, setIncidenciaTipo] =
    useState<'Anomalía técnica' | 'Accidente / Seguridad' | 'Atraso externo'>('Anomalía técnica');
  const [incidenciaDesc, setIncidenciaDesc] = useState('');
  const [incidenciaAccion, setIncidenciaAccion] = useState('');
  const [incidenciaEstatus, setIncidenciaEstatus] = useState<IncidenciaEstatus>('RECIENTE');

  // Selectores de Maquinaria, Personal y Equipo
  const [selectedMaqId, setSelectedMaqId] = useState('maq-retro');
  const [qtyMaq, setQtyMaq] = useState('1');
  const [selectedPerId, setSelectedPerId] = useState('per-albanil');
  const [qtyPer, setQtyPer] = useState('5');
  const [selectedEqId, setSelectedEqId] = useState('eq-revolvedora');
  const [qtyEq, setQtyEq] = useState('1');
  const [selectedRecursos, setSelectedRecursos] = useState<ResourceAllocation[]>([]);
  const [repImages, setRepImages] = useState<File[]>([]);
  const [repError, setRepError] = useState<string | null>(null);
  const [submittingRep, setSubmittingRep] = useState(false);
  const [reportToSign, setReportToSign] = useState<ReporteDiarioSupervisionPublic | null>(null);

  // --- Estado Pruebas de Calidad ---
  const [calConceptoId, setCalConceptoId] = useState('');
  const [calEnsayoId, setCalEnsayoId] = useState('');
  const [calDictamen, setCalDictamen] = useState<'APROBADO' | 'RECHAZADO'>('APROBADO');
  const [calFecha, setCalFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [calValor, setCalValor] = useState('');
  const [calUrl, setCalUrl] = useState('');
  const [submittingCal, setSubmittingCal] = useState(false);

  const loadBitacoraData = useCallback(async () => {
    if (idObra === null) {
      setNotas([]);
      setReportes([]);
      setPruebasCalidad([]);
      return;
    }

    setLoading(true);
    setGlobalError(null);
    try {
      const [notasData, reportesData, pruebasData, tiposNotaData, tiposEnsayoData] =
        await Promise.all([
          bitacoraService.getNotasObra(idObra, 0, 50),
          bitacoraService.getReportesDiarios(idObra, 0, 50),
          bitacoraService.getPruebasCalidad(idObra),
          bitacoraService.getTiposNotaBitacora().catch(() => [] as TipoNotaBitacoraPublic[]),
          bitacoraService.getTiposEnsayo().catch(() => [] as TipoEnsayoPublic[]),
        ]);

      // Enriquecer evidencias si el listado no las incluye
      const notasConEvidencias = await Promise.all(
        notasData.map(async (n) => {
          if (n.evidencias && n.evidencias.length > 0) return n;
          try {
            const evs = await bitacoraService.getEvidenciasNota(n.id_nota);
            return { ...n, evidencias: evs };
          } catch {
            return n;
          }
        })
      );

      const reportesConEvidencias = await Promise.all(
        reportesData.map(async (r) => {
          if (r.evidencias && r.evidencias.length > 0) return r;
          try {
            const evs = await bitacoraService.getEvidenciasReporte(r.id_reporte);
            return { ...r, evidencias: evs };
          } catch {
            return r;
          }
        })
      );

      setNotas(notasConEvidencias);
      setReportes(reportesConEvidencias);
      setPruebasCalidad(pruebasData);
      setTiposNotaCatalog(tiposNotaData);
      setTiposEnsayoCatalog(tiposEnsayoData);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la bitácora y reportes desde el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [idObra]);

  useEffect(() => {
    void loadBitacoraData();
  }, [loadBitacoraData]);

  const bitacoraCerrada = useMemo(
    () =>
      selectedObra.estado === 'FINIQUITADA' ||
      notas.some(
        (n) => (n.clave_tipo_nota ?? '').toUpperCase() === 'CIERRE' && n.firmada
      ),
    [selectedObra.estado, notas]
  );

  const ultimoAvanceOficial = selectedObra.avanceFisico;

  const allowedTypes = useMemo(() => {
    if (!user) return [];
    const fallback = FALLBACK_NOTE_TYPES_BY_ROLE[user.rol] ?? [];
    if (tiposNotaCatalog.length === 0) return fallback;
    const validKeys = new Set(tiposNotaCatalog.filter((t) => t.activo).map((t) => t.clave.toUpperCase()));
    const filteredFallback = fallback.filter((k) => validKeys.has(k));
    return filteredFallback.length > 0
      ? filteredFallback
      : tiposNotaCatalog.filter((t) => t.activo).map((t) => t.clave);
  }, [user, tiposNotaCatalog]);

  const isSupervisor = user?.rol === 'SUPERVISOR';
  const isResidente = user?.rol === 'RESIDENTE';
  const canCreateNote =
    Boolean(user && ['RESIDENTE', 'SUPERVISOR', 'SUPERINTENDENTE'].includes(user.rol)) &&
    !bitacoraCerrada &&
    idObra !== null;
  const isAvisoTerminacion = noteType.toUpperCase() === 'AVISO_TERMINACION';
  const isRainyWeather = repClima === 'Lluvioso' || repClima === 'Tormenta eléctrica';

  const conceptoLabelMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of selectedConceptos) {
      map.set(c.id_obra_concepto, `${c.clave} · ${c.descripcion}`);
    }
    return map;
  }, [selectedConceptos]);

  const ensayoLabelMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of tiposEnsayoCatalog) {
      map.set(t.id_tipo_ensayo, `${t.clave} · ${t.nombre}`);
    }
    return map;
  }, [tiposEnsayoCatalog]);

  const handleOpenNewNote = () => {
    setNoteError(null);
    setNoteType(allowedTypes[0] ?? '');
    setAdicionalConceptoId('');
    setAdicionalCantidad('');
    setPendingNoteSignAfterCreate(false);
    setShowNewNote(true);
  };

  const handleCreateNoteSubmit = async (e: React.FormEvent, signImmediately: boolean) => {
    e.preventDefault();
    setNoteError(null);
    setGlobalError(null);
    setGlobalSuccess(null);

    if (idObra === null) {
      setNoteError('No hay una obra seleccionada.');
      return;
    }

    if (!noteType || !asunto.trim() || !contenido.trim()) {
      setNoteError('Selecciona el tipo de nota y completa el asunto y descripción técnica.');
      return;
    }

    if (
      isAvisoTerminacion &&
      noteFiles.length < BUSINESS_CONSTANTS.MIN_FOTOS_TERMINACION
    ) {
      setNoteError(
        `Aviso de Terminación bloqueado (RN-SUPT-05.2): debes adjuntar al menos ${BUSINESS_CONSTANTS.MIN_FOTOS_TERMINACION} fotografías válidas (JPG o PNG).`
      );
      return;
    }

    const cantAdic = adicionalCantidad ? Number(adicionalCantidad) : null;
    if (adicionalConceptoId && (!cantAdic || cantAdic <= 0)) {
      setNoteError('Captura una cantidad adicional autorizada mayor a 0.');
      return;
    }

    setSubmittingNote(true);
    try {
      const created = await bitacoraService.createNota({
        id_obra: idObra,
        clave_tipo_nota: noteType,
        asunto: asunto.trim(),
        descripcion: contenido.trim(),
        id_obra_concepto_adicional: adicionalConceptoId ? Number(adicionalConceptoId) : null,
        cantidad_adicional_autorizada: cantAdic,
      });

      // Registrar evidencias asociadas en /bitacora-expediente/evidencias
      for (const file of noteFiles) {
        await bitacoraService.addEvidencia({
          id_nota: created.id_nota,
          ruta_archivo: `evidencias/obra_${idObra}/nota_${created.id_nota}/${file.name}`,
          descripcion_pie_foto: file.name,
        });
      }

      setAsunto('');
      setContenido('');
      setAdicionalConceptoId('');
      setAdicionalCantidad('');
      setNoteFiles([]);
      setShowNewNote(false);

      await loadBitacoraData();

      if (signImmediately) {
        setPendingNoteSignAfterCreate(true);
        setNotaToSign(created);
      } else {
        setGlobalSuccess(`Nota N.º ${created.consecutivo_nota} creada (pendiente de firma).`);
      }
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : 'No se pudo registrar la nota en bitácora.'
      );
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleConfirmNoteSign = async ({ firma }: { firma?: string }) => {
    if (!notaToSign || !firma) return;
    setGlobalError(null);
    setGlobalSuccess(null);

    try {
      const signed = await bitacoraService.firmarNota(notaToSign.id_nota, {
        firma_electronica: firma,
      });
      setNotaToSign(null);
      setPendingNoteSignAfterCreate(false);
      setGlobalSuccess(
        `Nota N.º ${signed.consecutivo_nota} firmada electrónicamente (${signed.sello_digital ?? 'SHA-256'}).`
      );
      await Promise.all([loadBitacoraData(), refreshObraData()]);
    } catch (err) {
      setNotaToSign(null);
      setPendingNoteSignAfterCreate(false);
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo firmar la nota de bitácora.'
      );
    }
  };

  const handleDeleteEvidencia = async (idEvidencia: number) => {
    setGlobalError(null);
    setGlobalSuccess(null);
    try {
      await bitacoraService.deleteEvidencia(idEvidencia);
      setGlobalSuccess(`Evidencia #${idEvidencia} eliminada.`);
      await loadBitacoraData();
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo eliminar la evidencia.'
      );
    }
  };

  // --- Recursos ---
  const handleAddRecurso = (resourceId: string, rawQty: string) => {
    setRepError(null);
    const qty = Math.floor(Number(rawQty));
    const catalogItem = RESOURCE_CATALOG.find((r) => r.id === resourceId);
    if (!catalogItem) return;

    if (Number.isNaN(qty) || qty <= 0) {
      setRepError('No se permiten cantidades negativas ni iguales a 0.');
      return;
    }

    const maxAvailable = getAvailableForObra(selectedObra.id, resourceId);
    const alreadyAdded =
      selectedRecursos.find((r) => r.resourceId === resourceId)?.cantidad ?? 0;

    if (alreadyAdded + qty > maxAvailable) {
      setRepError(
        `Disponibilidad excedida para "${catalogItem.nombre}": solo hay ${maxAvailable} ${catalogItem.unidad} libres.`
      );
      return;
    }

    setSelectedRecursos((prev) => {
      const exists = prev.some((r) => r.resourceId === resourceId);
      if (exists) {
        return prev.map((r) =>
          r.resourceId === resourceId ? { ...r, cantidad: r.cantidad + qty } : r
        );
      }
      return [...prev, { resourceId, cantidad: qty }];
    });
  };

  const handleRemoveRecurso = (resourceId: string) => {
    setSelectedRecursos((prev) => prev.filter((r) => r.resourceId !== resourceId));
  };

  const startEditReporte = (rep: ReporteDiarioSupervisionPublic) => {
    setRepError(null);
    setEditingReporteId(rep.id_reporte);
    setRepFecha(rep.fecha_reporte);
    setRepActividades(rep.actividades_realizadas ?? '');
    setRepClima(mapClimaFromBackend(rep.clima));
    setRepHorasLluvia(String(toNumber(rep.horas_lluvia, 0)));
    setRepAvance(
      rep.porcentaje_avance_reportado !== null && rep.porcentaje_avance_reportado !== undefined
        ? String(toNumber(rep.porcentaje_avance_reportado, ultimoAvanceOficial))
        : String(ultimoAvanceOficial)
    );
    const firstInc = rep.incidentes[0];
    if (firstInc) {
      setHuboIncidencia(true);
      setIncidenciaDesc(firstInc.suceso);
      setIncidenciaAccion(firstInc.accion_solucion ?? '');
      setIncidenciaEstatus(mapIncidenteFromBackend(firstInc.clave_estatus));
    } else {
      setHuboIncidencia(false);
      setIncidenciaDesc('');
      setIncidenciaAccion('');
      setIncidenciaEstatus('RECIENTE');
    }
    setSelectedRecursos([]);
    setRepImages([]);
  };

  const cancelEditReporte = () => {
    setEditingReporteId(null);
    setRepActividades('');
    setRepHorasLluvia('0');
    setHuboIncidencia(false);
    setIncidenciaDesc('');
    setIncidenciaAccion('');
    setIncidenciaEstatus('RECIENTE');
    setSelectedRecursos([]);
    setRepImages([]);
  };

  // --- Crear / Actualizar y Enviar Reporte Diario ---
  const handleSaveReporte = async (targetAction: 'BORRADOR' | 'ENVIADO') => {
    setRepError(null);
    setGlobalError(null);
    setGlobalSuccess(null);

    if (idObra === null) {
      setRepError('No hay una obra seleccionada.');
      return;
    }

    const rawAvance = repAvance.trim() === '' ? ultimoAvanceOficial : Number(repAvance);
    const lluvia = isRainyWeather ? Number(repHorasLluvia || 0) : 0;

    if (Number.isNaN(rawAvance) || rawAvance < 0 || rawAvance > 100) {
      setRepError('El porcentaje de avance físico real debe estar entre 0% y 100%.');
      return;
    }

    if (Number.isNaN(lluvia) || lluvia < 0 || lluvia > 24) {
      setRepError('Las horas de lluvia deben estar entre 0 y 24 horas.');
      return;
    }

    if (targetAction === 'ENVIADO' && !repActividades.trim()) {
      setRepError('Describe las actividades realizadas en la jornada antes de enviar el reporte.');
      return;
    }

    if (huboIncidencia && !incidenciaDesc.trim()) {
      setRepError('Capturaste que hubo una incidencia: describe el suceso ocurrido.');
      return;
    }

    if (selectedRecursos.length > 0) {
      setObraAllocations(selectedObra.id, selectedRecursos);
    }

    const { maquinaria_cantidad, equipo_cantidad, personal_cantidad } =
      sumRecursosByCategory(selectedRecursos);

    const incidentesPayload = huboIncidencia
      ? [
          {
            suceso: `[${incidenciaTipo}] ${incidenciaDesc.trim()}`,
            accion_solucion: incidenciaAccion.trim() || null,
            clave_estatus: mapIncidenteToBackend(incidenciaEstatus),
          },
        ]
      : [];

    setSubmittingRep(true);
    try {
      let savedReporte: ReporteDiarioSupervisionPublic;

      if (editingReporteId !== null) {
        savedReporte = await bitacoraService.updateReporteDiario(editingReporteId, {
          actividades_realizadas: repActividades.trim() || null,
          clima: mapClimaToBackend(repClima),
          horas_lluvia: lluvia,
          maquinaria_cantidad,
          equipo_cantidad,
          personal_cantidad,
          porcentaje_avance_reportado: rawAvance,
          incidentes: incidentesPayload,
        });
      } else {
        savedReporte = await bitacoraService.createReporteDiario({
          id_obra: idObra,
          fecha_reporte: repFecha,
          actividades_realizadas: repActividades.trim() || null,
          clima: mapClimaToBackend(repClima),
          horas_lluvia: lluvia,
          maquinaria_cantidad,
          equipo_cantidad,
          personal_cantidad,
          porcentaje_avance_reportado: rawAvance,
          incidentes: incidentesPayload,
        });
      }

      for (const img of repImages) {
        await bitacoraService.addEvidencia({
          id_reporte: savedReporte.id_reporte,
          ruta_archivo: `evidencias/obra_${idObra}/reporte_${savedReporte.id_reporte}/${img.name}`,
          descripcion_pie_foto: img.name,
        });
      }

      if (targetAction === 'ENVIADO' && savedReporte.estatus_reporte.toUpperCase() === 'BORRADOR') {
        await bitacoraService.enviarReporteDiario(savedReporte.id_reporte);
      }

      cancelEditReporte();
      setGlobalSuccess(
        targetAction === 'ENVIADO'
          ? `Reporte #${savedReporte.id_reporte} guardado y enviado para firma.`
          : `Borrador de reporte #${savedReporte.id_reporte} guardado correctamente.`
      );
      await loadBitacoraData();
    } catch (err) {
      setRepError(
        err instanceof Error ? err.message : 'No se pudo guardar el reporte diario.'
      );
    } finally {
      setSubmittingRep(false);
    }
  };

  const handleEnviarExistente = async (idReporte: number) => {
    setGlobalError(null);
    setGlobalSuccess(null);
    try {
      await bitacoraService.enviarReporteDiario(idReporte);
      setGlobalSuccess(`Reporte #${idReporte} enviado (listo para firma electrónica).`);
      await loadBitacoraData();
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo enviar el reporte.'
      );
    }
  };

  const handleConfirmReporteSign = async ({ firma }: { firma?: string }) => {
    if (!reportToSign || !firma) return;
    setGlobalError(null);
    setGlobalSuccess(null);

    try {
      const signed = await bitacoraService.firmarReporteDiario(reportToSign.id_reporte, {
        firma_electronica_supervisor: firma,
      });
      setReportToSign(null);
      setGlobalSuccess(
        `Reporte #${signed.id_reporte} firmado e inmutable (${signed.sello_digital ?? 'SHA-256'}).${
          signed.advertencia_calidad ? ` Nota de calidad: ${signed.advertencia_calidad}` : ''
        }`
      );
      await Promise.all([loadBitacoraData(), refreshObraData()]);
    } catch (err) {
      setReportToSign(null);
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo firmar el reporte de supervisión.'
      );
    }
  };

  const handleUpdateIncidenciaEstatus = async (
    idIncidente: number,
    nuevoEstatus: IncidenciaEstatus
  ) => {
    setGlobalError(null);
    setGlobalSuccess(null);
    try {
      await bitacoraService.updateEstatusIncidente(idIncidente, {
        clave_estatus: mapIncidenteToBackend(nuevoEstatus),
      });
      setGlobalSuccess(`Estatus del incidente #${idIncidente} actualizado.`);
      await loadBitacoraData();
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estatus del incidente.'
      );
    }
  };

  // --- Pruebas de Calidad ---
  const handleCreatePruebaCalidad = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);
    setGlobalSuccess(null);

    const idConcepto = Number(calConceptoId || selectedConceptos[0]?.id_obra_concepto || 0);
    const idEnsayo = Number(calEnsayoId || tiposEnsayoCatalog[0]?.id_tipo_ensayo || 0);

    if (!idConcepto || !idEnsayo || !calValor.trim() || !calUrl.trim()) {
      setGlobalError('Completa concepto, tipo de ensayo, valor obtenido y URL/archivo de laboratorio.');
      return;
    }

    setSubmittingCal(true);
    try {
      const created = await bitacoraService.createPruebaCalidad({
        id_obra_concepto: idConcepto,
        id_tipo_ensayo: idEnsayo,
        clave_dictamen: calDictamen,
        fecha_muestreo: calFecha,
        valor_obtenido: calValor.trim(),
        url_reporte_laboratorio: calUrl.trim(),
      });
      setCalValor('');
      setCalUrl('');
      setGlobalSuccess(`Prueba de calidad #${created.id_prueba} registrada (${calDictamen}).`);
      await loadBitacoraData();
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo registrar la prueba de calidad.'
      );
    } finally {
      setSubmittingCal(false);
    }
  };

  const pageSize = 5;
  const paginatedNotes = notas.slice((page - 1) * pageSize, page * pageSize);

  const renderResourceSelector = (
    title: string,
    category: ResourceCategory,
    selectedId: string,
    setSelectedId: (id: string) => void,
    qty: string,
    setQty: (val: string) => void
  ) => {
    const items = RESOURCE_CATALOG.filter((r) => r.categoria === category);
    const maxAvail = getAvailableForObra(selectedObra.id, selectedId);

    return (
      <div className="p-3.5 rounded-xl bg-canvas border border-line flex flex-col justify-between gap-2.5 min-w-0">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-fg truncate">{title}</span>
          <span className="px-2 py-0.5 rounded bg-subtle text-fg-muted shrink-0">
            Disp.: <strong className="text-fg">{maxAvail}</strong>
          </span>
        </div>

        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setQty('1');
          }}
          className="w-full min-w-0 px-2.5 py-2 text-xs rounded-lg border border-line-strong bg-surface cursor-pointer truncate"
        >
          {items.map((item) => {
            const avail = getAvailableForObra(selectedObra.id, item.id);
            return (
              <option key={item.id} value={item.id} disabled={avail === 0}>
                {item.nombre} ({avail}/{item.totalFlota})
              </option>
            );
          })}
        </select>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={Math.max(1, maxAvail)}
            step={1}
            disabled={maxAvail === 0}
            value={qty}
            onKeyDown={blockNegativeKey}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '') {
                setQty('');
                return;
              }
              const parsed = Math.max(0, Math.min(maxAvail, Math.floor(Number(val))));
              setQty(String(parsed));
            }}
            className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-lg border border-line-strong bg-surface"
          />

          <button
            type="button"
            disabled={maxAvail === 0}
            onClick={() => handleAddRecurso(selectedId, qty)}
            className="px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Agregar
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {selectedObra.id} · Registro inmutable con firma electrónica (RNF-SEG-02 / RNF-SEG-04)
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Bitácora electrónica, supervisión y calidad
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => void loadBitacoraData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:bg-subtle text-xs text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {subTab === 'notas' && canCreateNote && (
            <button
              type="button"
              onClick={handleOpenNewNote}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva nota de bitácora</span>
            </button>
          )}
        </div>
      </div>

      {globalError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{globalError}</span>
          </div>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {globalSuccess && (
        <div className="flex items-start justify-between gap-2 p-3 rounded-lg bg-ok-bg border border-ok-line text-ok-fg text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{globalSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setGlobalSuccess(null)}
            className="underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Pestañas internas */}
      <div className="border-b border-line flex items-center gap-6 text-xs overflow-x-auto">
        <button
          type="button"
          onClick={() => setSubTab('notas')}
          className={`pb-3 font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
            subTab === 'notas'
              ? 'border-brand text-accent font-semibold'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Notas de Bitácora ({notas.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('reportes')}
          className={`pb-3 font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
            subTab === 'reportes'
              ? 'border-brand text-accent font-semibold'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>
            Reportes Diarios ({reportes.length}) · Avance físico real: {ultimoAvanceOficial}%
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('calidad')}
          className={`pb-3 font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
            subTab === 'calidad'
              ? 'border-brand text-accent font-semibold'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>Pruebas de Calidad ({pruebasCalidad.length})</span>
        </button>
      </div>

      {/* TAB 1: BITÁCORA DE NOTAS */}
      {subTab === 'notas' && (
        <div className="space-y-4">
          {bitacoraCerrada && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-info-bg border border-info-line text-info-fg text-xs">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                <strong>Bitácora cerrada y congelada (RN-RES-01.2):</strong> no se permiten nuevas
                notas ni modificaciones.
              </span>
            </div>
          )}

          {loading ? (
            <div className="bg-surface border border-line rounded-xl py-12 flex items-center justify-center gap-2 text-xs text-fg-muted">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Cargando notas de bitácora...</span>
            </div>
          ) : paginatedNotes.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl py-12 text-center text-xs text-fg-muted">
              No hay notas registradas en la bitácora de esta obra.
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedNotes.map((nota) => (
                <article
                  key={nota.id_nota}
                  className="bg-surface border border-line rounded-xl p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-accent">
                        Nota N.º {nota.consecutivo_nota}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                        {nota.clave_tipo_nota ?? `TIPO #${nota.id_tipo_nota}`}
                      </span>
                      <StatusBadge
                        status={nota.firmada ? 'FIRMADO' : 'BORRADOR'}
                        label={nota.firmada ? 'Firmada' : 'Sin firma'}
                      />
                      <span className="text-[11px] text-fg-muted">
                        · {formatDateTime(nota.fecha_registro)}
                      </span>
                    </div>

                    {nota.firmada ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-ok-fg bg-ok-bg px-2 py-0.5 rounded">
                        <ShieldCheck className="w-3 h-3" />
                        {nota.sello_digital ?? 'FIRMADA'}
                      </span>
                    ) : (
                      canCreateNote && (
                        <button
                          type="button"
                          onClick={() => setNotaToSign(nota)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Firmar nota</span>
                        </button>
                      )
                    )}
                  </div>

                  <h3 className="text-sm font-semibold text-fg">{nota.asunto}</h3>
                  <p className="text-xs text-fg-soft leading-relaxed">{nota.descripcion}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-[11px] text-fg-muted">
                    <span>Autor ID #{nota.id_usuario}</span>
                    {nota.evidencias.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {nota.evidencias.map((ev) => (
                          <span
                            key={ev.id_evidencia}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-info-bg text-accent font-medium"
                          >
                            <ImageIcon className="w-3 h-3" />
                            <span>{ev.descripcion_pie_foto ?? ev.ruta_archivo}</span>
                            {!nota.firmada && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteEvidencia(ev.id_evidencia)}
                                className="hover:text-danger-fg cursor-pointer ml-0.5"
                                aria-label="Eliminar evidencia"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>
              Página {page} de {Math.max(1, Math.ceil(notas.length / pageSize))}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-line-strong disabled:opacity-40 cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={page * pageSize >= notas.length}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-line-strong disabled:opacity-40 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REPORTES DIARIOS DE SUPERVISIÓN (RF-SUP-03) */}
      {subTab === 'reportes' && (
        <div className="space-y-5">
          {isSupervisor && idObra !== null && (
            <div className="bg-surface border border-line rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-fg">
                    {editingReporteId !== null
                      ? `Editando Reporte Diario #${editingReporteId}`
                      : 'Registrar Reporte Diario de Supervisión (RF-SUP-03)'}
                  </h2>
                  <p className="text-[11px] text-fg-muted mt-0.5">
                    Captura manual del avance físico real (mínimo vigente: {ultimoAvanceOficial}%),
                    recursos en sitio e incidencias de obra.
                  </p>
                </div>
                {editingReporteId !== null && (
                  <button
                    type="button"
                    onClick={cancelEditReporte}
                    className="px-2.5 py-1 rounded border border-line-strong text-xs cursor-pointer"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              {/* Fila 1: Fecha, Clima, Horas de lluvia, Avance Físico Real */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-fg-soft">
                    Fecha del reporte *
                  </label>
                  <input
                    type="date"
                    value={repFecha}
                    disabled={editingReporteId !== null}
                    onChange={(e) => setRepFecha(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-fg-soft">
                    Condiciones de clima *
                  </label>
                  <select
                    value={repClima}
                    onChange={(e) => {
                      const next = e.target.value as ClimaOption;
                      setRepClima(next);
                      if (next !== 'Lluvioso' && next !== 'Tormenta eléctrica') {
                        setRepHorasLluvia('0');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                  >
                    <option value="Soleado">Soleado</option>
                    <option value="Parcialmente nublado">Parcialmente nublado</option>
                    <option value="Nublado">Nublado</option>
                    <option value="Lluvioso">Lluvioso</option>
                    <option value="Tormenta eléctrica">Tormenta eléctrica</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-fg-soft">
                    Horas de lluvia (0–24 h)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step={0.5}
                    disabled={!isRainyWeather}
                    value={repHorasLluvia}
                    onKeyDown={blockNegativeKey}
                    onChange={(e) => setRepHorasLluvia(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-fg-soft">
                    Avance físico real (%) *
                  </label>
                  <input
                    type="number"
                    min={ultimoAvanceOficial}
                    max={100}
                    step={0.5}
                    placeholder={String(ultimoAvanceOficial)}
                    value={repAvance}
                    onKeyDown={blockNegativeKey}
                    onChange={(e) => setRepAvance(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-semibold text-accent"
                  />
                </div>
              </div>

              {/* Fila 2: Actividades realizadas */}
              <div className="space-y-1 text-xs">
                <label className="text-[11px] font-medium text-fg-soft">
                  Actividades realizadas en la jornada *
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe los frentes trabajados, volúmenes ejecutados y maniobras principales..."
                  value={repActividades}
                  onChange={(e) => setRepActividades(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>

              {/* Fila 3: Selectores de Maquinaria, Personal y Equipo */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {renderResourceSelector(
                    'Maquinaria contemplada',
                    'MAQUINARIA',
                    selectedMaqId,
                    setSelectedMaqId,
                    qtyMaq,
                    setQtyMaq
                  )}
                  {renderResourceSelector(
                    'Personal involucrado',
                    'PERSONAL',
                    selectedPerId,
                    setSelectedPerId,
                    qtyPer,
                    setQtyPer
                  )}
                  {renderResourceSelector(
                    'Equipo utilizado',
                    'EQUIPO',
                    selectedEqId,
                    setSelectedEqId,
                    qtyEq,
                    setQtyEq
                  )}
                </div>

                {selectedRecursos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {selectedRecursos.map((rec) => {
                      const info = RESOURCE_CATALOG.find((r) => r.id === rec.resourceId);
                      if (!info) return null;
                      return (
                        <span
                          key={rec.resourceId}
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-info-bg text-accent text-xs font-medium"
                        >
                          <span>
                            {info.nombre}: <strong>{rec.cantidad}</strong> {info.unidad}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveRecurso(rec.resourceId)}
                            className="hover:text-danger-fg cursor-pointer"
                            aria-label={`Quitar ${info.nombre}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Fila 4: Incidencias */}
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-3 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-fg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={huboIncidencia}
                    onChange={(e) => setHuboIncidencia(e.target.checked)}
                    className="rounded border-line-strong"
                  />
                  <span>Registrar incidencia (anomalía técnica o accidente en obra)</span>
                </label>

                {huboIncidencia && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] text-fg-muted">Tipo de incidencia</label>
                        <select
                          value={incidenciaTipo}
                          onChange={(e) =>
                            setIncidenciaTipo(
                              e.target.value as
                                | 'Anomalía técnica'
                                | 'Accidente / Seguridad'
                                | 'Atraso externo'
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface cursor-pointer"
                        >
                          <option value="Anomalía técnica">Anomalía técnica</option>
                          <option value="Accidente / Seguridad">Accidente / Seguridad</option>
                          <option value="Atraso externo">Atraso externo / suministro</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] text-fg-muted">
                          Estatus inicial de atención
                        </label>
                        <select
                          value={incidenciaEstatus}
                          onChange={(e) =>
                            setIncidenciaEstatus(e.target.value as IncidenciaEstatus)
                          }
                          className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface cursor-pointer"
                        >
                          <option value="RECIENTE">Reciente / Reportada</option>
                          <option value="EN_ATENCION">En proceso de atención</option>
                          <option value="ATENDIDA">Atendida / Resuelta</option>
                        </select>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Describe el suceso o anomalía ocurrida..."
                      value={incidenciaDesc}
                      onChange={(e) => setIncidenciaDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                    />
                    <input
                      type="text"
                      placeholder="Acción o solución propuesta (opcional)"
                      value={incidenciaAccion}
                      onChange={(e) => setIncidenciaAccion(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                    />
                  </div>
                )}
              </div>

              {/* Fila 5: Evidencia fotográfica */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-fg-soft">
                  Evidencia fotográfica del reporte diario
                </label>
                <FileDropzone
                  files={repImages}
                  onChange={setRepImages}
                  maxFiles={6}
                  imagesOnly
                  helperText="Adjunta fotografías del avance y frentes activos (JPG o PNG · máx. 10 MB c/u)"
                />
              </div>

              {repError && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{repError}</span>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={submittingRep}
                  onClick={() => void handleSaveReporte('BORRADOR')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {submittingRep ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{editingReporteId !== null ? 'Guardar cambios' : 'Guardar borrador'}</span>
                </button>
                <button
                  type="button"
                  disabled={submittingRep}
                  onClick={() => void handleSaveReporte('ENVIADO')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submittingRep ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Enviar (previo a firma)</span>
                </button>
              </div>
            </div>
          )}

          {/* Historial real de reportes diarios */}
          {loading ? (
            <div className="bg-surface border border-line rounded-xl py-12 flex items-center justify-center gap-2 text-xs text-fg-muted">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Cargando reportes diarios...</span>
            </div>
          ) : reportes.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl py-12 text-center text-xs text-fg-muted">
              No hay reportes diarios de supervisión registrados para esta obra.
            </div>
          ) : (
            <div className="space-y-3">
              {reportes.map((rep) => {
                const estatusUpper = rep.estatus_reporte.toUpperCase();
                const avanceNum = toNumber(rep.porcentaje_avance_reportado, 0);
                const lluviaNum = toNumber(rep.horas_lluvia, 0);

                return (
                  <div
                    key={rep.id_reporte}
                    className="bg-surface border border-line rounded-xl p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-fg">
                          Reporte #{rep.id_reporte} · {rep.fecha_reporte}
                        </span>
                        <StatusBadge status={estatusUpper} />
                        {rep.porcentaje_avance_reportado !== null &&
                          rep.porcentaje_avance_reportado !== undefined && (
                            <span className="font-bold text-accent">
                              Avance físico: {avanceNum}%
                            </span>
                          )}
                        <span className="text-fg-muted">
                          · Clima: {mapClimaFromBackend(rep.clima)}
                          {lluviaNum > 0 ? ` (${lluviaNum} h de lluvia)` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!rep.firmado && isSupervisor && (
                          <button
                            type="button"
                            onClick={() => startEditReporte(rep)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line-strong text-xs cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                        )}
                        {estatusUpper === 'BORRADOR' && isSupervisor && (
                          <button
                            type="button"
                            onClick={() => void handleEnviarExistente(rep.id_reporte)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Enviar</span>
                          </button>
                        )}
                        {estatusUpper === 'ENVIADO' && !rep.firmado && isSupervisor ? (
                          <button
                            type="button"
                            onClick={() => setReportToSign(rep)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>Firmar reporte</span>
                          </button>
                        ) : rep.sello_digital ? (
                          <span className="text-[10px] font-mono text-ok-fg bg-ok-bg px-2.5 py-1 rounded">
                            {rep.sello_digital}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <p className="text-fg-soft leading-relaxed">
                      <strong>Actividades realizadas:</strong>{' '}
                      {rep.actividades_realizadas || 'Sin descripción capturada.'}
                    </p>

                    <div className="flex flex-wrap gap-2 text-[11px] text-fg-soft">
                      <span className="px-2 py-0.5 rounded bg-subtle">
                        Maquinaria: <strong>{rep.maquinaria_cantidad}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-subtle">
                        Personal: <strong>{rep.personal_cantidad}</strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-subtle">
                        Equipo: <strong>{rep.equipo_cantidad}</strong>
                      </span>
                    </div>

                    {rep.advertencia_calidad && (
                      <div className="p-2.5 rounded-lg bg-warn-bg border border-warn-line text-warn-fg text-[11px]">
                        {rep.advertencia_calidad}
                      </div>
                    )}

                    {/* Incidentes del reporte */}
                    {rep.incidentes.length > 0 && (
                      <div className="space-y-2">
                        {rep.incidentes.map((inc) => {
                          const uiStatus = mapIncidenteFromBackend(inc.clave_estatus);
                          return (
                            <div
                              key={inc.id_incidente}
                              className="p-3 rounded-lg bg-canvas border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-fg">
                                    Incidente #{inc.id_incidente}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${INCIDENCIA_LABELS[uiStatus].badge}`}
                                  >
                                    {INCIDENCIA_LABELS[uiStatus].label}
                                  </span>
                                </div>
                                <p className="text-fg-soft">{inc.suceso}</p>
                                {inc.accion_solucion && (
                                  <p className="text-[11px] text-fg-muted">
                                    Acción: {inc.accion_solucion}
                                  </p>
                                )}
                              </div>

                              {(isSupervisor || isResidente) && (
                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="text-[10px] text-fg-muted">Estatus:</label>
                                  <select
                                    aria-label="Actualizar estatus de incidencia"
                                    value={uiStatus}
                                    onChange={(e) =>
                                      void handleUpdateIncidenciaEstatus(
                                        inc.id_incidente,
                                        e.target.value as IncidenciaEstatus
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface text-[11px] font-medium cursor-pointer"
                                  >
                                    <option value="RECIENTE">Reciente / Reportada</option>
                                    <option value="EN_ATENCION">En proceso de atención</option>
                                    <option value="ATENDIDA">Atendida / Resuelta</option>
                                  </select>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Evidencias adjuntas */}
                    {rep.evidencias.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-accent">
                        <ImageIcon className="w-3.5 h-3.5" />
                        {rep.evidencias.map((ev) => (
                          <span
                            key={ev.id_evidencia}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-info-bg font-medium"
                          >
                            <span>{ev.descripcion_pie_foto ?? ev.ruta_archivo}</span>
                            {!rep.firmado && isSupervisor && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteEvidencia(ev.id_evidencia)}
                                className="hover:text-danger-fg cursor-pointer"
                                aria-label="Eliminar evidencia"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONTROL DE CALIDAD Y PRUEBAS DE LABORATORIO */}
      {subTab === 'calidad' && (
        <div className="space-y-5">
          {isSupervisor && idObra !== null && (
            <form
              onSubmit={handleCreatePruebaCalidad}
              className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-fg">
                  Registrar Prueba de Laboratorio / Control de Calidad
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Concepto de obra *</label>
                  <select
                    value={calConceptoId || String(selectedConceptos[0]?.id_obra_concepto ?? '')}
                    onChange={(e) => setCalConceptoId(e.target.value)}
                    disabled={submittingCal || selectedConceptos.length === 0}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                  >
                    {selectedConceptos.length === 0 ? (
                      <option value="">Sin conceptos en la obra</option>
                    ) : (
                      selectedConceptos.map((c) => (
                        <option key={c.id_obra_concepto} value={c.id_obra_concepto}>
                          {c.clave} · {c.descripcion.slice(0, 65)}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Tipo de ensayo *</label>
                  <select
                    value={calEnsayoId || String(tiposEnsayoCatalog[0]?.id_tipo_ensayo ?? '')}
                    onChange={(e) => setCalEnsayoId(e.target.value)}
                    disabled={submittingCal || tiposEnsayoCatalog.length === 0}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                  >
                    {tiposEnsayoCatalog.length === 0 ? (
                      <option value="">Sin tipos de ensayo configurados</option>
                    ) : (
                      tiposEnsayoCatalog.map((t) => (
                        <option key={t.id_tipo_ensayo} value={t.id_tipo_ensayo}>
                          {t.clave} · {t.nombre}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Dictamen *</label>
                  <select
                    value={calDictamen}
                    onChange={(e) => setCalDictamen(e.target.value as 'APROBADO' | 'RECHAZADO')}
                    disabled={submittingCal}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                  >
                    <option value="APROBADO">APROBADO</option>
                    <option value="RECHAZADO">RECHAZADO</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Fecha de muestreo *</label>
                  <input
                    type="date"
                    value={calFecha}
                    onChange={(e) => setCalFecha(e.target.value)}
                    disabled={submittingCal}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Valor obtenido *</label>
                  <input
                    type="text"
                    value={calValor}
                    onChange={(e) => setCalValor(e.target.value)}
                    disabled={submittingCal}
                    placeholder="Ej. 365 kg/cm² / 96% PVSM"
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">URL / archivo reporte *</label>
                  <input
                    type="text"
                    value={calUrl}
                    onChange={(e) => setCalUrl(e.target.value)}
                    disabled={submittingCal}
                    placeholder="docs/calidad/ensayo_01.pdf"
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingCal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submittingCal ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>Registrar prueba de laboratorio</span>
                </button>
              </div>
            </form>
          )}

          <div className="bg-surface border border-line rounded-xl divide-y divide-line text-xs">
            {pruebasCalidad.length === 0 ? (
              <p className="p-8 text-center text-fg-muted">
                No hay pruebas de laboratorio registradas para esta obra.
              </p>
            ) : (
              pruebasCalidad.map((p) => (
                <div
                  key={p.id_prueba}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-accent font-mono">
                        Prueba #{p.id_prueba}
                      </span>
                      <span className="font-medium text-fg">
                        {ensayoLabelMap.get(p.id_tipo_ensayo) ?? `Ensayo #${p.id_tipo_ensayo}`}
                      </span>
                      <span className="text-fg-muted">· {p.fecha_muestreo}</span>
                    </div>
                    <p className="text-[11px] text-fg-soft">
                      Concepto:{' '}
                      {conceptoLabelMap.get(p.id_obra_concepto) ?? `Concepto #${p.id_obra_concepto}`}
                    </p>
                    <p className="text-[11px] text-fg-muted font-mono">
                      Valor: {p.valor_obtenido} · Reporte: {p.url_reporte_laboratorio}
                    </p>
                  </div>

                  <StatusBadge
                    status={p.clave_dictamen === 'APROBADO' ? 'APROBADA' : 'RECHAZADA'}
                    label={p.clave_dictamen ?? `Estatus #${p.id_estatus_dictamen}`}
                  />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal nueva nota de bitácora */}
      {showNewNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !submittingNote && setShowNewNote(false)}
        >
          <form
            onSubmit={(e) => void handleCreateNoteSubmit(e, true)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 space-y-3.5 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg">
                Nueva nota de bitácora ({user?.rol})
              </h3>
              <button
                type="button"
                onClick={() => setShowNewNote(false)}
                disabled={submittingNote}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Tipo de nota permitido para tu rol
              </label>
              <select
                value={noteType}
                onChange={(e) => {
                  setNoteType(e.target.value);
                  setNoteError(null);
                }}
                disabled={submittingNote}
                className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                {allowedTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              placeholder="Asunto de la nota"
              value={asunto}
              onChange={(e) => setAsunto(e.target.value)}
              disabled={submittingNote}
              className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-canvas"
            />

            <textarea
              rows={4}
              placeholder="Redacción técnica detallada..."
              value={contenido}
              onChange={(e) => setContenido(e.target.value)}
              disabled={submittingNote}
              className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-canvas"
            />

            {/* Autorización opcional de cantidades adicionales (Residente) */}
            {isResidente && selectedConceptos.length > 0 && (
              <div className="p-3 rounded-lg bg-canvas border border-line space-y-2 text-xs">
                <p className="text-[10px] font-semibold uppercase text-fg-muted">
                  Opcional: Autorizar cantidad adicional en concepto
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={adicionalConceptoId}
                    onChange={(e) => setAdicionalConceptoId(e.target.value)}
                    disabled={submittingNote}
                    className="px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface cursor-pointer"
                  >
                    <option value="">— Sin cantidad adicional —</option>
                    {selectedConceptos.map((c) => (
                      <option key={c.id_obra_concepto} value={c.id_obra_concepto}>
                        {c.clave} ({c.unidad})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={!adicionalConceptoId || submittingNote}
                    placeholder="Cantidad adicional"
                    value={adicionalCantidad}
                    onKeyDown={blockNegativeKey}
                    onChange={(e) => setAdicionalCantidad(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface disabled:opacity-50"
                  />
                </div>
              </div>
            )}

            <FileDropzone
              files={noteFiles}
              onChange={setNoteFiles}
              maxFiles={6}
              minFiles={isAvisoTerminacion ? BUSINESS_CONSTANTS.MIN_FOTOS_TERMINACION : 0}
              imagesOnly={isAvisoTerminacion}
              helperText={
                isAvisoTerminacion
                  ? 'Aviso de Terminación: obligatorio adjuntar mínimo 6 fotografías (JPG o PNG, máx. 10 MB c/u).'
                  : 'Evidencias opcionales (PDF, JPG, PNG · máx. 10 MB c/u)'
              }
            />

            {noteError && (
              <p className="text-xs text-danger-fg font-medium">{noteError}</p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={submittingNote}
                onClick={() => setShowNewNote(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submittingNote}
                onClick={(e) => void handleCreateNoteSubmit(e, false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong text-fg-soft hover:bg-subtle cursor-pointer disabled:opacity-50"
              >
                Guardar sin firmar
              </button>
              <button
                type="submit"
                disabled={submittingNote}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-lg bg-brand text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingNote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Guardar y firmar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmActionModal
        open={notaToSign !== null}
        title={
          (notaToSign?.clave_tipo_nota ?? '').toUpperCase() === 'CIERRE'
            ? 'Confirmar cierre definitivo de bitácora'
            : `Firmar Nota N.º ${notaToSign?.consecutivo_nota ?? ''}`
        }
        description={
          pendingNoteSignAfterCreate
            ? 'La nota fue registrada en el servidor. Estampa tu firma electrónica para sellarla con SHA-256 de forma inmutable.'
            : 'Una vez estampada tu firma electrónica, la nota y sus evidencias quedarán inalterables (RNF-SEG-02).'
        }
        confirmLabel="Estampar firma"
        tone={(notaToSign?.clave_tipo_nota ?? '').toUpperCase() === 'CIERRE' ? 'danger' : 'brand'}
        requireSignature
        onCancel={() => {
          setNotaToSign(null);
          setPendingNoteSignAfterCreate(false);
        }}
        onConfirm={(payload) => void handleConfirmNoteSign(payload)}
      />

      <ConfirmActionModal
        open={reportToSign !== null}
        title={`Firmar Reporte Diario #${reportToSign?.id_reporte ?? ''}`}
        description={`Al firmar el reporte del ${reportToSign?.fecha_reporte}, quedará inmutable y el Avance Físico Real oficial se actualizará a ${toNumber(
          reportToSign?.porcentaje_avance_reportado,
          0
        )}% (RN-SUP-03.5).`}
        confirmLabel="Firmar reporte"
        requireSignature
        onCancel={() => setReportToSign(null)}
        onConfirm={(payload) => void handleConfirmReporteSign(payload)}
      />
    </div>
  );
};
