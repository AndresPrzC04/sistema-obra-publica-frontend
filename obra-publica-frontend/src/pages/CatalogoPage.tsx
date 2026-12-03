import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  ShieldAlert,
  FilePlus2,
  CheckCircle2,
  BookMarked,
  X,
  FileSpreadsheet,
  Upload,
  Pencil,
  Calendar,
  Download,
  Loader2,
  RefreshCw,
  FolderOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { validarArchivoExcel } from '../utils/businessRules';
import {
  downloadCatalogoTemplateCsv,
  importarCatalogoMaestroExcel,
  importarConceptosObraExcel,
} from '../utils/excelImport';
import { FileDropzone } from '../components/common/FileDropzone';
import { SatFirmaModal, type SatFirmaPayload } from '../components/common/SatFirmaModal';
import { useToast } from '../components/common/ToastProvider';
import {
  obrasService,
  type BackendConceptoMaestro,
  type BackendConceptoObra,
  type BackendImportacionExcelObra,
  type BackendResumenPresupuestoObra,
} from '../services/obras.service';
import {
  adminService,
  type BackendUnidadMedida,
} from '../services/admin.service';

const formatMXN = (amount: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(amount);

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

function getFileDisplayName(ruta?: string | null, fallback = 'dictamen_apu.pdf'): string {
  if (!ruta) return fallback;
  const parts = ruta.split(/[\\/]/);
  return parts[parts.length - 1] || fallback;
}

interface CatalogoPageProps {
  onNavigateSection?: (section: string) => void;
}

export const CatalogoPage: React.FC<CatalogoPageProps> = ({ onNavigateSection }) => {
  const { user } = useAuth();
  const { selectedObra, hasSelectedObra, selectedObraMontoContrato } = useObra();
  const { notifySuccess, notifyError } = useToast();
  const [downloadingApuId, setDownloadingApuId] = useState<number | null>(null);

  const idObraNum = useMemo(() => {
    const id = selectedObra.idObra ?? Number(selectedObra.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [selectedObra.id, selectedObra.idObra]);

  const isSuperintendente = user?.rol === 'SUPERINTENDENTE';
  const isResidente = user?.rol === 'RESIDENTE';
  const isAdmin = user?.rol === 'ADMINISTRADOR';
  const isDirectivo = user?.rol === 'DIRECTIVO';

  const canManageBaseConcept = !isDirectivo && (isSuperintendente || isAdmin);
  const canImportObraExcel = !isDirectivo && (isSuperintendente || isAdmin);
  const canImportMaestroExcel = !isDirectivo && isAdmin;
  const canInjectExtraordinario = !isDirectivo && isResidente;

  const [conceptos, setConceptos] = useState<BackendConceptoObra[]>([]);
  const [resumenPartidas, setResumenPartidas] =
    useState<BackendResumenPresupuestoObra | null>(null);
  const [catalogoMaestro, setCatalogoMaestro] = useState<BackendConceptoMaestro[]>([]);
  const [unidades, setUnidades] = useState<BackendUnidadMedida[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [partidaFilter, setPartidaFilter] = useState<string>('TODAS');
  const [tipoFilter, setTipoFilter] = useState<'TODOS' | 'ORDINARIO' | 'EXTRAORDINARIO'>('TODOS');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal crear / editar concepto ordinario (POST /obras/{id}/catalogo y PATCH /conceptos/{id_obra_concepto})
  const [showOrdModal, setShowOrdModal] = useState(false);
  const [editingConcept, setEditingConcept] = useState<BackendConceptoObra | null>(null);
  const [selectedMaestroId, setSelectedMaestroId] = useState('');
  const [savingOrd, setSavingOrd] = useState(false);
  const [ordFieldErrors, setOrdFieldErrors] = useState<Record<string, string>>({});
  const [ordForm, setOrdForm] = useState({
    partida: 'GENERAL',
    subpartida: 'GENERAL',
    clave_concepto: '',
    descripcion: '',
    id_unidad: '',
    cantidad_presupuestada: '',
    precio_unitario: '',
    fecha_inicio_programada: '',
    fecha_fin_programada: '',
  });

  // Modal extraordinario (Residente - POST /obras-contratos/conceptos/extraordinarios/upload)
  const [showExtModal, setShowExtModal] = useState(false);
  const [extFieldErrors, setExtFieldErrors] = useState<Record<string, string>>({});
  const [extForm, setExtForm] = useState({
    partida: 'EXTRAORDINARIOS',
    subpartida: 'EXTRAORDINARIOS',
    clave_concepto: '',
    descripcion: '',
    id_unidad: '',
    cantidad_presupuestada: '',
    precio_unitario: '',
    fecha_inicio_programada: '',
    fecha_fin_programada: '',
  });
  const [apuFiles, setApuFiles] = useState<File[]>([]);
  const [confirmExtSign, setConfirmExtSign] = useState(false);
  const [savingExt, setSavingExt] = useState(false);

  // Modal importar Excel (.xlsx) contra FastAPI (FormData + apiUpload)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTarget, setImportTarget] = useState<'obra' | 'maestro'>('obra');
  const [importHoja, setImportHoja] = useState('');
  const [selectedExcelFile, setSelectedExcelFile] = useState<File | null>(null);
  const [excelDragging, setExcelDragging] = useState(false);
  const [excelUploading, setExcelUploading] = useState(false);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [lastImportStats, setLastImportStats] = useState<BackendImportacionExcelObra | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const loadCatalogoData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [maestroList, unidadesList, conceptosList, resumen] = await Promise.all([
        obrasService.listCatalogoMaestro({ limit: 200 }).catch(() => [] as BackendConceptoMaestro[]),
        adminService.listUnidadesMedida().catch(() => [] as BackendUnidadMedida[]),
        idObraNum
          ? obrasService.listConceptosObra(idObraNum)
          : Promise.resolve([] as BackendConceptoObra[]),
        idObraNum
          ? obrasService
              .getResumenPartidasObra(idObraNum)
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      setCatalogoMaestro(maestroList);
      setUnidades(unidadesList);
      setConceptos(conceptosList);
      setResumenPartidas(resumen);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el catálogo de conceptos desde el servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [idObraNum]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      obrasService.listCatalogoMaestro({ limit: 200 }).catch(() => [] as BackendConceptoMaestro[]),
      adminService.listUnidadesMedida().catch(() => [] as BackendUnidadMedida[]),
      idObraNum
        ? obrasService.listConceptosObra(idObraNum)
        : Promise.resolve([] as BackendConceptoObra[]),
      idObraNum
        ? obrasService.getResumenPartidasObra(idObraNum).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([maestroList, unidadesList, conceptosList, resumen]) => {
        if (cancelled) return;
        setCatalogoMaestro(maestroList);
        setUnidades(unidadesList);
        setConceptos(conceptosList);
        setResumenPartidas(resumen);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar el catálogo de conceptos desde el servidor.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [idObraNum]);

  const unidadesById = useMemo(() => {
    const map: Record<number, BackendUnidadMedida> = {};
    for (const u of unidades) map[u.id_unidad] = u;
    return map;
  }, [unidades]);

  const partidasDisponibles = useMemo(() => {
    const names = new Set<string>();
    for (const c of conceptos) names.add(c.partida);
    return Array.from(names).sort();
  }, [conceptos]);

  const totalCalculado = useMemo(() => {
    if (resumenPartidas) {
      return Number(resumenPartidas.total_presupuesto_calculado ?? 0);
    }
    return conceptos.reduce((acc, c) => {
      const vol =
        Number(c.cantidad_presupuestada ?? 0) + Number(c.cantidad_adicional_autorizada ?? 0);
      return acc + vol * Number(c.precio_unitario ?? 0);
    }, 0);
  }, [resumenPartidas, conceptos]);

  const presupuestoTope = resumenPartidas
    ? Number(resumenPartidas.presupuesto_tope_obra ?? 0)
    : selectedObraMontoContrato;

  const saldoDisponible = resumenPartidas
    ? Number(resumenPartidas.saldo_disponible_catalogo ?? 0)
    : Math.max(0, presupuestoTope - totalCalculado);

  const porcentajeAsignado =
    presupuestoTope > 0 ? Math.min(100, (totalCalculado / presupuestoTope) * 100) : 0;

  const filteredConceptos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conceptos.filter((c) => {
      const isExt = Boolean(c.dictamen_apu_url || c.autorizado_por_residente);
      if (tipoFilter === 'EXTRAORDINARIO' && !isExt) return false;
      if (tipoFilter === 'ORDINARIO' && isExt) return false;
      if (partidaFilter !== 'TODAS' && c.partida !== partidaFilter) return false;
      if (!q) return true;
      const unitLabel = unidadesById[c.id_unidad]?.clave ?? '';
      return (
        c.clave_concepto.toLowerCase().includes(q) ||
        c.descripcion.toLowerCase().includes(q) ||
        c.partida.toLowerCase().includes(q) ||
        c.subpartida.toLowerCase().includes(q) ||
        unitLabel.toLowerCase().includes(q) ||
        (c.fecha_inicio_programada ?? '').includes(q) ||
        (c.fecha_fin_programada ?? '').includes(q)
      );
    });
  }, [conceptos, search, partidaFilter, tipoFilter, unidadesById]);

  const groupedByPartida = useMemo(() => {
    const groups = new Map<string, BackendConceptoObra[]>();
    for (const c of filteredConceptos) {
      const current = groups.get(c.partida) ?? [];
      current.push(c);
      groups.set(c.partida, current);
    }
    return Array.from(groups.entries()).map(([partida, items]) => {
      const subtotal = items.reduce((acc, c) => {
        const vol =
          Number(c.cantidad_presupuestada ?? 0) + Number(c.cantidad_adicional_autorizada ?? 0);
        return acc + vol * Number(c.precio_unitario ?? 0);
      }, 0);
      const incidenciaPct = totalCalculado > 0 ? (subtotal / totalCalculado) * 100 : 0;
      return { partida, items, subtotal, incidenciaPct };
    });
  }, [filteredConceptos, totalCalculado]);

  const openCreateOrdModal = () => {
    setErrorMsg(null);
    setOrdFieldErrors({});
    setEditingConcept(null);
    setSelectedMaestroId('');
    setOrdForm({
      partida: 'GENERAL',
      subpartida: 'GENERAL',
      clave_concepto: '',
      descripcion: '',
      id_unidad: unidades[0] ? String(unidades[0].id_unidad) : '',
      cantidad_presupuestada: '',
      precio_unitario: '',
      fecha_inicio_programada: selectedObra.fechaInicio ?? '',
      fecha_fin_programada: selectedObra.fechaFinIso ?? '',
    });
    setShowOrdModal(true);
  };

  const openEditConceptModal = (c: BackendConceptoObra) => {
    setErrorMsg(null);
    setOrdFieldErrors({});
    setEditingConcept(c);
    setSelectedMaestroId(String(c.id_concepto_maestro));
    setOrdForm({
      partida: c.partida,
      subpartida: c.subpartida,
      clave_concepto: c.clave_concepto,
      descripcion: c.descripcion,
      id_unidad: String(c.id_unidad),
      cantidad_presupuestada: String(c.cantidad_presupuestada),
      precio_unitario: String(c.precio_unitario),
      fecha_inicio_programada: c.fecha_inicio_programada ?? '',
      fecha_fin_programada: c.fecha_fin_programada ?? '',
    });
    setShowOrdModal(true);
  };

  const handleSelectMaestroTemplate = (idStr: string) => {
    setSelectedMaestroId(idStr);
    const tpl = catalogoMaestro.find((m) => String(m.id_concepto_maestro) === idStr);
    if (!tpl) return;
    setOrdForm((prev) => ({
      ...prev,
      partida: tpl.partida,
      subpartida: tpl.subpartida,
      clave_concepto: tpl.clave_concepto,
      descripcion: tpl.descripcion,
      id_unidad: String(tpl.id_unidad),
      precio_unitario:
        tpl.precio_referencia !== null && tpl.precio_referencia !== undefined
          ? String(tpl.precio_referencia)
          : prev.precio_unitario,
    }));
  };

  const handleSaveOrdinario = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!idObraNum) {
      setErrorMsg('Selecciona una obra válida antes de guardar conceptos.');
      return;
    }

    const claveNorm = ordForm.clave_concepto.trim().toUpperCase();
    const cantidad = Number(ordForm.cantidad_presupuestada);
    const pu = Number(ordForm.precio_unitario);
    const idUnidadNum = Number(ordForm.id_unidad);

    const errs: Record<string, string> = {};
    if (!ordForm.partida.trim()) errs.partida = 'Captura la partida.';
    if (!ordForm.subpartida.trim()) errs.subpartida = 'Captura la subpartida.';
    if (!claveNorm) errs.clave_concepto = 'Captura la clave del concepto.';
    if (!ordForm.descripcion.trim()) errs.descripcion = 'La descripción es obligatoria.';
    if (!Number.isInteger(idUnidadNum) || idUnidadNum <= 0) {
      errs.id_unidad = 'Selecciona una unidad de medida válida.';
    }
    if (ordForm.cantidad_presupuestada === '' || Number.isNaN(cantidad) || cantidad < 0) {
      errs.cantidad_presupuestada = 'Captura una cantidad válida (≥ 0).';
    }
    if (ordForm.precio_unitario === '' || Number.isNaN(pu) || pu <= 0) {
      errs.precio_unitario = 'El precio unitario debe ser mayor a $0.';
    }
    if (
      ordForm.fecha_inicio_programada &&
      ordForm.fecha_fin_programada &&
      ordForm.fecha_fin_programada < ordForm.fecha_inicio_programada
    ) {
      errs.fecha_fin_programada =
        'La fecha fin no puede ser anterior a la fecha inicio programada.';
    }
    setOrdFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingOrd(true);
    const opName = editingConcept ? 'Actualizar concepto de catálogo' : 'Agregar concepto de catálogo';
    try {
      if (editingConcept) {
        await obrasService.updateConceptoObra(editingConcept.id_obra_concepto, {
          id_unidad: idUnidadNum,
          partida: ordForm.partida.trim() || 'GENERAL',
          subpartida: ordForm.subpartida.trim() || 'GENERAL',
          clave_concepto: claveNorm,
          descripcion: ordForm.descripcion.trim(),
          cantidad_presupuestada: cantidad,
          precio_unitario: pu,
          fecha_inicio_programada: ordForm.fecha_inicio_programada || null,
          fecha_fin_programada: ordForm.fecha_fin_programada || null,
        });
        const msg = `Concepto ${claveNorm} actualizado correctamente.`;
        setSuccessMsg(msg);
        notifySuccess(opName, msg);
      } else {
        await obrasService.cargarCatalogoObra(idObraNum, [
          {
            id_obra: idObraNum,
            id_concepto_maestro: selectedMaestroId ? Number(selectedMaestroId) : null,
            id_unidad: idUnidadNum,
            partida: ordForm.partida.trim() || 'GENERAL',
            subpartida: ordForm.subpartida.trim() || 'GENERAL',
            clave_concepto: claveNorm,
            descripcion: ordForm.descripcion.trim(),
            cantidad_presupuestada: cantidad,
            precio_unitario: pu,
            fecha_inicio_programada: ordForm.fecha_inicio_programada || null,
            fecha_fin_programada: ordForm.fecha_fin_programada || null,
          },
        ]);
        const msg = `Concepto ordinario ${claveNorm} agregado al catálogo de la obra.`;
        setSuccessMsg(msg);
        notifySuccess(opName, msg);
      }

      setShowOrdModal(false);
      setEditingConcept(null);
      await loadCatalogoData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el concepto en el servidor.';
      setErrorMsg(msg);
      notifyError(opName, msg);
    } finally {
      setSavingOrd(false);
    }
  };

  const handleRequestExtraordinario = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const claveNorm = extForm.clave_concepto.trim().toUpperCase();
    const cantidad = Number(extForm.cantidad_presupuestada);
    const pu = Number(extForm.precio_unitario);
    const idUnidadNum = Number(extForm.id_unidad);

    const errs: Record<string, string> = {};
    if (!claveNorm) errs.clave_concepto = 'Captura la clave del concepto extraordinario.';
    if (!extForm.descripcion.trim()) errs.descripcion = 'La descripción es obligatoria.';
    if (!Number.isInteger(idUnidadNum) || idUnidadNum <= 0) {
      errs.id_unidad = 'Selecciona una unidad de medida válida.';
    }
    if (extForm.cantidad_presupuestada === '' || Number.isNaN(cantidad) || cantidad <= 0) {
      errs.cantidad_presupuestada = 'La cantidad debe ser mayor a 0.';
    }
    if (extForm.precio_unitario === '' || Number.isNaN(pu) || pu <= 0) {
      errs.precio_unitario = 'El precio unitario debe ser mayor a $0.';
    }
    if (
      extForm.fecha_inicio_programada &&
      extForm.fecha_fin_programada &&
      extForm.fecha_fin_programada < extForm.fecha_inicio_programada
    ) {
      errs.fecha_fin_programada =
        'La fecha fin no puede ser anterior a la fecha inicio programada.';
    }
    if (apuFiles.length === 0 || !apuFiles[0].name.toLowerCase().endsWith('.pdf')) {
      errs.apu = 'Evidencia requerida: adjunta el dictamen técnico APU en PDF.';
    }
    setExtFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setConfirmExtSign(true);
  };

  const handleConfirmExtraordinarioSign = async (payload: SatFirmaPayload) => {
    if (!idObraNum || !apuFiles[0]) {
      throw new Error('Selecciona una obra válida y adjunta el dictamen técnico en PDF.');
    }

    setSavingExt(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const opName = 'Inyectar concepto extraordinario';
    try {
      const formData = new FormData();
      formData.append('id_obra', String(idObraNum));
      formData.append('id_unidad', extForm.id_unidad);
      formData.append('clave_concepto', extForm.clave_concepto.trim().toUpperCase());
      formData.append('descripcion', extForm.descripcion.trim());
      formData.append('cantidad_presupuestada', extForm.cantidad_presupuestada);
      formData.append('precio_unitario', extForm.precio_unitario);
      formData.append('correo_confirmacion', payload.correo_confirmacion);
      formData.append('password_confirmacion', payload.password_confirmacion);
      formData.append('archivo_dictamen', apuFiles[0]);
      formData.append('partida', extForm.partida.trim() || 'EXTRAORDINARIOS');
      formData.append('subpartida', extForm.subpartida.trim() || 'EXTRAORDINARIOS');
      if (extForm.fecha_inicio_programada) {
        formData.append('fecha_inicio_programada', extForm.fecha_inicio_programada);
      }
      if (extForm.fecha_fin_programada) {
        formData.append('fecha_fin_programada', extForm.fecha_fin_programada);
      }

      const created = await obrasService.createConceptoExtraordinarioUpload(formData);
      setConfirmExtSign(false);
      setShowExtModal(false);
      setApuFiles([]);
      setExtFieldErrors({});
      setExtForm({
        partida: 'EXTRAORDINARIOS',
        subpartida: 'EXTRAORDINARIOS',
        clave_concepto: '',
        descripcion: '',
        id_unidad: unidades[0] ? String(unidades[0].id_unidad) : '',
        cantidad_presupuestada: '',
        precio_unitario: '',
        fecha_inicio_programada: '',
        fecha_fin_programada: '',
      });
      const msg = `Concepto extraordinario ${created.clave_concepto} inyectado con dictamen PDF y firma SAT.`;
      setSuccessMsg(msg);
      notifySuccess(opName, msg);
      await loadCatalogoData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo autorizar e inyectar el concepto extraordinario.';
      notifyError(opName, msg);
      throw err;
    } finally {
      setSavingExt(false);
    }
  };

  // --- Importación Excel (.xlsx) directa a FastAPI ---
  const handleSelectExcelFile = (file: File | undefined) => {
    if (!file) return;
    setExcelError(null);
    const check = validarArchivoExcel(file);
    if (!check.valido) {
      setExcelError(check.error ?? 'Archivo no válido (requiere .xlsx).');
      return;
    }
    setSelectedExcelFile(file);
  };

  const handleUploadExcelToBackend = async () => {
    if (!selectedExcelFile) return;
    setExcelError(null);
    setExcelUploading(true);
    setSuccessMsg(null);
    try {
      if (importTarget === 'obra') {
        if (!idObraNum) {
          throw new Error('Selecciona una obra válida para importar conceptos.');
        }
        const stats = await importarConceptosObraExcel(
          idObraNum,
          selectedExcelFile,
          importHoja
        );
        setLastImportStats(stats);
        const msg = `Importación Excel completada: ${stats.vinculados_a_obra} vinculados a obra · ${stats.reutilizados_maestro} reutilizados del catálogo maestro · ${stats.nuevos_en_maestro} nuevos en catálogo maestro.`;
        setSuccessMsg(msg);
        notifySuccess('Importar conceptos desde Excel', msg);
      } else {
        const imported = await importarCatalogoMaestroExcel(selectedExcelFile, importHoja);
        setLastImportStats(null);
        const msg = `Catálogo maestro actualizado desde Excel: ${imported.length} concepto(s) maestro(s) procesados.`;
        setSuccessMsg(msg);
        notifySuccess('Importar catálogo maestro Excel', msg);
      }

      setShowImportModal(false);
      setSelectedExcelFile(null);
      setImportHoja('');
      if (excelInputRef.current) excelInputRef.current.value = '';
      await loadCatalogoData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo importar el archivo Excel (.xlsx) en el servidor.';
      setExcelError(msg);
      notifyError('Importar catálogo desde Excel', msg);
    } finally {
      setExcelUploading(false);
    }
  };

  const handleDownloadDictamenApu = async (concepto: BackendConceptoObra) => {
    if (!idObraNum) return;
    setDownloadingApuId(concepto.id_obra_concepto);
    try {
      const { blob, fileName } = await obrasService.downloadDocumentoObra(
        idObraNum,
        'DICTAMEN_APU',
        concepto.id_obra_concepto
      );
      const resolvedName =
        fileName ||
        getFileDisplayName(
          concepto.dictamen_apu_url,
          `dictamen_apu_${concepto.clave_concepto}.pdf`
        );
      triggerBlobDownload(blob, resolvedName);
      notifySuccess('Descargar dictamen APU', `Archivo "${resolvedName}" descargado.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo descargar el dictamen APU desde el servidor.';
      setErrorMsg(msg);
      notifyError('Descargar dictamen APU', msg);
    } finally {
      setDownloadingApuId(null);
    }
  };

  const showActionColumn = canManageBaseConcept;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {hasSelectedObra
              ? `${selectedObra.nombre} · Contrato ${selectedObra.contrato} · Presupuesto y fechas programadas`
              : 'Catálogo de conceptos y catálogo maestro'}
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Catálogo de conceptos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadCatalogoData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {(canImportObraExcel || canImportMaestroExcel) && (
            <button
              type="button"
              onClick={() => {
                setExcelError(null);
                setSelectedExcelFile(null);
                setImportHoja('');
                setImportTarget(canImportObraExcel ? 'obra' : 'maestro');
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-semibold text-fg-soft cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-ok-fg" />
              <span>Importar Excel (.xlsx)</span>
            </button>
          )}

          {canManageBaseConcept && (
            <button
              type="button"
              disabled={!idObraNum}
              onClick={openCreateOrdModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar concepto base</span>
            </button>
          )}

          {canInjectExtraordinario && (
            <button
              type="button"
              disabled={!idObraNum}
              onClick={() => {
                setErrorMsg(null);
                setExtForm({
                  partida: 'EXTRAORDINARIOS',
                  subpartida: 'EXTRAORDINARIOS',
                  clave_concepto: '',
                  descripcion: '',
                  id_unidad: unidades[0] ? String(unidades[0].id_unidad) : '',
                  cantidad_presupuestada: '',
                  precio_unitario: '',
                  fecha_inicio_programada: selectedObra.fechaInicio ?? '',
                  fecha_fin_programada: selectedObra.fechaFinIso ?? '',
                });
                setApuFiles([]);
                setShowExtModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Inyectar extraordinario (APU)</span>
            </button>
          )}
        </div>
      </div>

      {/* Resumen presupuestal desde GET /obras/{id}/conceptos/resumen-partidas */}
      <div className="bg-surface border border-line rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-fg">
            Control de tope presupuestal ({resumenPartidas?.total_conceptos ?? conceptos.length}{' '}
            conceptos)
          </span>
          <span className="text-fg-soft">
            <strong>{formatMXN(totalCalculado)}</strong> de{' '}
            <strong>{formatMXN(presupuestoTope)}</strong> tope ({porcentajeAsignado.toFixed(1)}%)
          </span>
        </div>

        <div className="h-2 bg-subtle rounded-full overflow-hidden">
          <div
            className="h-full bg-brand rounded-full"
            style={{ width: `${porcentajeAsignado}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1 text-[11px]">
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Total Presupuesto Calculado</span>
            <strong className="text-accent text-xs">{formatMXN(totalCalculado)}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Presupuesto Tope Obra</span>
            <strong className="text-fg text-xs">{formatMXN(presupuestoTope)}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Saldo Disponible Catálogo</span>
            <strong className="text-ok-fg text-xs">{formatMXN(saldoDisponible)}</strong>
          </div>
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Catálogo Maestro Institucional</span>
            <strong className="text-fg text-xs">{catalogoMaestro.length} concepto(s)</strong>
          </div>
        </div>

        {resumenPartidas && resumenPartidas.partidas.length > 0 && (
          <div className="pt-2 border-t border-line flex flex-wrap gap-2 text-[11px]">
            {resumenPartidas.partidas.map((p) => (
              <span
                key={p.partida}
                className="px-2.5 py-1 rounded-md bg-canvas border border-line text-fg-soft"
              >
                <strong>{p.partida}</strong> ({p.cantidad_conceptos}):{' '}
                {formatMXN(Number(p.importe_subtotal))}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Resultado de última importación Excel */}
      {lastImportStats && (
        <div className="p-3.5 rounded-xl bg-info-bg/50 border border-info-line text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-fg">Resumen de importación Excel:</span>
            <span>
              Reutilizados del maestro:{' '}
              <strong className="text-accent">{lastImportStats.reutilizados_maestro}</strong>
            </span>
            <span>
              Nuevos en maestro:{' '}
              <strong className="text-ok-fg">{lastImportStats.nuevos_en_maestro}</strong>
            </span>
            <span>
              Vinculados a obra:{' '}
              <strong className="text-fg">{lastImportStats.vinculados_a_obra}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastImportStats(null)}
            className="underline text-fg-muted cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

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

      {/* Filtros */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por clave, concepto, partida, unidad o fecha"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg focus:border-brand"
          />
        </div>

        <select
          aria-label="Filtrar por partida"
          value={partidaFilter}
          onChange={(e) => setPartidaFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg-soft cursor-pointer"
        >
          <option value="TODAS">Todas las partidas</option>
          {partidasDisponibles.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por tipo de concepto"
          value={tipoFilter}
          onChange={(e) =>
            setTipoFilter(e.target.value as 'TODOS' | 'ORDINARIO' | 'EXTRAORDINARIO')
          }
          className="px-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg-soft cursor-pointer"
        >
          <option value="TODOS">Todos los tipos</option>
          <option value="ORDINARIO">Ordinarios</option>
          <option value="EXTRAORDINARIO">Extraordinarios (APU)</option>
        </select>
      </div>

      {/* Tabla agrupada por partidas */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Cargando catálogo de conceptos...</span>
          </div>
        ) : !idObraNum ? (
          <div className="p-10 text-center text-xs text-fg-muted">
            Selecciona una obra en &quot;Mis Obras&quot; para consultar su catálogo de conceptos.
          </div>
        ) : groupedByPartida.length === 0 ? (
          <div className="p-10 text-center text-xs text-fg-muted">
            No hay conceptos registrados o que coincidan con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-240 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                  <th className="py-3 px-4">Clave</th>
                  <th className="py-3 px-3">Concepto / Subpartida</th>
                  <th className="py-3 px-2">Fechas Programadas</th>
                  <th className="py-3 px-2">Unidad</th>
                  <th className="py-3 px-2 text-right">Cantidad (+Adic.)</th>
                  <th className="py-3 px-2 text-right">P.U.</th>
                  <th className="py-3 px-3 text-right">Importe</th>
                  <th className="py-3 px-3 text-right">%</th>
                  {showActionColumn && <th className="py-3 px-4 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {groupedByPartida.map(({ partida, items, subtotal, incidenciaPct }) => (
                  <React.Fragment key={partida}>
                    <tr className="bg-subtle/70">
                      <td
                        colSpan={showActionColumn ? 6 : 5}
                        className="py-2 px-4 text-[11px] font-bold uppercase tracking-wide text-fg"
                      >
                        {partida} ({items.length})
                      </td>
                      <td className="py-2 px-3 text-right text-[11px] font-bold text-fg whitespace-nowrap">
                        {formatMXN(subtotal)}
                      </td>
                      <td className="py-2 px-3 text-right text-[11px] font-semibold text-fg-muted">
                        {incidenciaPct.toFixed(1)}%
                      </td>
                      {showActionColumn && <td />}
                    </tr>

                    {items.map((c) => {
                      const cantBase = Number(c.cantidad_presupuestada ?? 0);
                      const cantAdic = Number(c.cantidad_adicional_autorizada ?? 0);
                      const pu = Number(c.precio_unitario ?? 0);
                      const importe = (cantBase + cantAdic) * pu;
                      const pctConcepto =
                        totalCalculado > 0 ? (importe / totalCalculado) * 100 : 0;
                      const isExt = Boolean(c.dictamen_apu_url || c.autorizado_por_residente);
                      const unitLabel =
                        unidadesById[c.id_unidad]?.clave ?? `U#${c.id_unidad}`;

                      return (
                        <tr key={c.id_obra_concepto} className="hover:bg-subtle/50">
                          <td className="py-3 px-4 whitespace-nowrap font-mono font-semibold text-accent align-top">
                            {c.clave_concepto}
                          </td>

                          <td className="py-3 px-3 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-fg">{c.descripcion}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                  isExt
                                    ? 'bg-warn-bg text-warn-fg'
                                    : 'bg-info-bg text-accent'
                                }`}
                              >
                                {isExt ? 'EXTRAORDINARIO' : 'ORDINARIO'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] text-fg-muted mt-0.5">
                              <span>Subpartida: {c.subpartida}</span>
                              {c.dictamen_apu_url && (
                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={downloadingApuId === c.id_obra_concepto}
                                    onClick={() => void handleDownloadDictamenApu(c)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-line-strong bg-canvas hover:border-brand text-accent font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {downloadingApuId === c.id_obra_concepto ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    <span className="truncate max-w-44">
                                      APU: {getFileDisplayName(c.dictamen_apu_url)}
                                    </span>
                                  </button>
                                  {onNavigateSection && (
                                    <button
                                      type="button"
                                      onClick={() => onNavigateSection('cierre')}
                                      className="inline-flex items-center gap-1 text-fg-muted hover:text-accent hover:underline cursor-pointer"
                                    >
                                      <FolderOpen className="w-3 h-3" />
                                      <span>Ver en Documentos</span>
                                    </button>
                                  )}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-2 whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-fg">
                              <Calendar className="w-3 h-3 text-accent shrink-0" />
                              <span>{c.fecha_inicio_programada ?? 'Sin inicio'}</span>
                            </div>
                            <div className="text-[10px] text-fg-muted pl-4">
                              al {c.fecha_fin_programada ?? 'Sin fin'}
                            </div>
                          </td>

                          <td className="py-3 px-2 text-fg-muted align-top">{unitLabel}</td>

                          <td className="py-3 px-2 text-right whitespace-nowrap align-top">
                            <span>{cantBase.toLocaleString('es-MX')}</span>
                            {cantAdic > 0 && (
                              <span className="ml-1 text-[10px] font-semibold text-ok-fg">
                                (+{cantAdic.toLocaleString('es-MX')})
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-2 text-right whitespace-nowrap font-medium text-fg align-top">
                            {formatMXN(pu)}
                          </td>

                          <td className="py-3 px-3 text-right font-semibold whitespace-nowrap align-top">
                            {formatMXN(importe)}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap text-fg-muted align-top">
                            {pctConcepto.toFixed(1)}%
                          </td>

                          {showActionColumn && (
                            <td className="py-3 px-4 text-right align-top whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditConceptModal(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-line-strong hover:border-brand text-[11px] font-medium text-fg-soft cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Alta / Edición de Concepto Ordinario */}
      {showOrdModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !savingOrd && setShowOrdModal(false)}
        >
          <form
            onSubmit={(e) => void handleSaveOrdinario(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-2xl w-full p-5 space-y-3.5 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-fg">
                  {editingConcept
                    ? `Editar concepto ${editingConcept.clave_concepto}`
                    : 'Agregar concepto al catálogo de obra'}
                </h3>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  {editingConcept
                    ? 'Actualiza fechas programadas, cantidad o precio unitario previos al congelamiento de línea base.'
                    : 'Vincula un concepto desde el Catálogo Maestro institucional o captura uno nuevo.'}
                </p>
              </div>
              <button
                type="button"
                disabled={savingOrd}
                onClick={() => setShowOrdModal(false)}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingConcept && catalogoMaestro.length > 0 && (
              <div className="p-3 rounded-lg bg-info-bg/40 border border-brand/30 space-y-1.5">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                  <BookMarked className="w-3.5 h-3.5" />
                  <span>Seleccionar desde Catálogo Maestro institucional</span>
                </label>
                <select
                  value={selectedMaestroId}
                  onChange={(e) => handleSelectMaestroTemplate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-surface cursor-pointer"
                >
                  <option value="">— Captura manual o elige concepto maestro —</option>
                  {catalogoMaestro.map((m) => (
                    <option key={m.id_concepto_maestro} value={String(m.id_concepto_maestro)}>
                      {m.clave_concepto} · {m.descripcion.slice(0, 75)} ({m.unidad})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Partida *</label>
                <input
                  type="text"
                  disabled={savingOrd}
                  value={ordForm.partida}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, partida: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, partida: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {ordFieldErrors.partida && (
                  <p className="text-[11px] text-danger-fg mt-1">{ordFieldErrors.partida}</p>
                )}
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Subpartida *</label>
                <input
                  type="text"
                  disabled={savingOrd}
                  value={ordForm.subpartida}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, subpartida: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, subpartida: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {ordFieldErrors.subpartida && (
                  <p className="text-[11px] text-danger-fg mt-1">{ordFieldErrors.subpartida}</p>
                )}
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Clave *</label>
                <input
                  type="text"
                  disabled={savingOrd}
                  placeholder="Ej. E01-010"
                  value={ordForm.clave_concepto}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, clave_concepto: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, clave_concepto: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono uppercase"
                />
                {ordFieldErrors.clave_concepto && (
                  <p className="text-[11px] text-danger-fg mt-1">{ordFieldErrors.clave_concepto}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-fg-muted mb-1">Descripción *</label>
              <textarea
                rows={2}
                disabled={savingOrd}
                value={ordForm.descripcion}
                onChange={(e) => {
                  setOrdForm({ ...ordForm, descripcion: e.target.value });
                  setOrdFieldErrors((p) => ({ ...p, descripcion: '' }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {ordFieldErrors.descripcion && (
                <p className="text-[11px] text-danger-fg mt-1">{ordFieldErrors.descripcion}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Unidad *</label>
                <select
                  value={ordForm.id_unidad}
                  disabled={savingOrd}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, id_unidad: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, id_unidad: '' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  <option value="">Selecciona unidad</option>
                  {unidades.map((u) => (
                    <option key={u.id_unidad} value={String(u.id_unidad)}>
                      {u.clave} · {u.nombre}
                    </option>
                  ))}
                </select>
                {ordFieldErrors.id_unidad && (
                  <p className="text-[11px] text-danger-fg mt-1">{ordFieldErrors.id_unidad}</p>
                )}
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Cantidad *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={savingOrd}
                  value={ordForm.cantidad_presupuestada}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, cantidad_presupuestada: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, cantidad_presupuestada: '' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {ordFieldErrors.cantidad_presupuestada && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {ordFieldErrors.cantidad_presupuestada}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Precio Unitario MXN *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={savingOrd}
                  value={ordForm.precio_unitario}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, precio_unitario: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, precio_unitario: '' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {ordFieldErrors.precio_unitario && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {ordFieldErrors.precio_unitario}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-info-bg/30 border border-info-line">
              <div>
                <label className="block text-[10px] font-semibold text-fg-soft mb-1">
                  Fecha inicio programada
                </label>
                <input
                  type="date"
                  disabled={savingOrd}
                  value={ordForm.fecha_inicio_programada}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, fecha_inicio_programada: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, fecha_fin_programada: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-fg-soft mb-1">
                  Fecha fin programada
                </label>
                <input
                  type="date"
                  disabled={savingOrd}
                  value={ordForm.fecha_fin_programada}
                  onChange={(e) => {
                    setOrdForm({ ...ordForm, fecha_fin_programada: e.target.value });
                    setOrdFieldErrors((p) => ({ ...p, fecha_fin_programada: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                />
                {ordFieldErrors.fecha_fin_programada && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {ordFieldErrors.fecha_fin_programada}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={savingOrd}
                onClick={() => setShowOrdModal(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingOrd}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingOrd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{editingConcept ? 'Guardar cambios' : 'Guardar concepto'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Importar Excel (.xlsx) a FastAPI */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !excelUploading && setShowImportModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-xl w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-ok-fg shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    Importar Catálogo desde Excel (.xlsx)
                  </h3>
                  <p className="text-[11px] text-fg-muted mt-0.5">
                    Carga un libro Excel (.xlsx) para registrar partidas y conceptos de forma masiva.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={excelUploading}
                onClick={() => setShowImportModal(false)}
                aria-label="Cerrar"
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Destino de importación
                </label>
                <select
                  value={importTarget}
                  disabled={excelUploading}
                  onChange={(e) => setImportTarget(e.target.value as 'obra' | 'maestro')}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  {canImportObraExcel && (
                    <option value="obra">
                      Catálogo de la obra activa ({selectedObra.nombre || 'Obra seleccionada'})
                    </option>
                  )}
                  {canImportMaestroExcel && (
                    <option value="maestro">Catálogo Maestro Institucional</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Nombre de hoja (opcional)
                </label>
                <input
                  type="text"
                  disabled={excelUploading}
                  value={importHoja}
                  onChange={(e) => setImportHoja(e.target.value)}
                  placeholder="Ej. M0448 (vacío = primera hoja)"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-canvas border border-line text-[11px]">
              <span className="text-fg-soft">Formato requerido: Excel (.xlsx)</span>
              <button
                type="button"
                onClick={downloadCatalogoTemplateCsv}
                className="inline-flex items-center gap-1 text-accent font-semibold hover:underline cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Plantilla de columnas</span>
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setExcelDragging(true);
              }}
              onDragLeave={() => setExcelDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setExcelDragging(false);
                handleSelectExcelFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => excelInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                excelDragging
                  ? 'border-brand bg-info-bg/50'
                  : 'border-line-strong hover:border-brand bg-canvas/50'
              }`}
            >
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx"
                onChange={(e) => handleSelectExcelFile(e.target.files?.[0])}
                className="hidden"
              />
              <Upload className="w-7 h-7 text-ok-fg mx-auto mb-2" />
              <p className="text-xs font-semibold text-fg">
                {selectedExcelFile
                  ? `Archivo listo: ${selectedExcelFile.name}`
                  : 'Arrastra tu archivo Excel (.xlsx) aquí o haz clic para seleccionar'}
              </p>
              <p className="text-[11px] text-fg-muted mt-1">
                El servidor procesará partidas, conceptos maestro y vinculación a obra.
              </p>
            </div>

            {excelError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{excelError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={excelUploading}
                onClick={() => setShowImportModal(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!selectedExcelFile || excelUploading}
                onClick={() => void handleUploadExcelToBackend()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-40 text-white font-semibold cursor-pointer"
              >
                {excelUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{excelUploading ? 'Importando...' : 'Subir e importar Excel'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Inyectar concepto extraordinario (Residente - RF-RES-04) */}
      {showExtModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !savingExt && setShowExtModal(false)}
        >
          <form
            onSubmit={handleRequestExtraordinario}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-2xl w-full p-5 space-y-3.5 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-fg">
                  Inyectar Concepto Extraordinario
                </h3>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Adjunta el dictamen técnico APU en PDF y valida con la firma electrónica SAT del
                  Residente de Obra.
                </p>
              </div>
              <button
                type="button"
                disabled={savingExt}
                onClick={() => setShowExtModal(false)}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Partida (ej. EXTRAORDINARIOS)"
                value={extForm.partida}
                onChange={(e) => setExtForm({ ...extForm, partida: e.target.value })}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              <input
                type="text"
                placeholder="Subpartida"
                value={extForm.subpartida}
                onChange={(e) => setExtForm({ ...extForm, subpartida: e.target.value })}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              <div>
                <input
                  type="text"
                  placeholder="Clave (ej. EXT-001) *"
                  value={extForm.clave_concepto}
                  onChange={(e) => {
                    setExtForm({ ...extForm, clave_concepto: e.target.value });
                    setExtFieldErrors((p) => ({ ...p, clave_concepto: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono uppercase"
                />
                {extFieldErrors.clave_concepto && (
                  <p className="text-[11px] text-danger-fg mt-1">{extFieldErrors.clave_concepto}</p>
                )}
              </div>
            </div>

            <div>
              <input
                type="text"
                placeholder="Descripción del concepto extraordinario *"
                value={extForm.descripcion}
                onChange={(e) => {
                  setExtForm({ ...extForm, descripcion: e.target.value });
                  setExtFieldErrors((p) => ({ ...p, descripcion: '' }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {extFieldErrors.descripcion && (
                <p className="text-[11px] text-danger-fg mt-1">{extFieldErrors.descripcion}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <select
                  value={extForm.id_unidad}
                  onChange={(e) => {
                    setExtForm({ ...extForm, id_unidad: e.target.value });
                    setExtFieldErrors((p) => ({ ...p, id_unidad: '' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  <option value="">Unidad *</option>
                  {unidades.map((u) => (
                    <option key={u.id_unidad} value={String(u.id_unidad)}>
                      {u.clave} · {u.nombre}
                    </option>
                  ))}
                </select>
                {extFieldErrors.id_unidad && (
                  <p className="text-[11px] text-danger-fg mt-1">{extFieldErrors.id_unidad}</p>
                )}
              </div>
              <div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Cantidad *"
                  value={extForm.cantidad_presupuestada}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => {
                    setExtForm({ ...extForm, cantidad_presupuestada: e.target.value });
                    setExtFieldErrors((p) => ({ ...p, cantidad_presupuestada: '' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {extFieldErrors.cantidad_presupuestada && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {extFieldErrors.cantidad_presupuestada}
                  </p>
                )}
              </div>
              <div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Precio Unitario MXN *"
                  value={extForm.precio_unitario}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => {
                    setExtForm({ ...extForm, precio_unitario: e.target.value });
                    setExtFieldErrors((p) => ({ ...p, precio_unitario: '' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-line-strong bg-canvas"
                />
                {extFieldErrors.precio_unitario && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {extFieldErrors.precio_unitario}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-info-bg/30 border border-info-line">
              <div>
                <label className="block text-[10px] font-semibold text-fg-soft mb-1">
                  Fecha inicio programada
                </label>
                <input
                  type="date"
                  value={extForm.fecha_inicio_programada}
                  onChange={(e) => {
                    setExtForm({ ...extForm, fecha_inicio_programada: e.target.value });
                    setExtFieldErrors((p) => ({ ...p, fecha_fin_programada: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-fg-soft mb-1">
                  Fecha fin programada
                </label>
                <input
                  type="date"
                  value={extForm.fecha_fin_programada}
                  onChange={(e) => {
                    setExtForm({ ...extForm, fecha_fin_programada: e.target.value });
                    setExtFieldErrors((p) => ({ ...p, fecha_fin_programada: '' }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                />
                {extFieldErrors.fecha_fin_programada && (
                  <p className="text-[11px] text-danger-fg mt-1">
                    {extFieldErrors.fecha_fin_programada}
                  </p>
                )}
              </div>
            </div>

            <div>
              <FileDropzone
                files={apuFiles}
                onChange={(f) => {
                  setApuFiles(f);
                  setExtFieldErrors((p) => ({ ...p, apu: '' }));
                }}
                maxFiles={1}
                accept=".pdf"
                helperText="Adjunta el dictamen técnico y APU autorizado (PDF, máx. 25 MB) *"
              />
              {extFieldErrors.apu && (
                <p className="text-[11px] text-danger-fg mt-1">{extFieldErrors.apu}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                disabled={savingExt}
                onClick={() => setShowExtModal(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingExt}
                className="px-3.5 py-1.5 text-xs rounded-lg bg-brand text-white font-semibold cursor-pointer"
              >
                Continuar a firma SAT
              </button>
            </div>
          </form>
        </div>
      )}

      <SatFirmaModal
        open={confirmExtSign}
        title="Firmar inyección de concepto extraordinario"
        description={`Autoriza con tus credenciales SAT la incorporación del concepto extraordinario ${extForm.clave_concepto.toUpperCase()} con dictamen APU adjunto.`}
        summaryItems={[
          { label: 'Obra', value: selectedObra.nombre },
          { label: 'Clave concepto', value: extForm.clave_concepto.trim().toUpperCase() || '—' },
          {
            label: 'Importe estimado',
            value: formatMXN(
              (Number(extForm.cantidad_presupuestada) || 0) * (Number(extForm.precio_unitario) || 0)
            ),
          },
          { label: 'Dictamen APU', value: apuFiles[0]?.name ?? 'PDF adjunto' },
        ]}
        confirmLabel="Autorizar y firmar"
        onCancel={() => !savingExt && setConfirmExtSign(false)}
        onSign={handleConfirmExtraordinarioSign}
      />
    </div>
  );
};
