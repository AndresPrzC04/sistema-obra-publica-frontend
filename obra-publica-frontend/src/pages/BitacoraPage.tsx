import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  FlaskConical,
  Plus,
  Pencil,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Send,
  Camera,
  Loader2,
  RefreshCw,
  ShieldAlert,
  AlertTriangle,
  Download,
  FolderOpen,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useObra } from '../hooks/useObra';
import { useToast } from '../hooks/useToast';
import { OPERATIONAL_SIGNER_ROLES } from '../types/obra.types';
import { StatusBadge, type BadgeVariant } from '../components/common/StatusBadge';
import { SatFirmaModal, type SatFirmaPayload } from '../components/common/SatFirmaModal';
import { BitacoraNotaModal } from '../components/obra/BitacoraNotaModal';
import { ReporteDiarioFormCard } from '../components/obra/ReporteDiarioFormCard';
import { PruebaCalidadFormCard } from '../components/obra/PruebaCalidadFormCard';
import {
  bitacoraService,
  type BackendBitacoraNota,
  type BackendPruebaCalidad,
  type BackendReporteDiario,
  type IncidenteEstatusBackend,
} from '../services/bitacora.service';
import {
  adminService,
  type BackendTipoEnsayo,
  type BackendTipoNotaBitacora,
} from '../services/admin.service';
import {
  obrasService,
  type BackendConceptoObra,
} from '../services/obras.service';
import { triggerBlobDownload } from '../utils/excelExport';
import { formatDateTimeLocal } from '../utils/formatters';

type SubTabId = 'notas' | 'reportes' | 'calidad';
const PAGE_SIZE = 20;
const MIN_FOTOS_REPORTE_DIARIO = 5;

function getMinFotosForNota(clave?: string | null): number {
  const upper = (clave ?? '').trim().toUpperCase();
  return upper.includes('TERMINACION') ? 6 : 0;
}

function getFileDisplayName(ruta?: string | null, fallback = 'archivo'): string {
  if (!ruta) return fallback;
  const parts = ruta.split(/[\\/]/);
  return parts[parts.length - 1] || fallback;
}

const INCIDENCIA_BADGE: Record<IncidenteEstatusBackend, { label: string; cls: string }> = {
  CREADO: { label: 'CREADO (Rojo)', cls: 'bg-danger-bg text-danger-fg border-danger-line' },
  EMITIDO: { label: 'EMITIDO (Ámbar)', cls: 'bg-warn-bg text-warn-fg border-warn-line' },
  ATENDIDO: { label: 'ATENDIDO (Verde)', cls: 'bg-ok-bg text-ok-fg border-ok-line' },
};

type SatSignTarget =
  | { kind: 'NOTA'; nota: BackendBitacoraNota }
  | { kind: 'REPORTE'; reporte: BackendReporteDiario };

interface BitacoraPageProps {
  onNavigateSection?: (section: string) => void;
}

export const BitacoraPage: React.FC<BitacoraPageProps> = ({ onNavigateSection }) => {
  const { user } = useAuth();
  const { selectedObra, hasSelectedObra } = useObra();
  const { notifySuccess, notifyError } = useToast();
  const [downloadingDocKey, setDownloadingDocKey] = useState<string | null>(null);
  const [deletingEvidenciaId, setDeletingEvidenciaId] = useState<number | null>(null);

  const idObraNum = useMemo(() => {
    const id = selectedObra.idObra ?? Number(selectedObra.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [selectedObra.id, selectedObra.idObra]);

  const isOperationalRole =
    user !== null && (OPERATIONAL_SIGNER_ROLES as readonly string[]).includes(user.rol);
  const isSupervisor = user?.rol === 'SUPERVISOR';
  const isDirectivo = user?.rol === 'DIRECTIVO';

  const [subTab, setSubTab] = useState<SubTabId>('notas');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Catálogos auxiliares
  const [tiposNota, setTiposNota] = useState<BackendTipoNotaBitacora[]>([]);
  const [tiposEnsayo, setTiposEnsayo] = useState<BackendTipoEnsayo[]>([]);
  const [conceptos, setConceptos] = useState<BackendConceptoObra[]>([]);

  // --- Tab 1: Notas paginadas (skip/limit=20) ---
  const [notas, setNotas] = useState<BackendBitacoraNota[]>([]);
  const [notasPage, setNotasPage] = useState(1);
  const [showNotaModal, setShowNotaModal] = useState(false);
  const [editingNota, setEditingNota] = useState<BackendBitacoraNota | null>(null);

  // --- Tab 2: Reportes Diarios paginados (skip/limit=20) ---
  const [reportes, setReportes] = useState<BackendReporteDiario[]>([]);
  const [reportesPage, setReportesPage] = useState(1);
  const [editingReporte, setEditingReporte] = useState<BackendReporteDiario | null>(null);
  const [busyReporteId, setBusyReporteId] = useState<number | null>(null);

  // --- Tab 3: Control de Calidad y Pruebas de Laboratorio ---
  const [pruebas, setPruebas] = useState<BackendPruebaCalidad[]>([]);

  // Firma SAT compartida (notas y reportes diarios)
  const [satTarget, setSatTarget] = useState<SatSignTarget | null>(null);

  const loadAllBitacoraData = useCallback(async () => {
    if (!idObraNum) {
      setNotas([]);
      setReportes([]);
      setPruebas([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [notasRes, reportesRes, pruebasRes, tiposNotaRes, tiposEnsayoRes, conceptosRes] =
        await Promise.all([
          bitacoraService.listNotas(idObraNum, (notasPage - 1) * PAGE_SIZE, PAGE_SIZE),
          bitacoraService.listReportesDiarios(
            idObraNum,
            (reportesPage - 1) * PAGE_SIZE,
            PAGE_SIZE
          ),
          bitacoraService.listPruebasCalidad(idObraNum).catch(() => [] as BackendPruebaCalidad[]),
          adminService
            .listTiposNotaBitacora()
            .catch(() => [] as BackendTipoNotaBitacora[]),
          adminService.listTiposEnsayo().catch(() => [] as BackendTipoEnsayo[]),
          obrasService.listConceptosObra(idObraNum).catch(() => [] as BackendConceptoObra[]),
        ]);

      setNotas(notasRes);
      setReportes(reportesRes);
      setPruebas(pruebasRes);
      setTiposNota(tiposNotaRes);
      setTiposEnsayo(tiposEnsayoRes);
      setConceptos(conceptosRes);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la bitácora y reportes diarios desde el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [idObraNum, notasPage, reportesPage]);

  useEffect(() => {
    let cancelled = false;
    if (!idObraNum) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setNotas([]);
          setReportes([]);
          setPruebas([]);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      bitacoraService.listNotas(idObraNum, (notasPage - 1) * PAGE_SIZE, PAGE_SIZE),
      bitacoraService.listReportesDiarios(
        idObraNum,
        (reportesPage - 1) * PAGE_SIZE,
        PAGE_SIZE
      ),
      bitacoraService.listPruebasCalidad(idObraNum).catch(() => [] as BackendPruebaCalidad[]),
      adminService.listTiposNotaBitacora().catch(() => [] as BackendTipoNotaBitacora[]),
      adminService.listTiposEnsayo().catch(() => [] as BackendTipoEnsayo[]),
      obrasService.listConceptosObra(idObraNum).catch(() => [] as BackendConceptoObra[]),
    ])
      .then(([notasRes, reportesRes, pruebasRes, tiposNotaRes, tiposEnsayoRes, conceptosRes]) => {
        if (cancelled) return;
        setNotas(notasRes);
        setReportes(reportesRes);
        setPruebas(pruebasRes);
        setTiposNota(tiposNotaRes);
        setTiposEnsayo(tiposEnsayoRes);
        setConceptos(conceptosRes);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la bitácora y reportes diarios desde el servidor.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idObraNum, notasPage, reportesPage]);

  const conceptosById = useMemo(() => {
    const map: Record<number, BackendConceptoObra> = {};
    for (const c of conceptos) map[c.id_obra_concepto] = c;
    return map;
  }, [conceptos]);

  const ensayosById = useMemo(() => {
    const map: Record<number, BackendTipoEnsayo> = {};
    for (const e of tiposEnsayo) map[e.id_tipo_ensayo] = e;
    return map;
  }, [tiposEnsayo]);

  // --- Firmar Nota o Reporte Diario con SatFirmaModal ---
  const handleConfirmSatFirma = async (payload: SatFirmaPayload) => {
    if (!satTarget) return;

    if (satTarget.kind === 'NOTA') {
      const signed = await bitacoraService.firmarNota(satTarget.nota.id_nota, {
        correo_confirmacion: payload.correo_confirmacion,
        password_confirmacion: payload.password_confirmacion,
      });
      notifySuccess(
        'Firmar nota de bitácora',
        `Firma SAT estampada en Nota N.º ${signed.consecutivo_nota} (${signed.firmas.length}/3 firmas).`
      );
    } else if (satTarget.kind === 'REPORTE') {
      const signed = await bitacoraService.firmarReporteDiario(satTarget.reporte.id_reporte, {
        correo_confirmacion: payload.correo_confirmacion,
        password_confirmacion: payload.password_confirmacion,
      });
      notifySuccess(
        'Firmar reporte diario',
        `Reporte del ${signed.fecha_reporte} sellado con firma electrónica SAT.`
      );
    }

    setSatTarget(null);
    await loadAllBitacoraData();
  };

  const handleEnviarReporte = async (rep: BackendReporteDiario) => {
    if (rep.evidencias.length < MIN_FOTOS_REPORTE_DIARIO) {
      const msg = `El reporte del ${rep.fecha_reporte} tiene ${rep.evidencias.length} / ${MIN_FOTOS_REPORTE_DIARIO} fotos mínimas. Adjunta al menos ${MIN_FOTOS_REPORTE_DIARIO} fotografías (editando el borrador) antes de enviarlo.`;
      setErrorMsg(msg);
      notifyError('Enviar reporte diario', msg);
      return;
    }

    setBusyReporteId(rep.id_reporte);
    try {
      const updated = await bitacoraService.enviarReporteDiario(rep.id_reporte);
      notifySuccess(
        'Enviar reporte diario',
        `Reporte del ${updated.fecha_reporte} enviado (listo para firma SAT).`
      );
      await loadAllBitacoraData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo enviar el reporte diario.';
      setErrorMsg(msg);
      notifyError('Enviar reporte diario', msg);
    } finally {
      setBusyReporteId(null);
    }
  };

  const handleOpenFirmaReporte = (rep: BackendReporteDiario) => {
    if (rep.evidencias.length < MIN_FOTOS_REPORTE_DIARIO) {
      const msg = `El reporte del ${rep.fecha_reporte} tiene ${rep.evidencias.length} / ${MIN_FOTOS_REPORTE_DIARIO} fotos mínimas. Adjunta al menos ${MIN_FOTOS_REPORTE_DIARIO} fotografías antes de firmarlo.`;
      setErrorMsg(msg);
      notifyError('Firmar reporte diario', msg);
      return;
    }
    setSatTarget({ kind: 'REPORTE', reporte: rep });
  };

  const handleDownloadBitacoraFile = async (
    categoria: 'EVIDENCIA' | 'PRUEBA_CALIDAD',
    idDocumento: number,
    fallbackName: string
  ) => {
    if (!idObraNum) return;
    const key = `${categoria}-${idDocumento}`;
    setDownloadingDocKey(key);
    try {
      const { blob, fileName } = await obrasService.downloadDocumentoObra(
        idObraNum,
        categoria,
        idDocumento
      );
      const resolvedName = fileName || fallbackName;
      triggerBlobDownload(blob, resolvedName);
      notifySuccess('Descargar archivo', `Archivo "${resolvedName}" descargado.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el archivo desde el servidor.';
      setErrorMsg(msg);
      notifyError('Descargar archivo', msg);
    } finally {
      setDownloadingDocKey(null);
    }
  };

  const handleDeleteEvidenciaReporte = async (idEvidencia: number) => {
    setDeletingEvidenciaId(idEvidencia);
    try {
      await bitacoraService.deleteEvidencia(idEvidencia);
      setEditingReporte((prev) =>
        prev
          ? {
              ...prev,
              evidencias: prev.evidencias.filter((ev) => ev.id_evidencia !== idEvidencia),
            }
          : null
      );
      notifySuccess('Quitar fotografía', 'Fotografía eliminada del borrador del reporte.');
      await loadAllBitacoraData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la fotografía del reporte diario.';
      setErrorMsg(msg);
      notifyError('Quitar fotografía', msg);
    } finally {
      setDeletingEvidenciaId(null);
    }
  };

  const globalAdvertenciasCalidad = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const n of notas) {
      for (const adv of n.advertencias_calidad) {
        const clean = adv.trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          list.push(clean);
        }
      }
    }
    for (const r of reportes) {
      for (const adv of r.advertencias_calidad) {
        const clean = adv.trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          list.push(clean);
        }
      }
    }
    if (list.length === 0) {
      const rechazadas = pruebas.filter(
        (p) => (p.clave_dictamen ?? '').toUpperCase() === 'RECHAZADO'
      );
      if (rechazadas.length > 0) {
        list.push(
          `Existen ${rechazadas.length} prueba(s) de laboratorio con dictamen RECHAZADO en esta obra.`
        );
      }
    }
    return list;
  }, [notas, reportes, pruebas]);

  const handleUpdateIncidente = async (
    idIncidente: number,
    nuevoEstatus: IncidenteEstatusBackend
  ) => {
    try {
      await bitacoraService.updateIncidenteEstatus(idIncidente, {
        clave_estatus: nuevoEstatus,
      });
      notifySuccess(
        'Actualizar incidente',
        `Estatus del incidente #${idIncidente} actualizado a ${nuevoEstatus}.`
      );
      await loadAllBitacoraData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo actualizar el estatus del incidente.';
      setErrorMsg(msg);
      notifyError('Actualizar incidente', msg);
    }
  };

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {hasSelectedObra
              ? `${selectedObra.nombre} · Bitácora multifirma, Supervisión y Calidad`
              : 'Bitácora, Reportes Diarios y Control de Calidad'}
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Bitácora electrónica, Reportes y Calidad
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAllBitacoraData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {subTab === 'notas' && isOperationalRole && !isDirectivo && (
            <button
              type="button"
              disabled={!idObraNum}
              onClick={() => {
                setEditingNota(null);
                setShowNotaModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva nota de bitácora</span>
            </button>
          )}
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
              Advertencia de pruebas de laboratorio rechazadas en la obra:
            </p>
            <ul className="list-disc pl-4 text-[11px] space-y-0.5">
              {globalAdvertenciasCalidad.map((adv, idx) => (
                <li key={idx}>{adv}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Pestañas internas */}
      <div className="border-b border-line flex items-center gap-5 overflow-x-auto text-xs">
        <button
          type="button"
          onClick={() => setSubTab('notas')}
          className={`inline-flex items-center gap-1.5 pb-3 border-b-2 whitespace-nowrap font-semibold cursor-pointer ${
            subTab === 'notas'
              ? 'border-brand text-accent'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Bitácora multifirma ({notas.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('reportes')}
          className={`inline-flex items-center gap-1.5 pb-3 border-b-2 whitespace-nowrap font-semibold cursor-pointer ${
            subTab === 'reportes'
              ? 'border-brand text-accent'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Reportes Diarios ({reportes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('calidad')}
          className={`inline-flex items-center gap-1.5 pb-3 border-b-2 whitespace-nowrap font-semibold cursor-pointer ${
            subTab === 'calidad'
              ? 'border-brand text-accent'
              : 'border-transparent text-fg-muted hover:text-fg'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
          <span>Pruebas de Laboratorio ({pruebas.length})</span>
        </button>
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
            className="underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* TAB 1: BITÁCORA ELECTRÓNICA MULTIFIRMA */}
      {subTab === 'notas' && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-surface border border-line rounded-xl p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
              <Loader2 className="w-5 h-5 animate-spin text-accent" />
              <span>Consultando notas de bitácora...</span>
            </div>
          ) : !idObraNum ? (
            <div className="bg-surface border border-line rounded-xl p-10 text-center text-xs text-fg-muted">
              Selecciona una obra en &quot;Mis Obras&quot; para consultar su bitácora.
            </div>
          ) : notas.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl p-10 text-center text-xs text-fg-muted">
              No hay notas registradas en la página {notasPage} de la bitácora.
            </div>
          ) : (
            <div className="space-y-3">
              {notas.map((nota) => {
                const firmasCount = nota.firmas.length;
                const isAuthor = user !== null && nota.id_usuario === user.id;
                const canEdit = isAuthor && firmasCount === 0 && !isDirectivo;
                const userAlreadySigned =
                  user !== null && nota.firmas.some((f) => f.id_usuario === user.id);
                const canSign = isOperationalRole && !userAlreadySigned && !isDirectivo;

                return (
                  <article
                    key={nota.id_nota}
                    className="bg-surface border border-line rounded-xl p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-accent">
                          Nota N.º {nota.consecutivo_nota}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                          {nota.clave_tipo_nota ?? `TIPO #${nota.id_tipo_nota}`}
                        </span>
                        <span className="text-[11px] text-fg-muted">
                          · {formatDateTimeLocal(nota.fecha_registro)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                            firmasCount >= 3
                              ? 'bg-ok-bg text-ok-fg border-ok-line'
                              : firmasCount > 0
                              ? 'bg-info-bg text-info-fg border-info-line'
                              : 'bg-warn-bg text-warn-fg border-warn-line'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{firmasCount}/3 firmas</span>
                        </span>

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNota(nota);
                              setShowNotaModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-semibold text-fg-soft cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                        )}

                        {canSign && (
                          <button
                            type="button"
                            onClick={() => setSatTarget({ kind: 'NOTA', nota })}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-brand hover:bg-brand-hover text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Firmar nota (SAT)</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="text-sm font-semibold text-fg">{nota.asunto}</h3>
                    <p className="text-fg-soft leading-relaxed whitespace-pre-wrap">
                      {nota.descripcion}
                    </p>

                    {/* Lista de firmas estampadas */}
                    <div className="p-3 rounded-lg bg-canvas border border-line space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-fg">
                          Multifirma electrónica ({firmasCount}/3 perfiles operativos)
                        </span>
                        <span className="text-fg-muted">
                          {firmasCount > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" /> Inmutable tras primera firma
                            </span>
                          ) : (
                            'Editable por autor hasta primera firma'
                          )}
                        </span>
                      </div>

                      <div className="h-1.5 bg-subtle rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            firmasCount >= 3 ? 'bg-ok-solid' : 'bg-brand'
                          }`}
                          style={{ width: `${Math.min(100, (firmasCount / 3) * 100)}%` }}
                        />
                      </div>

                      {nota.firmas.length === 0 ? (
                        <p className="text-[11px] text-fg-muted">
                          Sin firmas estampadas aún. Residente, Supervisor y Superintendente pueden
                          firmar esta nota.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          {nota.firmas.map((f) => (
                            <div
                              key={f.id_firma}
                              className="p-2.5 rounded-lg bg-ok-bg/40 border border-ok-line space-y-0.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-semibold text-fg truncate">
                                  {f.nombre_usuario
                                    ? `${f.nombre_usuario}${f.rol_usuario ? ` (${f.rol_usuario})` : ''}`
                                    : `Usuario #${f.id_usuario}`}
                                </span>
                                <CheckCircle2 className="w-3.5 h-3.5 text-ok-fg shrink-0" />
                              </div>
                              <p className="text-[10px] text-fg-muted">
                                {formatDateTimeLocal(f.fecha_firma)}
                              </p>
                              <p
                                className="text-[9px] font-mono text-ok-fg truncate"
                                title={f.sello_digital}
                              >
                                {f.sello_digital}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Evidencias adjuntas e indicador de fotos mínimas */}
                    {(() => {
                      const minFotosNota = getMinFotosForNota(nota.clave_tipo_nota);
                      const fotosActuales = nota.evidencias.length;
                      if (fotosActuales === 0 && minFotosNota === 0) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                          {minFotosNota > 0 && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                fotosActuales >= minFotosNota
                                  ? 'bg-ok-bg text-ok-fg'
                                  : 'bg-warn-bg text-warn-fg'
                              }`}
                            >
                              <Camera className="w-3 h-3" />
                              <span>
                                {fotosActuales} / {minFotosNota} fotos mínimas
                              </span>
                            </span>
                          )}
                          {fotosActuales > 0 && (
                            <>
                              <span className="inline-flex items-center gap-1 font-semibold text-accent">
                                <Camera className="w-3.5 h-3.5" />
                                {fotosActuales} evidencia(s):
                              </span>
                              {nota.evidencias.map((ev) => {
                                const docKey = `EVIDENCIA-${ev.id_evidencia}`;
                                const label =
                                  ev.descripcion_pie_foto ||
                                  getFileDisplayName(ev.ruta_archivo, `evidencia_${ev.id_evidencia}`);
                                return (
                                  <button
                                    key={ev.id_evidencia}
                                    type="button"
                                    disabled={downloadingDocKey === docKey}
                                    onClick={() =>
                                      void handleDownloadBitacoraFile(
                                        'EVIDENCIA',
                                        ev.id_evidencia,
                                        getFileDisplayName(ev.ruta_archivo, `evidencia_${ev.id_evidencia}`)
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-line-strong bg-canvas hover:border-brand text-accent font-medium text-[10px] cursor-pointer disabled:opacity-50"
                                  >
                                    {downloadingDocKey === docKey ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    <span className="truncate max-w-48">{label}</span>
                                  </button>
                                );
                              })}
                              {onNavigateSection && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateSection('cierre')}
                                  className="inline-flex items-center gap-1 text-[10px] font-medium text-fg-muted hover:text-accent hover:underline cursor-pointer"
                                >
                                  <FolderOpen className="w-3 h-3" />
                                  <span>Ver en Documentos</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </article>
                );
              })}
            </div>
          )}

          {/* Paginación real servidor (limit=20) */}
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>
              Página {notasPage} · {notas.length} nota(s) en lote (máx. {PAGE_SIZE})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={notasPage === 1 || loading}
                onClick={() => {
                  setLoading(true);
                  setNotasPage((p) => Math.max(1, p - 1));
                }}
                className="px-3 py-1.5 rounded-lg border border-line-strong disabled:opacity-40 cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={notas.length < PAGE_SIZE || loading}
                onClick={() => {
                  setLoading(true);
                  setNotasPage((p) => p + 1);
                }}
                className="px-3 py-1.5 rounded-lg border border-line-strong disabled:opacity-40 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REPORTES DIARIOS DE SUPERVISIÓN (BORRADOR -> ENVIADO -> FIRMADO) */}
      {subTab === 'reportes' && (
        <div className="space-y-5">
          {isSupervisor && idObraNum && (
            <ReporteDiarioFormCard
              idObra={idObraNum}
              editingReporte={editingReporte}
              downloadingDocKey={downloadingDocKey}
              deletingEvidenciaId={deletingEvidenciaId}
              onCancelEdit={() => setEditingReporte(null)}
              onDownloadEvidencia={(idEvidencia, fallbackName) =>
                void handleDownloadBitacoraFile('EVIDENCIA', idEvidencia, fallbackName)
              }
              onDeleteEvidencia={(idEvidencia) =>
                void handleDeleteEvidenciaReporte(idEvidencia)
              }
              onSaved={loadAllBitacoraData}
              onError={(msg) => setErrorMsg(msg)}
            />
          )}

          {/* Historial de Reportes Diarios */}
          {reportes.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl p-10 text-center text-xs text-fg-muted">
              No hay reportes diarios registrados en la página {reportesPage}.
            </div>
          ) : (
            <div className="space-y-3">
              {reportes.map((rep) => {
                const isBorrador = rep.estatus_reporte === 'BORRADOR';
                const isEnviado = rep.estatus_reporte === 'ENVIADO';
                const isBusy = busyReporteId === rep.id_reporte;

                return (
                  <article
                    key={rep.id_reporte}
                    className="bg-surface border border-line rounded-xl p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-fg">
                          Reporte Diario · {rep.fecha_reporte}
                        </span>
                        <StatusBadge status={rep.estatus_reporte as BadgeVariant} />
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            rep.evidencias.length >= MIN_FOTOS_REPORTE_DIARIO
                              ? 'bg-ok-bg text-ok-fg'
                              : 'bg-warn-bg text-warn-fg'
                          }`}
                        >
                          <Camera className="w-3 h-3" />
                          <span>
                            {rep.evidencias.length} / {MIN_FOTOS_REPORTE_DIARIO} fotos mínimas
                          </span>
                        </span>
                        <span className="text-fg-muted">
                          · Clima: {rep.clima ?? 'Sin capturar'}
                          {Number(rep.horas_lluvia) > 0
                            ? ` (${rep.horas_lluvia} h lluvia)`
                            : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isSupervisor && !rep.firmado && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setEditingReporte(rep)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line-strong hover:border-brand font-medium cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                        )}
                        {isSupervisor && isBorrador && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleEnviarReporte(rep)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>Enviar</span>
                          </button>
                        )}
                        {isSupervisor && isEnviado && !rep.firmado && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleOpenFirmaReporte(rep)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-ok-solid hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Firmar reporte (SAT)</span>
                          </button>
                        )}
                        {rep.sello_digital && (
                          <span className="text-[10px] font-mono text-ok-fg bg-ok-bg px-2.5 py-1 rounded truncate max-w-52">
                            {rep.sello_digital}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3 rounded-lg bg-canvas border border-line text-[11px]">
                      <div>
                        <span className="text-fg-muted block">Físico reportado</span>
                        <strong className="text-accent">
                          {rep.porcentaje_avance_reportado ?? 0}%
                        </strong>
                      </div>
                      <div>
                        <span className="text-fg-muted block">Financiero actual</span>
                        <strong className="text-ok-fg">
                          {Number(rep.porcentaje_financiero_actual).toFixed(1)}%
                        </strong>
                      </div>
                      <div>
                        <span className="text-fg-muted block">Maquinaria</span>
                        <strong>{rep.maquinaria_cantidad}</strong>
                      </div>
                      <div>
                        <span className="text-fg-muted block">Equipo</span>
                        <strong>{rep.equipo_cantidad}</strong>
                      </div>
                      <div>
                        <span className="text-fg-muted block">Personal</span>
                        <strong>{rep.personal_cantidad}</strong>
                      </div>
                    </div>

                    {rep.actividades_realizadas && (
                      <p className="text-fg-soft leading-relaxed">
                        <strong>Actividades:</strong> {rep.actividades_realizadas}
                      </p>
                    )}

                    {/* Incidentes con semáforo CREADO / EMITIDO / ATENDIDO */}
                    {rep.incidentes.length > 0 && (
                      <div className="space-y-2">
                        {rep.incidentes.map((inc) => {
                          const clave = (inc.clave_estatus as IncidenteEstatusBackend) || 'CREADO';
                          const meta = INCIDENCIA_BADGE[clave] ?? INCIDENCIA_BADGE.CREADO;
                          return (
                            <div
                              key={inc.id_incidente}
                              className="p-3 rounded-lg bg-canvas border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.cls}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="font-semibold text-fg">{inc.suceso}</span>
                                </div>
                                {inc.accion_solucion && (
                                  <p className="text-[11px] text-fg-muted">
                                    Acción: {inc.accion_solucion}
                                  </p>
                                )}
                              </div>

                              {isOperationalRole && !isDirectivo && (
                                <select
                                  aria-label={`Cambiar estatus incidente ${inc.id_incidente}`}
                                  value={clave}
                                  onChange={(e) =>
                                    void handleUpdateIncidente(
                                      inc.id_incidente,
                                      e.target.value as IncidenteEstatusBackend
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface text-[11px] font-medium cursor-pointer shrink-0"
                                >
                                  <option value="CREADO">CREADO</option>
                                  <option value="EMITIDO">EMITIDO</option>
                                  <option value="ATENDIDO">ATENDIDO</option>
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {/* Evidencias fotográficas del reporte diario (clicables) */}
                    {rep.evidencias.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-accent">
                          <Camera className="w-3.5 h-3.5" />
                          {rep.evidencias.length} fotografía(s):
                        </span>
                        {rep.evidencias.map((ev) => {
                          const docKey = `EVIDENCIA-${ev.id_evidencia}`;
                          const label =
                            ev.descripcion_pie_foto ||
                            getFileDisplayName(ev.ruta_archivo, `foto_${ev.id_evidencia}`);
                          return (
                            <button
                              key={ev.id_evidencia}
                              type="button"
                              disabled={downloadingDocKey === docKey}
                              onClick={() =>
                                void handleDownloadBitacoraFile(
                                  'EVIDENCIA',
                                  ev.id_evidencia,
                                  getFileDisplayName(ev.ruta_archivo, `foto_${ev.id_evidencia}`)
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-line-strong bg-canvas hover:border-brand text-accent font-medium text-[10px] cursor-pointer disabled:opacity-50"
                            >
                              {downloadingDocKey === docKey ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span className="truncate max-w-44">{label}</span>
                            </button>
                          );
                        })}
                        {onNavigateSection && (
                          <button
                            type="button"
                            onClick={() => onNavigateSection('cierre')}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-fg-muted hover:text-accent hover:underline cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Ver en Documentos</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>
              Página {reportesPage} · {reportes.length} reporte(s) en lote (máx. {PAGE_SIZE})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={reportesPage === 1 || loading}
                onClick={() => {
                  setLoading(true);
                  setReportesPage((p) => Math.max(1, p - 1));
                }}
                className="px-3 py-1.5 rounded-lg border border-line-strong disabled:opacity-40 cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={reportes.length < PAGE_SIZE || loading}
                onClick={() => {
                  setLoading(true);
                  setReportesPage((p) => p + 1);
                }}
                className="px-3 py-1.5 rounded-lg border border-line-strong disabled:opacity-40 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CONTROL DE CALIDAD Y PRUEBAS DE LABORATORIO */}
      {subTab === 'calidad' && (
        <div className="space-y-5">
          {isSupervisor && idObraNum && (
            <PruebaCalidadFormCard
              conceptos={conceptos}
              tiposEnsayo={tiposEnsayo}
              onUploaded={loadAllBitacoraData}
              onError={(msg) => setErrorMsg(msg)}
            />
          )}

          {/* Listado de pruebas registradas */}
          <div className="bg-surface border border-line rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between text-xs">
              <span className="font-semibold text-fg">
                Pruebas de laboratorio registradas ({pruebas.length})
              </span>
              <span className="text-fg-muted text-[11px]">
                Dictámenes y reportes oficiales en PDF
              </span>
            </div>

            {pruebas.length === 0 ? (
              <div className="p-8 text-center text-xs text-fg-muted">
                Aún no hay pruebas de laboratorio registradas para esta obra.
              </div>
            ) : (
              <div className="divide-y divide-line text-xs">
                {pruebas.map((p) => {
                  const isRechazada = (p.clave_dictamen ?? '').toUpperCase() === 'RECHAZADO';
                  const conc = conceptosById[p.id_obra_concepto];
                  const ens = ensayosById[p.id_tipo_ensayo];
                  return (
                    <div
                      key={p.id_prueba}
                      className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                        isRechazada ? 'bg-danger-bg/35' : ''
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-accent">
                            {conc?.clave_concepto ?? `Concepto #${p.id_obra_concepto}`}
                          </span>
                          <span className="font-semibold text-fg">
                            {ens?.nombre ?? `Ensayo #${p.id_tipo_ensayo}`}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              isRechazada
                                ? 'bg-danger-bg text-danger-fg'
                                : 'bg-ok-bg text-ok-fg'
                            }`}
                          >
                            {p.clave_dictamen ?? 'DICTAMINADA'}
                          </span>
                        </div>
                        <p className="text-[11px] text-fg-muted">
                          Muestreo: <strong>{p.fecha_muestreo}</strong> · Resultado:{' '}
                          <strong className="text-fg">{p.valor_obtenido}</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={downloadingDocKey === `PRUEBA_CALIDAD-${p.id_prueba}`}
                          onClick={() =>
                            void handleDownloadBitacoraFile(
                              'PRUEBA_CALIDAD',
                              p.id_prueba,
                              getFileDisplayName(
                                p.url_reporte_laboratorio,
                                `prueba_laboratorio_${p.fecha_muestreo}.pdf`
                              )
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line-strong bg-canvas hover:border-brand text-[11px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                        >
                          {downloadingDocKey === `PRUEBA_CALIDAD-${p.id_prueba}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span className="truncate max-w-48">
                            {getFileDisplayName(p.url_reporte_laboratorio, 'Reporte PDF')}
                          </span>
                        </button>
                        {onNavigateSection && (
                          <button
                            type="button"
                            onClick={() => onNavigateSection('cierre')}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-fg-muted hover:text-accent hover:underline cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Ver en Documentos</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Nota de Bitácora */}
      {idObraNum && (
        <BitacoraNotaModal
          open={showNotaModal}
          idObra={idObraNum}
          tiposNota={tiposNota}
          conceptos={conceptos}
          editingNota={editingNota}
          onClose={() => {
            setShowNotaModal(false);
            setEditingNota(null);
          }}
          onSaved={() => void loadAllBitacoraData()}
        />
      )}

      {/* Modal Firma SAT (Notas y Reportes Diarios) */}
      <SatFirmaModal
        open={satTarget !== null}
        title={
          satTarget?.kind === 'NOTA'
            ? `Estampar firma SAT en Nota N.º ${satTarget.nota.consecutivo_nota}`
            : satTarget?.kind === 'REPORTE'
            ? `Firmar Reporte Diario del ${satTarget.reporte.fecha_reporte}`
            : ''
        }
        description={
          satTarget?.kind === 'NOTA'
            ? 'Al estampar tu firma electrónica SAT la nota quedará registrada de manera inmutable bajo tu identidad.'
            : 'Al firmar el reporte diario el avance físico reportado quedará consolidado oficialmente en la obra.'
        }
        summaryItems={
          satTarget?.kind === 'NOTA'
            ? [
                { label: 'Nota', value: `N.º ${satTarget.nota.consecutivo_nota}` },
                { label: 'Asunto', value: satTarget.nota.asunto },
                { label: 'Firmas previas', value: `${satTarget.nota.firmas.length}/3` },
              ]
            : satTarget?.kind === 'REPORTE'
            ? [
                { label: 'Fecha', value: satTarget.reporte.fecha_reporte },
                {
                  label: 'Avance físico reportado',
                  value: `${satTarget.reporte.porcentaje_avance_reportado ?? 0}%`,
                },
                { label: 'Clima', value: satTarget.reporte.clima ?? 'Sin dato' },
              ]
            : []
        }
        warningMessages={
          satTarget?.kind === 'NOTA'
            ? satTarget.nota.advertencias_calidad
            : satTarget?.kind === 'REPORTE'
            ? satTarget.reporte.advertencias_calidad
            : []
        }
        confirmLabel="Confirmar y firmar (SAT)"
        onCancel={() => setSatTarget(null)}
        onSign={handleConfirmSatFirma}
      />
    </div>
  );
};
