import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  CheckCircle2,
  FolderOpen,
  FileSignature,
  Shield,
  Plus,
  Pencil,
  Trash2,
  ShieldAlert,
  Download,
  Loader2,
  RefreshCw,
  ClipboardList,
  Upload,
  Clock,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useObra } from '../hooks/useObra';
import { useToast } from '../hooks/useToast';
import type { PolizaFianza, TipoPolizaFianza } from '../types/obra.types';
import { StatusBadge } from '../components/common/StatusBadge';
import { CierreObraPanel } from '../components/obra/CierreObraPanel';
import { ContratoFormModal } from '../components/obra/ContratoFormModal';
import { PolizaFormModal } from '../components/obra/PolizaFormModal';
import {
  DocumentoPrevioModal,
  type BloqueDocPrevioMeta,
} from '../components/obra/DocumentoPrevioModal';
import {
  obrasService,
  type BackendDocumentoObra,
  type BackendObraDocumentoPrevio,
  type BackendObraDocumentosPreviosRespuesta,
  type BackendTipoDocumentoPrevio,
} from '../services/obras.service';
import { triggerBlobDownload } from '../utils/excelExport';
import { formatDateLocal, formatMXN } from '../utils/formatters';

const BLOQUES_DOC_PREVIO: readonly BloqueDocPrevioMeta[] = [
  {
    key: 'PLANEACION',
    label: 'Planeación',
    desc: 'Autorización de recursos, proyecto ejecutivo y factibilidad.',
  },
  {
    key: 'CONTRATACION',
    label: 'Contratación',
    desc: 'Licitación, fallo, contrato formalizado y garantías.',
  },
  {
    key: 'INICIO_OPERATIVO',
    label: 'Inicio Operativo',
    desc: 'Entrega del sitio, programa de obra y documentos de arranque.',
  },
];

const POLIZA_TYPES: readonly {
  id: TipoPolizaFianza;
  label: string;
  desc: string;
}[] = [
  {
    id: 'ANTICIPO',
    label: 'Anticipo',
    desc: 'Garantiza la correcta inversión y amortización del 100% del anticipo.',
  },
  {
    id: 'CUMPLIMIENTO',
    label: 'Cumplimiento',
    desc: 'Garantiza el cumplimiento de todas las obligaciones del contrato (10%).',
  },
  {
    id: 'VICIOS_OCULTOS',
    label: 'Vicios Ocultos',
    desc: 'Garantiza defectos, vicios ocultos y calidad por 12 meses post-recepción.',
  },
];

export const DocumentosCierrePage: React.FC = () => {
  const { user } = useAuth();
  const { notifySuccess, notifyError } = useToast();
  const {
    selectedObra,
    selectedObraMontoContrato,
    contratistas,
    selectedContrato,
    selectedPolizas,
    saveContratoForSelectedObra,
    savePolizaForSelectedObra,
    deletePolizaForSelectedObra,
  } = useObra();

  const idObraNum = useMemo(() => {
    const id = selectedObra.idObra ?? Number(selectedObra.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [selectedObra.id, selectedObra.idObra]);

  const [docs, setDocs] = useState<BackendDocumentoObra[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // --- Repositorio Previo al Inicio de Obra (Checklist flexible) ---
  const [tiposDocPrevio, setTiposDocPrevio] = useState<BackendTipoDocumentoPrevio[]>([]);
  const [previosData, setPreviosData] = useState<BackendObraDocumentosPreviosRespuesta | null>(
    null
  );
  const [loadingPrevios, setLoadingPrevios] = useState(true);
  const [previosError, setPreviosError] = useState<string | null>(null);
  const [deletingPrevioId, setDeletingPrevioId] = useState<number | null>(null);
  const [downloadingPrevioId, setDownloadingPrevioId] = useState<number | null>(null);

  // Modales dedicados
  const [showContratoModal, setShowContratoModal] = useState(false);
  const [showPolizaModal, setShowPolizaModal] = useState(false);
  const [editingPoliza, setEditingPoliza] = useState<PolizaFianza | null>(null);
  const [polizaPresetTipo, setPolizaPresetTipo] = useState<TipoPolizaFianza>('ANTICIPO');
  const [showPrevioModal, setShowPrevioModal] = useState(false);
  const [previoInitialTipoId, setPrevioInitialTipoId] = useState('');

  const obraFiniquitada = selectedObra.estado === 'FINIQUITADA';

  const loadDocumentosPrevios = useCallback(async () => {
    if (!idObraNum) {
      setPreviosData(null);
      setLoadingPrevios(false);
      return;
    }
    setLoadingPrevios(true);
    setPreviosError(null);
    try {
      const [tiposList, res] = await Promise.all([
        obrasService.listTiposDocumentoPrevio().catch(() => [] as BackendTipoDocumentoPrevio[]),
        obrasService.listDocumentosPrevios(idObraNum),
      ]);
      if (tiposList.length > 0) {
        setTiposDocPrevio(tiposList);
      }
      setPreviosData(res);
    } catch (err) {
      setPreviosError(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el expediente previo al inicio de obra.'
      );
    } finally {
      setLoadingPrevios(false);
    }
  }, [idObraNum]);

  useEffect(() => {
    let cancelled = false;
    if (!idObraNum) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setPreviosData(null);
          setLoadingPrevios(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      obrasService.listTiposDocumentoPrevio().catch(() => [] as BackendTipoDocumentoPrevio[]),
      obrasService.listDocumentosPrevios(idObraNum),
    ])
      .then(([tiposList, res]) => {
        if (!cancelled) {
          if (tiposList.length > 0) setTiposDocPrevio(tiposList);
          setPreviosData(res);
          setPreviosError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreviosError(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar el expediente previo al inicio de obra.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPrevios(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idObraNum]);

  const loadDocumentos = useCallback(async () => {
    if (!idObraNum) {
      setDocs([]);
      setLoadingDocs(false);
      return;
    }
    setLoadingDocs(true);
    setDocsError(null);
    try {
      const list = await obrasService.listDocumentosObra(idObraNum);
      setDocs(list);
    } catch (err) {
      setDocsError(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el expediente documental de la obra.'
      );
    } finally {
      setLoadingDocs(false);
    }
  }, [idObraNum]);

  useEffect(() => {
    let cancelled = false;
    if (!idObraNum) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setDocs([]);
          setLoadingDocs(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    obrasService
      .listDocumentosObra(idObraNum)
      .then((list) => {
        if (!cancelled) {
          setDocs(list);
          setDocsError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDocsError(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar el expediente documental de la obra.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDocs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idObraNum]);

  const isDirectivo = user?.rol === 'DIRECTIVO';
  const canManageLegal =
    (user?.rol === 'ADMINISTRADOR' || user?.rol === 'RESIDENTE') && !obraFiniquitada;

  const contratistaActual = contratistas.find(
    (c) => c.id === selectedContrato?.id_contratista
  );

  const anticipoPct =
    selectedContrato && selectedContrato.monto_contrato > 0
      ? (selectedContrato.monto_anticipo / selectedContrato.monto_contrato) * 100
      : 0;

  const openContratoModal = () => {
    setShowContratoModal(true);
  };

  const openNewPolizaModal = (presetTipo: TipoPolizaFianza = 'ANTICIPO') => {
    setEditingPoliza(null);
    setPolizaPresetTipo(presetTipo);
    setShowPolizaModal(true);
  };

  const openEditPolizaModal = (pol: PolizaFianza) => {
    setEditingPoliza(pol);
    setPolizaPresetTipo(pol.tipo);
    setShowPolizaModal(true);
  };

  const suggestedPolizaMonto =
    polizaPresetTipo === 'ANTICIPO'
      ? selectedContrato?.monto_anticipo ?? Math.round(selectedObraMontoContrato * 0.3)
      : Math.round((selectedContrato?.monto_contrato ?? selectedObraMontoContrato) * 0.1);

  const handleDownloadDocumento = async (doc: BackendDocumentoObra) => {
    if (!idObraNum) return;
    const key = `${doc.categoria}-${doc.id_documento}`;
    setDownloadingKey(key);
    try {
      const { blob, fileName } = await obrasService.downloadDocumentoObra(
        idObraNum,
        doc.categoria,
        doc.id_documento
      );
      const resolvedName = fileName || doc.nombre_archivo || `documento_${doc.id_documento}`;
      triggerBlobDownload(blob, resolvedName);
      notifySuccess('Descargar documento de obra', `Archivo "${resolvedName}" descargado.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el documento desde el servidor.';
      setDocsError(msg);
      notifyError('Descargar documento de obra', msg);
    } finally {
      setDownloadingKey(null);
    }
  };

  // --- Handlers Repositorio Previo al Inicio de Obra ---
  const openPrevioModal = (presetTipoId?: number) => {
    const fallbackId =
      presetTipoId ??
      previosData?.resumen_checklist.detalle_checklist.find((i) => !i.cargado)?.id_tipo_doc ??
      tiposDocPrevio[0]?.id_tipo_doc ??
      previosData?.resumen_checklist.detalle_checklist[0]?.id_tipo_doc;
    setPrevioInitialTipoId(fallbackId ? String(fallbackId) : '');
    setShowPrevioModal(true);
  };

  const handleDownloadDocumentoPrevio = async (doc: BackendObraDocumentoPrevio) => {
    if (!idObraNum) return;
    setDownloadingPrevioId(doc.id_doc_previo);
    try {
      const { blob, fileName } = await obrasService.downloadDocumentoObra(
        idObraNum,
        'DOCUMENTO_PREVIO',
        doc.id_doc_previo
      );
      const resolvedName = fileName || doc.nombre_original || `documento_previo_${doc.id_doc_previo}`;
      triggerBlobDownload(blob, resolvedName);
      notifySuccess('Descargar documento previo', `Archivo "${resolvedName}" descargado.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el documento previo desde el servidor.';
      setPreviosError(msg);
      notifyError('Descargar documento previo', msg);
    } finally {
      setDownloadingPrevioId(null);
    }
  };

  const handleDeleteDocumentoPrevio = async (doc: BackendObraDocumentoPrevio) => {
    if (!idObraNum) return;
    setDeletingPrevioId(doc.id_doc_previo);
    try {
      await obrasService.deleteDocumentoPrevio(idObraNum, doc.id_doc_previo);
      notifySuccess(
        'Quitar documento previo',
        `"${doc.nombre_original}" fue retirado del expediente previo.`
      );
      await Promise.all([loadDocumentosPrevios(), loadDocumentos()]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo quitar el documento previo del expediente.';
      setPreviosError(msg);
      notifyError('Quitar documento previo', msg);
    } finally {
      setDeletingPrevioId(null);
    }
  };

  const previosResumen = previosData?.resumen_checklist ?? null;
  const previosDocs = useMemo(() => previosData?.documentos ?? [], [previosData]);

  const checklistItems = useMemo(() => {
    if (previosResumen && previosResumen.detalle_checklist.length > 0) {
      return previosResumen.detalle_checklist;
    }
    return tiposDocPrevio.map((t) => ({
      id_tipo_doc: t.id_tipo_doc,
      clave: t.clave,
      nombre: t.nombre,
      bloque: t.bloque,
      obligatorio_recomendado: t.obligatorio_recomendado,
      cargado: false,
      cantidad_archivos: 0,
    }));
  }, [previosResumen, tiposDocPrevio]);

  const previosByTipoId = useMemo(() => {
    const map: Record<number, BackendObraDocumentoPrevio[]> = {};
    for (const d of previosDocs) {
      const current = map[d.id_tipo_doc] ?? [];
      current.push(d);
      map[d.id_tipo_doc] = current;
    }
    return map;
  }, [previosDocs]);

  const previosPct = Math.min(
    100,
    Math.max(0, Number(previosResumen?.porcentaje_completitud ?? 0))
  );

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {selectedObra.nombre} · Contrato {selectedContrato?.numero_contrato ?? selectedObra.contrato} ·
            Expediente contractual, fianzas y cierre
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h1 className="text-2xl font-normal text-fg tracking-tight">
              Documentos, Contrato, Fianzas y Finiquito
            </h1>
            <StatusBadge status={obraFiniquitada ? 'FINIQUITADA' : selectedObra.estado} />
          </div>
        </div>
      </div>

      {feedbackMsg && (
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-ok-bg border border-ok-line text-ok-fg text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* SECCIÓN 1: Contrato de Obra Pública (Alta / Edición) */}
      <div className="bg-surface border border-line rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-accent" />
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Contrato de Obra Pública
              </h2>
              <p className="text-[11px] text-fg-muted">
                Número de contrato, contratista adjudicado, monto contractual y anticipo otorgado.
              </p>
            </div>
          </div>

          {canManageLegal && (
            <button
              type="button"
              onClick={openContratoModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              {selectedContrato ? (
                <>
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar contrato</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar contrato</span>
                </>
              )}
            </button>
          )}
        </div>

        {selectedContrato ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-canvas border border-line">
                <p className="text-[10px] text-fg-muted uppercase">Número / Fecha de contrato</p>
                <p className="font-semibold text-accent mt-1">{selectedContrato.numero_contrato}</p>
                <p className="text-[10px] text-fg-muted mt-0.5">
                  Fecha: {selectedContrato.fecha_contrato ?? selectedContrato.fecha_firma ?? '—'}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-canvas border border-line sm:col-span-2">
                <p className="text-[10px] text-fg-muted uppercase">
                  Empresa Contratista / Lugar de la obra
                </p>
                <p className="font-semibold text-fg mt-1">
                  {contratistaActual?.razon_social ?? selectedObra.contratista}
                </p>
                <p className="text-[10px] text-fg-muted mt-0.5">
                  {contratistaActual && (
                    <span className="font-mono mr-2">RFC: {contratistaActual.rfc}</span>
                  )}
                  · Lugar: <strong className="text-fg-soft">{selectedObra.ubicacion}</strong>
                </p>
              </div>

              <div className="p-3 rounded-lg bg-canvas border border-line">
                <p className="text-[10px] text-fg-muted uppercase">Monto del contrato</p>
                <p className="font-semibold text-fg mt-1">
                  {formatMXN(selectedContrato.monto_contrato)}
                </p>
                {selectedContrato.adendum && (
                  <p className="text-[10px] text-accent mt-0.5 truncate" title={selectedContrato.adendum}>
                    Adendum: {selectedContrato.adendum}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-lg bg-canvas border border-line">
                <p className="text-[10px] text-fg-muted uppercase">Anticipo total</p>
                <p className="font-semibold text-ok-fg mt-1">
                  {formatMXN(selectedContrato.monto_anticipo)}
                </p>
                <p className="text-[10px] text-fg-muted mt-0.5">
                  {anticipoPct.toFixed(1)}% del contrato
                </p>
              </div>
            </div>

            {/* Tabla de Anticipo por ejercicio fiscal */}
            {selectedContrato.anticipos_por_ejercicio.length > 0 && (
              <div className="border border-line rounded-lg overflow-hidden text-xs">
                <div className="px-3.5 py-2 bg-canvas border-b border-line flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-fg">
                    Anticipo por ejercicio fiscal
                  </span>
                  <span className="text-[10px] text-fg-muted">
                    Base para la amortización en estimaciones (default 10%)
                  </span>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-canvas/60 text-[10px] uppercase text-fg-muted border-b border-line">
                      <th className="py-2 px-3.5">Año fiscal</th>
                      <th className="py-2 px-3 text-right">Monto de anticipo</th>
                      <th className="py-2 px-3.5 text-right">% Amortización</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {selectedContrato.anticipos_por_ejercicio.map((ej) => (
                      <tr key={ej.id}>
                        <td className="py-2 px-3.5 font-semibold text-fg">{ej.anio}</td>
                        <td className="py-2 px-3 text-right font-medium text-ok-fg">
                          {formatMXN(ej.monto)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-semibold text-accent">
                          {ej.porcentaje_amortizacion}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-lg bg-warn-bg/60 border border-warn-line text-warn-fg text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              Esta obra aún no tiene un contrato formal registrado. Captura el contrato para
              vincular contratista, monto y anticipo.
            </span>
          </div>
        )}
      </div>

      {/* SECCIÓN 2: Pólizas de Fianza (ANTICIPO, CUMPLIMIENTO, VICIOS_OCULTOS) */}
      <div className="bg-surface border border-line rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-accent" />
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Pólizas de Fianza ({selectedPolizas.length})
              </h2>
              <p className="text-[11px] text-fg-muted">
                Control normativo de garantías: Anticipo, Cumplimiento y Vicios Ocultos.
              </p>
            </div>
          </div>

          {canManageLegal && (
            <button
              type="button"
              onClick={() => openNewPolizaModal('ANTICIPO')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar póliza</span>
            </button>
          )}
        </div>

        {/* Cobertura de los 3 tipos normativos */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {POLIZA_TYPES.map((pt) => {
            const registered = selectedPolizas.find((p) => p.tipo === pt.id);
            return (
              <div
                key={pt.id}
                className={`p-3.5 rounded-lg border flex flex-col justify-between gap-2 ${
                  registered
                    ? 'bg-ok-bg/40 border-ok-line'
                    : 'bg-warn-bg/40 border-warn-line'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-fg">{pt.label}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        registered
                          ? 'bg-ok-bg text-ok-fg'
                          : 'bg-warn-bg text-warn-fg'
                      }`}
                    >
                      {registered ? registered.estatus : 'PENDIENTE'}
                    </span>
                  </div>
                  <p className="text-[11px] text-fg-muted">{pt.desc}</p>
                </div>

                {registered ? (
                  <div className="text-[11px] pt-2 border-t border-line/60 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-fg-soft truncate">
                        {registered.numero_poliza}
                      </span>
                      <strong className="text-fg shrink-0">
                        {formatMXN(registered.monto_asegurado)}
                      </strong>
                    </div>
                    <p className="text-[10px] text-fg-muted">
                      Emisión: <strong>{registered.fecha_emision}</strong> · Vence:{' '}
                      {registered.fecha_vencimiento}
                    </p>
                  </div>
                ) : (
                  canManageLegal && (
                    <button
                      type="button"
                      onClick={() => openNewPolizaModal(pt.id)}
                      className="self-start text-[11px] font-semibold text-accent hover:underline cursor-pointer pt-1"
                    >
                      + Registrar fianza de {pt.label}
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>

        {/* Listado detallado de pólizas */}
        {selectedPolizas.length > 0 && (
          <div className="overflow-x-auto border border-line rounded-lg">
            <table className="w-full text-left border-collapse min-w-180 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] uppercase text-fg-muted border-b border-line">
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">N.º Póliza / Afianzadora</th>
                  <th className="py-2.5 px-3 text-right">Monto Asegurado</th>
                  <th className="py-2.5 px-3">Fecha emisión</th>
                  <th className="py-2.5 px-3">Vencimiento</th>
                  <th className="py-2.5 px-3">Estatus</th>
                  {canManageLegal && <th className="py-2.5 px-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {selectedPolizas.map((pol) => (
                  <tr key={pol.id} className="hover:bg-subtle/50">
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-info-bg text-accent text-[10px] font-semibold">
                        {pol.tipo}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-fg font-mono">{pol.numero_poliza}</p>
                      <p className="text-[11px] text-fg-muted">{pol.afianzadora}</p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                      {formatMXN(pol.monto_asegurado)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-medium text-fg">
                      {pol.fecha_emision}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-fg-muted">
                      {pol.fecha_vencimiento}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge
                        status={
                          pol.estatus === 'VIGENTE'
                            ? 'ACTIVO'
                            : pol.estatus === 'POR_VENCER'
                            ? 'OBSERVADA'
                            : 'RECHAZADA'
                        }
                        label={pol.estatus}
                      />
                    </td>
                    {canManageLegal && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditPolizaModal(pol)}
                            className="p-1.5 rounded border border-line-strong hover:border-brand text-fg-soft cursor-pointer"
                            aria-label={`Editar póliza ${pol.numero_poliza}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePolizaForSelectedObra(pol.id)}
                            className="p-1.5 rounded border border-line-strong hover:border-danger-solid text-fg-muted hover:text-danger-fg cursor-pointer"
                            aria-label={`Eliminar póliza ${pol.numero_poliza}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECCIÓN 2B: Expediente Previo al Inicio de Obra (Checklist flexible) */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ClipboardList className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Expediente Previo al Inicio de Obra
              </h2>
              <p className="text-[11px] text-fg-muted">
                Checklist flexible e informativo previo al arranque — no bloquea la apertura de bitácora ni la operación de la obra.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingPrevios || !idObraNum}
              onClick={() => void loadDocumentosPrevios()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong bg-canvas hover:border-brand text-[11px] font-medium text-fg-soft cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPrevios ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            {canManageLegal && idObraNum && (
              <button
                type="button"
                onClick={() => openPrevioModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Subir documento</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de progreso informativa */}
        <div className="px-5 py-3.5 bg-canvas/60 border-b border-line space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-fg">
              {previosResumen
                ? `${previosResumen.recomendados_cargados} / ${previosResumen.total_recomendados} documentos recomendados cargados`
                : '0 / 9 documentos recomendados cargados'}
              <span className="font-normal text-fg-muted ml-2">
                ({previosDocs.length} archivo(s) en repositorio previo)
              </span>
            </span>
            <span className="text-[11px] font-semibold text-accent">
              {previosPct.toFixed(0)}% completitud referencial
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-subtle overflow-hidden">
            <div
              className="h-full rounded-full bg-ok-solid transition-all duration-300"
              style={{ width: `${previosPct}%` }}
            />
          </div>
        </div>

        {previosError && (
          <div
            role="alert"
            className="m-4 flex items-center justify-between gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{previosError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadDocumentosPrevios()}
              className="underline font-medium cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {loadingPrevios ? (
          <div className="p-8 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Consultando checklist previo al inicio de obra...</span>
          </div>
        ) : checklistItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-fg-muted">
            No hay tipos de documento previo configurados en el catálogo para esta obra.
          </div>
        ) : (
          <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            {BLOQUES_DOC_PREVIO.map((bloque) => {
              const itemsDelBloque = checklistItems.filter(
                (i) => i.bloque.toUpperCase() === bloque.key
              );
              const cargadosBloque = itemsDelBloque.filter((i) => i.cargado).length;

              return (
                <div
                  key={bloque.key}
                  className="rounded-xl border border-line bg-canvas/40 flex flex-col overflow-hidden"
                >
                  <div className="px-4 py-3 bg-canvas border-b border-line flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-fg text-xs">{bloque.label}</h3>
                      <p className="text-[10px] text-fg-muted">{bloque.desc}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-info-bg text-accent text-[10px] font-semibold shrink-0">
                      {cargadosBloque}/{itemsDelBloque.length}
                    </span>
                  </div>

                  <div className="divide-y divide-line flex-1">
                    {itemsDelBloque.map((item) => {
                      const archivosTipo = previosByTipoId[item.id_tipo_doc] ?? [];
                      return (
                        <div key={item.id_tipo_doc} className="p-3.5 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-fg leading-snug">{item.nombre}</p>
                              <p className="text-[10px] text-fg-muted font-mono">
                                {item.clave} ·{' '}
                                {item.obligatorio_recomendado ? 'Recomendado' : 'Opcional'}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                                item.cargado
                                  ? 'bg-ok-bg text-ok-fg'
                                  : 'bg-warn-bg text-warn-fg'
                              }`}
                            >
                              {item.cargado ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              <span>{item.cargado ? 'Cargado' : 'Pendiente'}</span>
                            </span>
                          </div>

                          {archivosTipo.length > 0 && (
                            <ul className="space-y-1.5 pt-1">
                              {archivosTipo.map((arch) => {
                                const isDownloading = downloadingPrevioId === arch.id_doc_previo;
                                const isDeleting = deletingPrevioId === arch.id_doc_previo;
                                return (
                                  <li
                                    key={arch.id_doc_previo}
                                    className="p-2 rounded-lg bg-surface border border-line space-y-1.5"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="font-medium text-fg text-[11px] truncate">
                                          {arch.nombre_original}
                                        </p>
                                        <p className="text-[10px] text-fg-muted">
                                          {arch.fecha_carga ? formatDateLocal(arch.fecha_carga) : 'Sin fecha'} ·{' '}
                                          {arch.usuario_carga ?? 'Usuario'}
                                        </p>
                                        {arch.observaciones && (
                                          <p className="text-[10px] text-fg-soft italic mt-0.5">
                                            {arch.observaciones}
                                          </p>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isDownloading || isDeleting}
                                        onClick={() => void handleDownloadDocumentoPrevio(arch)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line-strong bg-canvas hover:border-brand text-[10px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                                      >
                                        {isDownloading ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Download className="w-3 h-3" />
                                        )}
                                        <span>Descargar</span>
                                      </button>

                                      {canManageLegal && (
                                        <button
                                          type="button"
                                          disabled={isDeleting || isDownloading}
                                          onClick={() => void handleDeleteDocumentoPrevio(arch)}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line-strong hover:border-danger-solid text-[10px] font-semibold text-danger-fg cursor-pointer disabled:opacity-50"
                                        >
                                          {isDeleting ? (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <Trash2 className="w-3 h-3" />
                                          )}
                                          <span>Quitar</span>
                                        </button>
                                      )}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {canManageLegal && (
                            <div className="flex justify-end pt-0.5">
                              <button
                                type="button"
                                onClick={() => openPrevioModal(item.id_tipo_doc)}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent hover:underline cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>
                                  {item.cargado ? 'Agregar otro archivo' : 'Subir archivo'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECCIÓN 3: Panel de Recepción Física y Finiquito (RF-RES-05) */}
      <CierreObraPanel />

      {/* SECCIÓN 4: Expediente documental real (GET /obras/{id}/documentos — RF-ADM-07) */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-accent" />
            <div>
              <h2 className="text-sm font-semibold text-fg">
                Expediente documental de la obra ({docs.length})
              </h2>
              <p className="text-[11px] text-fg-muted">
                Consulta y descarga oficial del expediente documental de la obra
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isDirectivo && (
              <span className="text-[11px] text-fg-muted">Consulta en solo lectura</span>
            )}
            <button
              type="button"
              disabled={loadingDocs || !idObraNum}
              onClick={() => void loadDocumentos()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong bg-canvas hover:border-brand text-[11px] font-medium text-fg-soft cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDocs ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {docsError && (
          <div
            role="alert"
            className="m-4 flex items-center justify-between gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{docsError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadDocumentos()}
              className="underline font-medium cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {loadingDocs ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Consultando documentos del expediente...</span>
          </div>
        ) : docs.length === 0 ? (
          <div className="p-10 text-center text-xs text-fg-muted">
            Aún no hay documentos físicos adjuntos en esta obra (contratos, pólizas, CFDI, pruebas de calidad, dictámenes APU o evidencias).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-180 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                  <th className="py-2.5 px-4">Nombre de archivo</th>
                  <th className="py-2.5 px-3">Tipo / Categoría</th>
                  <th className="py-2.5 px-3">Fecha de carga</th>
                  <th className="py-2.5 px-3">Usuario</th>
                  <th className="py-2.5 px-4 text-right">Descarga</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {docs.map((doc) => {
                  const key = `${doc.categoria}-${doc.id_documento}`;
                  const isDownloading = downloadingKey === key;
                  return (
                    <tr key={key} className="hover:bg-subtle/50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-accent shrink-0" />
                          <span className="font-medium text-fg truncate max-w-xs">
                            {doc.nombre_archivo}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-info-bg text-accent text-[10px] font-semibold mr-1.5">
                          {doc.categoria}
                        </span>
                        <span className="text-[11px] text-fg-muted">{doc.tipo_documento}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-fg-muted">
                        {doc.fecha_carga ? formatDateLocal(doc.fecha_carga) : 'Sin fecha'}
                      </td>
                      <td className="py-3 px-3 text-fg-soft">
                        {doc.usuario_registro ?? 'Sistema'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => void handleDownloadDocumento(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong bg-canvas hover:border-brand text-[11px] font-semibold text-accent cursor-pointer disabled:opacity-50"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>{isDownloading ? 'Descargando...' : 'Descargar'}</span>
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

      {/* Modal Alta / Edición de Contrato */}
      <ContratoFormModal
        open={showContratoModal}
        selectedContrato={selectedContrato}
        obraContratoFallback={selectedObra.contrato}
        obraUbicacionFallback={selectedObra.ubicacion}
        obraFechaInicioFallback={selectedObra.fechaInicio}
        obraMontoFallback={selectedObraMontoContrato}
        contratistas={contratistas}
        onSaveContrato={saveContratoForSelectedObra}
        onClose={() => setShowContratoModal(false)}
        onSaved={async (okMsg) => {
          setShowContratoModal(false);
          setFeedbackMsg(okMsg);
          await loadDocumentos();
        }}
      />

      {/* Modal Alta / Edición de Póliza de Fianza */}
      <PolizaFormModal
        open={showPolizaModal}
        editingPoliza={editingPoliza}
        presetTipo={polizaPresetTipo}
        suggestedMonto={suggestedPolizaMonto}
        defaultFechaEmision={selectedObra.fechaInicio}
        defaultFechaVencimiento={selectedObra.fechaFinIso}
        onSavePoliza={savePolizaForSelectedObra}
        onClose={() => {
          setShowPolizaModal(false);
          setEditingPoliza(null);
        }}
        onSaved={async (okMsg) => {
          setShowPolizaModal(false);
          setEditingPoliza(null);
          setFeedbackMsg(okMsg);
          await loadDocumentos();
        }}
      />

      {/* Modal Subir Documento Previo al Inicio de Obra */}
      <DocumentoPrevioModal
        open={showPrevioModal}
        idObra={idObraNum}
        initialTipoId={previoInitialTipoId}
        bloques={BLOQUES_DOC_PREVIO}
        checklistItems={checklistItems}
        onClose={() => setShowPrevioModal(false)}
        onUploaded={async () => {
          setShowPrevioModal(false);
          await Promise.all([loadDocumentosPrevios(), loadDocumentos()]);
        }}
      />
    </div>
  );
};
