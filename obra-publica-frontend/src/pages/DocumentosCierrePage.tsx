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
  X,
  ShieldAlert,
  Download,
  Loader2,
  RefreshCw,
  ClipboardList,
  Upload,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import type {
  AnticipoEjercicioFiscal,
  PolizaFianza,
  TipoPolizaFianza,
} from '../types/obra.types';
import { StatusBadge } from '../components/common/StatusBadge';
import { FileDropzone } from '../components/common/FileDropzone';
import { CierreObraPanel } from '../components/obra/CierreObraPanel';
import { useToast } from '../components/common/ToastProvider';
import {
  obrasService,
  type BackendDocumentoObra,
  type BackendObraDocumentoPrevio,
  type BackendObraDocumentosPreviosRespuesta,
  type BackendTipoDocumentoPrevio,
  type BloqueDocumentoPrevio,
} from '../services/obras.service';

const BLOQUES_DOC_PREVIO: readonly {
  key: BloqueDocumentoPrevio;
  label: string;
  desc: string;
}[] = [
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

function formatDocDate(iso?: string | null): string {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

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
  const [savingContrato, setSavingContrato] = useState(false);
  const [savingPoliza, setSavingPoliza] = useState(false);
  const [contratoFieldErrors, setContratoFieldErrors] = useState<Record<string, string>>({});
  const [polizaFieldErrors, setPolizaFieldErrors] = useState<Record<string, string>>({});

  // --- Repositorio Previo al Inicio de Obra (Checklist flexible) ---
  const [tiposDocPrevio, setTiposDocPrevio] = useState<BackendTipoDocumentoPrevio[]>([]);
  const [previosData, setPreviosData] = useState<BackendObraDocumentosPreviosRespuesta | null>(
    null
  );
  const [loadingPrevios, setLoadingPrevios] = useState(true);
  const [previosError, setPreviosError] = useState<string | null>(null);
  const [deletingPrevioId, setDeletingPrevioId] = useState<number | null>(null);
  const [downloadingPrevioId, setDownloadingPrevioId] = useState<number | null>(null);

  // Modal Subir Documento Previo
  const [showPrevioModal, setShowPrevioModal] = useState(false);
  const [previoTipoId, setPrevioTipoId] = useState('');
  const [previoObservaciones, setPrevioObservaciones] = useState('');
  const [previoFiles, setPrevioFiles] = useState<File[]>([]);
  const [previoFieldErrors, setPrevioFieldErrors] = useState<Record<string, string>>({});
  const [previoSubmitError, setPrevioSubmitError] = useState<string | null>(null);
  const [uploadingPrevio, setUploadingPrevio] = useState(false);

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

  // --- Modal Contrato (numero_contrato, monto_contrato, monto_anticipo, id_contratista, lugar_obra, fecha_contrato, adendum, anticipos_por_ejercicio) ---
  const [showContratoModal, setShowContratoModal] = useState(false);
  const [contratoForm, setContratoForm] = useState({
    numero_contrato: '',
    id_contratista: '',
    lugar_obra: '',
    monto_contrato: '',
    fecha_contrato: '',
    adendum: '',
  });
  const [anticiposDraft, setAnticiposDraft] = useState<
    { id: string; anio: string; monto: string; porcentaje_amortizacion: string }[]
  >([]);
  const [contratoError, setContratoError] = useState<string | null>(null);

  // --- Modal Póliza de Fianza (ANTICIPO, CUMPLIMIENTO, VICIOS_OCULTOS) ---
  const [showPolizaModal, setShowPolizaModal] = useState(false);
  const [editingPolizaId, setEditingPolizaId] = useState<string | null>(null);
  const [polizaForm, setPolizaForm] = useState<{
    tipo: TipoPolizaFianza;
    numero_poliza: string;
    afianzadora: string;
    monto_asegurado: string;
    fecha_emision: string;
    fecha_vencimiento: string;
    estatus: 'VIGENTE' | 'POR_VENCER' | 'VENCIDA';
  }>({
    tipo: 'ANTICIPO',
    numero_poliza: '',
    afianzadora: '',
    monto_asegurado: '',
    fecha_emision: '',
    fecha_vencimiento: '',
    estatus: 'VIGENTE',
  });
  const [polizaFiles, setPolizaFiles] = useState<File[]>([]);
  const [polizaError, setPolizaError] = useState<string | null>(null);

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
    setContratoError(null);
    const defaultAnio = (selectedObra.fechaInicio ?? '2024-05-06').slice(0, 4);
    const existingEjercicios = selectedContrato?.anticipos_por_ejercicio ?? [];
    setContratoForm({
      numero_contrato: selectedContrato?.numero_contrato ?? selectedObra.contrato ?? '',
      id_contratista: selectedContrato?.id_contratista ?? contratistas[0]?.id ?? '',
      lugar_obra: selectedObra.ubicacion ?? '',
      monto_contrato: String(selectedContrato?.monto_contrato ?? selectedObraMontoContrato),
      fecha_contrato:
        selectedContrato?.fecha_contrato ??
        selectedContrato?.fecha_firma ??
        selectedObra.fechaInicio ??
        '2024-05-02',
      adendum: selectedContrato?.adendum ?? '',
    });
    setAnticiposDraft(
      existingEjercicios.length > 0
        ? existingEjercicios.map((row) => ({
            id: row.id,
            anio: String(row.anio),
            monto: String(row.monto),
            porcentaje_amortizacion: String(row.porcentaje_amortizacion),
          }))
        : [
            {
              id: `ant-${Date.now()}`,
              anio: defaultAnio,
              monto: String(
                selectedContrato?.monto_anticipo ?? Math.round(selectedObraMontoContrato * 0.3)
              ),
              porcentaje_amortizacion: '10',
            },
          ]
    );
    setShowContratoModal(true);
  };

  const handleAddEjercicioRow = () => {
    const maxAnio = anticiposDraft.reduce(
      (max, r) => Math.max(max, Number(r.anio) || 2024),
      2023
    );
    setAnticiposDraft((prev) => [
      ...prev,
      {
        id: `ant-${Date.now()}-${prev.length}`,
        anio: String(maxAnio + 1),
        monto: '0',
        porcentaje_amortizacion: '10',
      },
    ]);
  };

  const totalAnticipoDraft = anticiposDraft.reduce(
    (sum, r) => sum + Math.max(0, Number(r.monto) || 0),
    0
  );

  const handleSaveContrato = async (e: React.FormEvent) => {
    e.preventDefault();
    setContratoError(null);

    const numero = contratoForm.numero_contrato.trim();
    const montoContrato = Number(contratoForm.monto_contrato);

    const errs: Record<string, string> = {};
    if (!numero) {
      errs.numero_contrato = 'Captura el número de contrato.';
    }
    if (!contratoForm.id_contratista) {
      errs.id_contratista = 'Selecciona la empresa contratista.';
    }
    if (!contratoForm.fecha_contrato) {
      errs.fecha_contrato = 'Captura la fecha de contrato.';
    }
    if (!contratoForm.monto_contrato || Number.isNaN(montoContrato) || montoContrato <= 0) {
      errs.monto_contrato = 'El monto del contrato debe ser mayor a $0 MXN.';
    }
    setContratoFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const parsedEjercicios: AnticipoEjercicioFiscal[] = [];
    const seenYears = new Set<number>();
    for (const row of anticiposDraft) {
      const anio = Math.floor(Number(row.anio));
      const monto = Number(row.monto);
      const pct = Number(row.porcentaje_amortizacion);

      if (Number.isNaN(anio) || anio < 2000 || anio > 2100) {
        setContratoError('Verifica que cada ejercicio fiscal tenga un año válido (ej. 2024).');
        return;
      }
      if (seenYears.has(anio)) {
        setContratoError(`El ejercicio fiscal ${anio} está duplicado en la tabla de anticipos.`);
        return;
      }
      if (Number.isNaN(monto) || monto < 0) {
        setContratoError(`El monto de anticipo del año ${anio} no puede ser negativo.`);
        return;
      }
      if (Number.isNaN(pct) || pct <= 0 || pct > 100) {
        setContratoError(
          `El % de amortización del año ${anio} debe estar entre 1% y 100% (default 10%).`
        );
        return;
      }
      seenYears.add(anio);
      parsedEjercicios.push({
        id: row.id,
        anio,
        monto,
        porcentaje_amortizacion: pct,
      });
    }

    const montoAnticipoTotal = parsedEjercicios.reduce((s, r) => s + r.monto, 0);
    if (montoAnticipoTotal > montoContrato) {
      setContratoError(
        `La suma de anticipos por ejercicio (${formatMXN(
          montoAnticipoTotal
        )}) no puede superar el monto total del contrato (${formatMXN(montoContrato)}).`
      );
      return;
    }

    setSavingContrato(true);
    try {
      const saved = await saveContratoForSelectedObra(
        {
          numero_contrato: numero,
          id_contratista: contratoForm.id_contratista,
          monto_contrato: montoContrato,
          monto_anticipo: montoAnticipoTotal,
          fecha_contrato: contratoForm.fecha_contrato,
          fecha_firma: contratoForm.fecha_contrato,
          adendum: contratoForm.adendum.trim() || undefined,
          anticipos_por_ejercicio: parsedEjercicios,
        },
        contratoForm.lugar_obra
      );

      setShowContratoModal(false);
      const okMsg = `Contrato ${saved.numero_contrato} guardado correctamente (Monto: ${formatMXN(
        saved.monto_contrato
      )} · Anticipo total: ${formatMXN(saved.monto_anticipo)} en ${
        saved.anticipos_por_ejercicio.length
      } ejercicio(s)).`;
      setFeedbackMsg(okMsg);
      notifySuccess('Guardar contrato de obra', okMsg);
      await loadDocumentos();
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : 'No se pudo guardar el contrato en el servidor.';
      setContratoError(errText);
      notifyError('Guardar contrato de obra', errText);
    } finally {
      setSavingContrato(false);
    }
  };

  const openNewPolizaModal = (presetTipo: TipoPolizaFianza = 'ANTICIPO') => {
    setPolizaError(null);
    setEditingPolizaId(null);
    const suggestedMonto =
      presetTipo === 'ANTICIPO'
        ? selectedContrato?.monto_anticipo ?? Math.round(selectedObraMontoContrato * 0.3)
        : Math.round((selectedContrato?.monto_contrato ?? selectedObraMontoContrato) * 0.1);

    setPolizaForm({
      tipo: presetTipo,
      numero_poliza: '',
      afianzadora: '',
      monto_asegurado: String(suggestedMonto),
      fecha_emision: selectedObra.fechaInicio ?? '2024-05-03',
      fecha_vencimiento: selectedObra.fechaFinIso ?? '2025-05-03',
      estatus: 'VIGENTE',
    });
    setPolizaFiles([]);
    setShowPolizaModal(true);
  };

  const openEditPolizaModal = (pol: PolizaFianza) => {
    setPolizaError(null);
    setEditingPolizaId(pol.id);
    setPolizaForm({
      tipo: pol.tipo,
      numero_poliza: pol.numero_poliza,
      afianzadora: pol.afianzadora,
      monto_asegurado: String(pol.monto_asegurado),
      fecha_emision: pol.fecha_emision,
      fecha_vencimiento: pol.fecha_vencimiento,
      estatus: pol.estatus,
    });
    setPolizaFiles([]);
    setShowPolizaModal(true);
  };

  const handleSavePoliza = async (e: React.FormEvent) => {
    e.preventDefault();
    setPolizaError(null);

    const monto = Number(polizaForm.monto_asegurado);
    const errs: Record<string, string> = {};
    if (!polizaForm.numero_poliza.trim()) {
      errs.numero_poliza = 'Captura el número de póliza.';
    }
    if (!polizaForm.afianzadora.trim()) {
      errs.afianzadora = 'Captura el nombre de la afianzadora.';
    }
    if (!polizaForm.monto_asegurado || Number.isNaN(monto) || monto <= 0) {
      errs.monto_asegurado = 'El monto asegurado debe ser mayor a $0 MXN.';
    }
    if (!polizaForm.fecha_emision) {
      errs.fecha_emision = 'Captura la fecha de emisión.';
    }
    if (!polizaForm.fecha_vencimiento) {
      errs.fecha_vencimiento = 'Captura la fecha de vencimiento.';
    } else if (polizaForm.fecha_emision && polizaForm.fecha_vencimiento < polizaForm.fecha_emision) {
      errs.fecha_vencimiento = 'El vencimiento no puede ser anterior a la emisión.';
    }
    setPolizaFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const existing = editingPolizaId
      ? selectedPolizas.find((p) => p.id === editingPolizaId)
      : undefined;

    setSavingPoliza(true);
    try {
      const saved = await savePolizaForSelectedObra({
        id: editingPolizaId ?? undefined,
        tipo: polizaForm.tipo,
        numero_poliza: polizaForm.numero_poliza,
        afianzadora: polizaForm.afianzadora,
        monto_asegurado: monto,
        fecha_emision: polizaForm.fecha_emision,
        fecha_vencimiento: polizaForm.fecha_vencimiento,
        estatus: polizaForm.estatus,
        archivoNombre: polizaFiles[0]?.name ?? existing?.archivoNombre,
      });

      setShowPolizaModal(false);
      const okMsg = `Póliza de Fianza (${saved.tipo}) ${saved.numero_poliza} guardada correctamente.`;
      setFeedbackMsg(okMsg);
      notifySuccess('Guardar póliza de fianza', okMsg);
      await loadDocumentos();
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : 'No se pudo registrar la póliza en el servidor.';
      setPolizaError(errText);
      notifyError('Guardar póliza de fianza', errText);
    } finally {
      setSavingPoliza(false);
    }
  };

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
    setPrevioFieldErrors({});
    setPrevioSubmitError(null);
    setPrevioObservaciones('');
    setPrevioFiles([]);
    const fallbackId =
      presetTipoId ??
      previosData?.resumen_checklist.detalle_checklist.find((i) => !i.cargado)?.id_tipo_doc ??
      tiposDocPrevio[0]?.id_tipo_doc ??
      previosData?.resumen_checklist.detalle_checklist[0]?.id_tipo_doc;
    setPrevioTipoId(fallbackId ? String(fallbackId) : '');
    setShowPrevioModal(true);
  };

  const handleUploadDocumentoPrevio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idObraNum) return;
    setPrevioSubmitError(null);

    const errs: Record<string, string> = {};
    const idTipoNum = Number(previoTipoId);
    if (!previoTipoId || !Number.isInteger(idTipoNum) || idTipoNum <= 0) {
      errs.tipo = 'Selecciona el tipo de documento previo.';
    }
    if (previoFiles.length === 0) {
      errs.archivo = 'Adjunta un archivo PDF, JPG o PNG (máx. 10 MB).';
    }
    setPrevioFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setUploadingPrevio(true);
    try {
      const formData = new FormData();
      formData.append('id_tipo_doc', String(idTipoNum));
      if (previoObservaciones.trim()) {
        formData.append('observaciones', previoObservaciones.trim());
      }
      formData.append('archivo', previoFiles[0]);

      const uploaded = await obrasService.uploadDocumentoPrevio(idObraNum, formData);
      setShowPrevioModal(false);
      setPrevioFiles([]);
      setPrevioObservaciones('');
      setPrevioFieldErrors({});
      notifySuccess(
        'Subir documento previo',
        `"${uploaded.nombre_original}" cargado en ${uploaded.nombre_tipo_doc}.`
      );
      await Promise.all([loadDocumentosPrevios(), loadDocumentos()]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el documento previo en el servidor.';
      setPrevioSubmitError(msg);
      notifyError('Subir documento previo', msg);
    } finally {
      setUploadingPrevio(false);
    }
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
            {selectedObra.id} · Contrato {selectedContrato?.numero_contrato ?? selectedObra.contrato} ·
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
                                          {formatDocDate(arch.fecha_carga)} ·{' '}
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
                Consulta y descarga auditada (RF-ADM-07 · GET /obras-contratos/obras/{idObraNum ?? '—'}/documentos)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isDirectivo && (
              <span className="text-[11px] text-fg-muted">Consulta en solo lectura (RF-DIR-03)</span>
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
                        {formatDocDate(doc.fecha_carga)}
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
      {showContratoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowContratoModal(false)}
        >
          <form
            onSubmit={handleSaveContrato}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-xl w-full p-5 shadow-xl space-y-3.5 text-xs max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-fg">
                  {selectedContrato ? 'Editar Contrato de Obra' : 'Alta de Contrato de Obra'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowContratoModal(false)}
                aria-label="Cerrar"
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Número de contrato (numero_contrato) *
                </label>
                <input
                  type="text"
                  value={contratoForm.numero_contrato}
                  onChange={(e) => {
                    setContratoForm({ ...contratoForm, numero_contrato: e.target.value });
                    setContratoFieldErrors((p) => ({ ...p, numero_contrato: '' }));
                  }}
                  placeholder="Ej. SOP-LP-024/2024"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {contratoFieldErrors.numero_contrato && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {contratoFieldErrors.numero_contrato}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Fecha de contrato (fecha_contrato) *
                </label>
                <input
                  type="date"
                  value={contratoForm.fecha_contrato}
                  onChange={(e) => {
                    setContratoForm({ ...contratoForm, fecha_contrato: e.target.value });
                    setContratoFieldErrors((p) => ({ ...p, fecha_contrato: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {contratoFieldErrors.fecha_contrato && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {contratoFieldErrors.fecha_contrato}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Empresa Contratista (id_contratista) *
                </label>
                <select
                  value={contratoForm.id_contratista}
                  onChange={(e) => {
                    setContratoForm({ ...contratoForm, id_contratista: e.target.value });
                    setContratoFieldErrors((p) => ({ ...p, id_contratista: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  {contratistas
                    .filter((c) => c.activo || c.id === contratoForm.id_contratista)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.razon_social} ({c.rfc})
                      </option>
                    ))}
                </select>
                {contratoFieldErrors.id_contratista && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {contratoFieldErrors.id_contratista}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Lugar de la obra (lugar_obra)
                </label>
                <input
                  type="text"
                  value={contratoForm.lugar_obra}
                  onChange={(e) =>
                    setContratoForm({ ...contratoForm, lugar_obra: e.target.value })
                  }
                  placeholder="Ej. San Pedro, Nuevo León"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Monto del contrato MXN *
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={contratoForm.monto_contrato}
                  onChange={(e) => {
                    setContratoForm({ ...contratoForm, monto_contrato: e.target.value });
                    setContratoFieldErrors((p) => ({ ...p, monto_contrato: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {contratoFieldErrors.monto_contrato && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {contratoFieldErrors.monto_contrato}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Adendum (opcional)
                </label>
                <input
                  type="text"
                  value={contratoForm.adendum}
                  onChange={(e) =>
                    setContratoForm({ ...contratoForm, adendum: e.target.value })
                  }
                  placeholder="Ej. Convenio Modificatorio CM-01/2024"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            {/* Tabla editable de Anticipo por ejercicio fiscal */}
            <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-fg text-xs">
                    Anticipo por ejercicio fiscal
                  </p>
                  <p className="text-[10px] text-fg-muted">
                    Año + Monto + % amortización (default 10%) · Total anticipo:{' '}
                    <strong className="text-ok-fg">{formatMXN(totalAnticipoDraft)}</strong>
                    {Number(contratoForm.monto_contrato) > 0 && (
                      <span>
                        {' '}
                        (
                        {(
                          (totalAnticipoDraft / Number(contratoForm.monto_contrato)) *
                          100
                        ).toFixed(1)}
                        %)
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddEjercicioRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-brand text-accent text-[11px] font-semibold hover:bg-info-bg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar año</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-line rounded-lg bg-surface">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-canvas text-[10px] uppercase text-fg-muted border-b border-line">
                      <th className="py-1.5 px-2.5 w-24">Año</th>
                      <th className="py-1.5 px-2.5">Monto MXN</th>
                      <th className="py-1.5 px-2.5 w-28">% Amortización</th>
                      <th className="py-1.5 px-2 w-10 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {anticiposDraft.map((row) => (
                      <tr key={row.id}>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={2000}
                            max={2100}
                            value={row.anio}
                            onChange={(e) =>
                              setAnticiposDraft((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, anio: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-line-strong bg-canvas"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={row.monto}
                            onChange={(e) =>
                              setAnticiposDraft((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, monto: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-line-strong bg-canvas text-right"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            step="0.5"
                            value={row.porcentaje_amortizacion}
                            onChange={(e) =>
                              setAnticiposDraft((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, porcentaje_amortizacion: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full px-2 py-1 rounded border border-line-strong bg-canvas text-right"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          {anticiposDraft.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Quitar año ${row.anio}`}
                              onClick={() =>
                                setAnticiposDraft((prev) =>
                                  prev.filter((r) => r.id !== row.id)
                                )
                              }
                              className="p-1 text-fg-muted hover:text-danger-fg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {contratoError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{contratoError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button
                type="button"
                onClick={() => setShowContratoModal(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingContrato}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingContrato && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingContrato ? 'Guardando...' : 'Guardar contrato'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Alta / Edición de Póliza de Fianza */}
      {showPolizaModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowPolizaModal(false)}
        >
          <form
            onSubmit={handleSavePoliza}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 shadow-xl space-y-3.5 text-xs max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-fg">
                  {editingPolizaId ? 'Editar Póliza de Fianza' : 'Registrar Póliza de Fianza'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPolizaModal(false)}
                aria-label="Cerrar"
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Tipo de póliza *
                </label>
                <select
                  value={polizaForm.tipo}
                  onChange={(e) =>
                    setPolizaForm({
                      ...polizaForm,
                      tipo: e.target.value as TipoPolizaFianza,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  <option value="ANTICIPO">ANTICIPO</option>
                  <option value="CUMPLIMIENTO">CUMPLIMIENTO</option>
                  <option value="VICIOS_OCULTOS">VICIOS_OCULTOS</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Estatus *
                </label>
                <select
                  value={polizaForm.estatus}
                  onChange={(e) =>
                    setPolizaForm({
                      ...polizaForm,
                      estatus: e.target.value as 'VIGENTE' | 'POR_VENCER' | 'VENCIDA',
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  <option value="VIGENTE">VIGENTE</option>
                  <option value="POR_VENCER">POR_VENCER</option>
                  <option value="VENCIDA">VENCIDA</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Número de póliza *
                </label>
                <input
                  type="text"
                  value={polizaForm.numero_poliza}
                  onChange={(e) => {
                    setPolizaForm({ ...polizaForm, numero_poliza: e.target.value });
                    setPolizaFieldErrors((p) => ({ ...p, numero_poliza: '' }));
                  }}
                  placeholder="Ej. FNZ-VO-2025-1102"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
                />
                {polizaFieldErrors.numero_poliza && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {polizaFieldErrors.numero_poliza}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Monto asegurado MXN *
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={polizaForm.monto_asegurado}
                  onChange={(e) => {
                    setPolizaForm({ ...polizaForm, monto_asegurado: e.target.value });
                    setPolizaFieldErrors((p) => ({ ...p, monto_asegurado: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {polizaFieldErrors.monto_asegurado && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {polizaFieldErrors.monto_asegurado}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Afianzadora *
              </label>
              <input
                type="text"
                value={polizaForm.afianzadora}
                onChange={(e) => {
                  setPolizaForm({ ...polizaForm, afianzadora: e.target.value });
                  setPolizaFieldErrors((p) => ({ ...p, afianzadora: '' }));
                }}
                placeholder="Ej. Afianzadora Aserta, S.A. de C.V."
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {polizaFieldErrors.afianzadora && (
                <p className="text-[11px] text-danger-fg mt-1">{polizaFieldErrors.afianzadora}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Fecha de emisión *
                </label>
                <input
                  type="date"
                  value={polizaForm.fecha_emision}
                  onChange={(e) => {
                    setPolizaForm({ ...polizaForm, fecha_emision: e.target.value });
                    setPolizaFieldErrors((p) => ({ ...p, fecha_emision: '', fecha_vencimiento: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {polizaFieldErrors.fecha_emision && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {polizaFieldErrors.fecha_emision}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Fecha de vencimiento *
                </label>
                <input
                  type="date"
                  value={polizaForm.fecha_vencimiento}
                  onChange={(e) => {
                    setPolizaForm({ ...polizaForm, fecha_vencimiento: e.target.value });
                    setPolizaFieldErrors((p) => ({ ...p, fecha_vencimiento: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {polizaFieldErrors.fecha_vencimiento && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {polizaFieldErrors.fecha_vencimiento}
                  </p>
                )}
              </div>
            </div>

            <FileDropzone
              files={polizaFiles}
              onChange={setPolizaFiles}
              maxFiles={1}
              accept=".pdf"
              helperText="Opcional: adjunta el archivo PDF de la póliza (máx. 10 MB)"
            />

            {polizaError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{polizaError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button
                type="button"
                onClick={() => setShowPolizaModal(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPoliza}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingPoliza && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{savingPoliza ? 'Guardando...' : 'Guardar póliza'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* MODAL: Subir Documento Previo al Inicio de Obra */}
      {showPrevioModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => !uploadingPrevio && setShowPrevioModal(false)}
        >
          <form
            onSubmit={(e) => void handleUploadDocumentoPrevio(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 shadow-xl space-y-4 text-xs max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-accent" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    Subir documento previo al inicio de obra
                  </h3>
                  <p className="text-[11px] text-fg-muted">
                    POST /obras-contratos/obras/{idObraNum ?? '—'}/documentos-previos/upload
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={uploadingPrevio}
                onClick={() => setShowPrevioModal(false)}
                aria-label="Cerrar"
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Tipo de documento previo *
              </label>
              <select
                value={previoTipoId}
                disabled={uploadingPrevio}
                onChange={(e) => {
                  setPrevioTipoId(e.target.value);
                  setPrevioFieldErrors((p) => ({ ...p, tipo: '' }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                <option value="">Selecciona un documento del checklist...</option>
                {BLOQUES_DOC_PREVIO.map((bloque) => {
                  const opts = checklistItems.filter(
                    (i) => i.bloque.toUpperCase() === bloque.key
                  );
                  if (opts.length === 0) return null;
                  return (
                    <optgroup key={bloque.key} label={bloque.label}>
                      {opts.map((opt) => (
                        <option key={opt.id_tipo_doc} value={String(opt.id_tipo_doc)}>
                          {opt.nombre} ({opt.clave})
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
              {previoFieldErrors.tipo && (
                <p className="text-[11px] text-danger-fg mt-1">{previoFieldErrors.tipo}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Archivo físico (PDF, JPG o PNG · máx. 10 MB) *
              </label>
              <FileDropzone
                files={previoFiles}
                onChange={(f) => {
                  setPrevioFiles(f);
                  setPrevioFieldErrors((p) => ({ ...p, archivo: '' }));
                }}
                maxFiles={1}
                accept=".pdf,.jpg,.jpeg,.png"
                disabled={uploadingPrevio}
                helperText="Formatos permitidos: .pdf, .jpg, .jpeg, .png · Máx. 10 MB"
              />
              {previoFieldErrors.archivo && (
                <p className="text-[11px] text-danger-fg mt-1">{previoFieldErrors.archivo}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Observaciones (opcional)
              </label>
              <textarea
                rows={2}
                disabled={uploadingPrevio}
                value={previoObservaciones}
                onChange={(e) => setPrevioObservaciones(e.target.value)}
                placeholder="Ej. Oficio de autorización de inversión folio 2025-SOP-014."
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            {previoSubmitError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{previoSubmitError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button
                type="button"
                disabled={uploadingPrevio}
                onClick={() => setShowPrevioModal(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={uploadingPrevio}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {uploadingPrevio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{uploadingPrevio ? 'Subiendo archivo...' : 'Subir documento'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
