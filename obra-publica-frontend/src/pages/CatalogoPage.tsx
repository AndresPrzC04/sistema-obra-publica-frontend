import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Lock,
  ShieldAlert,
  FilePlus2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  BookMarked,
  FileSpreadsheet,
  Pencil,
  RefreshCw,
  Loader2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra, type ObraConceptoView } from '../context/ObraContext';
import {
  obrasService,
  toNumber,
  type ConceptoMaestroPublic,
  type ImportacionExcelObraPublic,
} from '../services/obras.service';
import { FileDropzone } from '../components/common/FileDropzone';
import { ConfirmActionModal } from '../components/common/ConfirmActionModal';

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

export const CatalogoPage: React.FC = () => {
  const { user } = useAuth();
  const {
    idObra,
    selectedObra,
    selectedObraMontoContrato,
    selectedConceptos: conceptos,
    resumenPartidas,
    unidadesMedida,
    loadingDetail,
    refreshObraData,
  } = useObra();

  const [catalogoMaestro, setCatalogoMaestro] = useState<ConceptoMaestroPublic[]>([]);
  const [loadingMaestro, setLoadingMaestro] = useState(false);

  const [search, setSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState<'TODOS' | 'ORDINARIO' | 'EXTRAORDINARIO'>('TODOS');
  const [partidaFilter, setPartidaFilter] = useState<string>('TODAS');
  const [expandedIds, setExpandedIds] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastImportSummary, setLastImportSummary] = useState<ImportacionExcelObraPublic | null>(
    null
  );

  // Modal alta ordinaria (Superintendente / Admin)
  const [showAddOrdModal, setShowAddOrdModal] = useState(false);
  const [selectedMaestroId, setSelectedMaestroId] = useState<string>('');
  const [ordForm, setOrdForm] = useState({
    partida: 'GENERAL',
    subpartida: 'GENERAL',
    clave: '',
    descripcion: '',
    idUnidad: '',
    cantidad: '',
    precioUnitario: '',
  });
  const [submittingOrd, setSubmittingOrd] = useState(false);

  // Modal editar concepto ordinario (PATCH /conceptos/{id_obra_concepto})
  const [editTarget, setEditTarget] = useState<ObraConceptoView | null>(null);
  const [editForm, setEditForm] = useState({
    partida: '',
    subpartida: '',
    clave: '',
    descripcion: '',
    idUnidad: '',
    cantidad: '',
    precioUnitario: '',
  });
  const [submittingEdit, setSubmittingEdit] = useState(false);

  // Modal importación Excel (.xlsx)
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [excelScope, setExcelScope] = useState<'obra' | 'maestro'>('obra');
  const [excelFiles, setExcelFiles] = useState<File[]>([]);
  const [excelHoja, setExcelHoja] = useState('');
  const [submittingExcel, setSubmittingExcel] = useState(false);

  // Modal extraordinario (Residente - RF-RES-04)
  const [showAddExtModal, setShowAddExtModal] = useState(false);
  const [extForm, setExtForm] = useState({
    partida: 'EXTRAORDINARIOS',
    subpartida: 'EXTRAORDINARIOS',
    clave: '',
    descripcion: '',
    idUnidad: '',
    cantidad: '',
    precioUnitario: '',
    dictamenApuUrl: '',
  });
  const [apuFiles, setApuFiles] = useState<File[]>([]);
  const [confirmExtSign, setConfirmExtSign] = useState(false);
  const [submittingExt, setSubmittingExt] = useState(false);

  const isSuperintendente = user?.rol === 'SUPERINTENDENTE';
  const isResidente = user?.rol === 'RESIDENTE';
  const isAdmin = user?.rol === 'ADMINISTRADOR';

  const canManageOrdinarios = isSuperintendente || isAdmin;
  const canImportMaestro = isAdmin || isResidente;
  const obraCongelada =
    selectedObra.estado === 'FINIQUITADA' || selectedObra.estado === 'SUSPENDIDA';

  const loadCatalogoMaestro = useCallback(async () => {
    setLoadingMaestro(true);
    try {
      const data = await obrasService.getCatalogoMaestro({ limit: 500 });
      setCatalogoMaestro(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el Catálogo Maestro del servidor.'
      );
    } finally {
      setLoadingMaestro(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogoMaestro();
  }, [loadCatalogoMaestro]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Partidas presentes dinámicamente en los conceptos de la obra
  const partidasDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const c of conceptos) {
      if (c.partida) set.add(c.partida);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [conceptos]);

  // Partidas del catálogo maestro para agrupar el selector
  const maestroGrouped = useMemo(() => {
    const map = new Map<string, ConceptoMaestroPublic[]>();
    for (const item of catalogoMaestro) {
      if (!item.activo) continue;
      const key = item.partida || 'GENERAL';
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [catalogoMaestro]);

  // Totales financieros
  const totalesPresupuesto = useMemo(() => {
    let importeOrdinario = 0;
    let totalGeneral = 0;
    for (const c of conceptos) {
      const volTotal = c.cantidadPresupuestada + c.cantidadAdicionalAutorizada;
      const imp = volTotal * c.precioUnitario;
      totalGeneral += imp;
      if (c.tipo === 'ORDINARIO') {
        importeOrdinario += c.cantidadPresupuestada * c.precioUnitario;
      }
    }
    const backendTotal = resumenPartidas
      ? toNumber(resumenPartidas.total_presupuesto_calculado, totalGeneral)
      : totalGeneral;
    const topeObra = resumenPartidas
      ? toNumber(resumenPartidas.presupuesto_tope_obra, selectedObraMontoContrato)
      : selectedObraMontoContrato;
    const saldoDisponible = resumenPartidas
      ? toNumber(resumenPartidas.saldo_disponible_catalogo, Math.max(0, topeObra - backendTotal))
      : Math.max(0, topeObra - backendTotal);

    return { importeOrdinario, totalGeneral: backendTotal, topeObra, saldoDisponible };
  }, [conceptos, resumenPartidas, selectedObraMontoContrato]);

  const porcentajeAsignado =
    totalesPresupuesto.topeObra > 0
      ? Math.min(100, (totalesPresupuesto.totalGeneral / totalesPresupuesto.topeObra) * 100)
      : 0;

  // Conceptos filtrados y agrupados por partida -> subpartida
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conceptos.filter((c) => {
      if (tipoFilter !== 'TODOS' && c.tipo !== tipoFilter) return false;
      if (partidaFilter !== 'TODAS' && c.partida !== partidaFilter) return false;
      if (!q) return true;
      return (
        c.clave.toLowerCase().includes(q) ||
        c.descripcion.toLowerCase().includes(q) ||
        c.unidad.toLowerCase().includes(q) ||
        c.partida.toLowerCase().includes(q) ||
        c.subpartida.toLowerCase().includes(q)
      );
    });
  }, [conceptos, search, tipoFilter, partidaFilter]);

  const groupedByPartida = useMemo(() => {
    const partMap = new Map<
      string,
      Map<string, ObraConceptoView[]>
    >();

    for (const c of filtered) {
      const partName = c.partida || 'GENERAL';
      const subName = c.subpartida || 'GENERAL';
      if (!partMap.has(partName)) {
        partMap.set(partName, new Map());
      }
      const subMap = partMap.get(partName)!;
      const list = subMap.get(subName) ?? [];
      list.push(c);
      subMap.set(subName, list);
    }

    return Array.from(partMap.entries()).map(([partidaNombre, subMap]) => {
      const subpartidas = Array.from(subMap.entries()).map(([subNombre, items]) => {
        const subtotalSub = items.reduce(
          (acc, item) =>
            acc +
            (item.cantidadPresupuestada + item.cantidadAdicionalAutorizada) *
              item.precioUnitario,
          0
        );
        return { subpartida: subNombre, items, subtotal: subtotalSub };
      });

      const subtotalPartida = subpartidas.reduce((acc, s) => acc + s.subtotal, 0);
      const incidenciaPct =
        totalesPresupuesto.totalGeneral > 0
          ? (subtotalPartida / totalesPresupuesto.totalGeneral) * 100
          : 0;

      return {
        partida: partidaNombre,
        subpartidas,
        subtotal: subtotalPartida,
        incidenciaPct,
      };
    });
  }, [filtered, totalesPresupuesto.totalGeneral]);

  const defaultUnidadId =
    unidadesMedida.length > 0 ? String(unidadesMedida[0].id_unidad) : '';

  const handleSelectMaestroTemplate = (idStr: string) => {
    setSelectedMaestroId(idStr);
    if (!idStr) return;
    const tpl = catalogoMaestro.find((m) => String(m.id_concepto_maestro) === idStr);
    if (!tpl) return;
    setOrdForm((prev) => ({
      ...prev,
      partida: tpl.partida || 'GENERAL',
      subpartida: tpl.subpartida || 'GENERAL',
      clave: tpl.clave_concepto,
      descripcion: tpl.descripcion,
      idUnidad: String(tpl.id_unidad),
      precioUnitario:
        tpl.precio_referencia !== null && tpl.precio_referencia !== undefined
          ? String(tpl.precio_referencia)
          : prev.precioUnitario,
    }));
  };

  const handleSaveOrdinario = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (idObra === null) {
      setErrorMsg('No hay una obra seleccionada.');
      return;
    }

    const cantidad = Number(ordForm.cantidad);
    const pu = Number(ordForm.precioUnitario);
    const idUnidadNum = Number(ordForm.idUnidad || defaultUnidadId);

    if (Number.isNaN(cantidad) || cantidad < 0 || Number.isNaN(pu) || pu <= 0) {
      setErrorMsg('Captura una cantidad (≥ 0) y un precio unitario (> 0) válidos.');
      return;
    }

    if (!selectedMaestroId && (!ordForm.clave.trim() || !ordForm.descripcion.trim() || !idUnidadNum)) {
      setErrorMsg('Selecciona un concepto del Catálogo Maestro o captura clave, descripción y unidad.');
      return;
    }

    setSubmittingOrd(true);
    try {
      await obrasService.cargarCatalogoObra(idObra, [
        {
          id_obra: idObra,
          id_concepto_maestro: selectedMaestroId ? Number(selectedMaestroId) : null,
          id_unidad: idUnidadNum || null,
          partida: ordForm.partida.trim() || 'GENERAL',
          subpartida: ordForm.subpartida.trim() || 'GENERAL',
          clave_concepto: ordForm.clave.trim().toUpperCase() || null,
          descripcion: ordForm.descripcion.trim() || null,
          cantidad_presupuestada: cantidad,
          precio_unitario: pu,
        },
      ]);

      setShowAddOrdModal(false);
      setSelectedMaestroId('');
      setOrdForm({
        partida: 'GENERAL',
        subpartida: 'GENERAL',
        clave: '',
        descripcion: '',
        idUnidad: defaultUnidadId,
        cantidad: '',
        precioUnitario: '',
      });
      setSuccessMsg('Concepto ordinario vinculado al catálogo de la obra correctamente.');
      await Promise.all([refreshObraData(), loadCatalogoMaestro()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo agregar el concepto ordinario.'
      );
    } finally {
      setSubmittingOrd(false);
    }
  };

  const openEditModal = (c: ObraConceptoView) => {
    setErrorMsg(null);
    setEditTarget(c);
    setEditForm({
      partida: c.partida,
      subpartida: c.subpartida,
      clave: c.clave_concepto,
      descripcion: c.descripcion,
      idUnidad: String(c.id_unidad),
      cantidad: String(c.cantidadPresupuestada),
      precioUnitario: String(c.precioUnitario),
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cantidad = Number(editForm.cantidad);
    const pu = Number(editForm.precioUnitario);
    if (Number.isNaN(cantidad) || cantidad < 0 || Number.isNaN(pu) || pu <= 0) {
      setErrorMsg('Cantidad debe ser ≥ 0 y Precio Unitario debe ser > 0.');
      return;
    }

    setSubmittingEdit(true);
    try {
      await obrasService.updateConceptoObra(editTarget.id_obra_concepto, {
        id_unidad: editForm.idUnidad ? Number(editForm.idUnidad) : undefined,
        partida: editForm.partida.trim() || undefined,
        subpartida: editForm.subpartida.trim() || undefined,
        clave_concepto: editForm.clave.trim().toUpperCase() || undefined,
        descripcion: editForm.descripcion.trim() || undefined,
        cantidad_presupuestada: cantidad,
        precio_unitario: pu,
      });
      setEditTarget(null);
      setSuccessMsg(`Concepto ${editForm.clave.trim().toUpperCase()} actualizado correctamente.`);
      await refreshObraData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo actualizar el concepto.'
      );
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleImportExcel = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (excelFiles.length === 0) {
      setErrorMsg('Selecciona un archivo Excel (.xlsx) antes de importar.');
      return;
    }

    const file = excelFiles[0];
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setErrorMsg('El archivo debe tener extensión .xlsx.');
      return;
    }

    setSubmittingExcel(true);
    try {
      if (excelScope === 'obra') {
        if (idObra === null) {
          throw new Error('Selecciona una obra activa para importar su catálogo.');
        }
        const summary = await obrasService.importarCatalogoObraExcel(
          idObra,
          file,
          excelHoja
        );
        setLastImportSummary(summary);
        setSuccessMsg(
          `Importación Excel completada: ${summary.vinculados_a_obra} vinculados a obra (${summary.reutilizados_maestro} reutilizados del maestro, ${summary.nuevos_en_maestro} nuevos en maestro).`
        );
        await Promise.all([refreshObraData(), loadCatalogoMaestro()]);
      } else {
        const imported = await obrasService.importarCatalogoMaestroExcel(file, excelHoja);
        setSuccessMsg(
          `Catálogo Maestro actualizado desde Excel: ${imported.length} concepto(s) procesados.`
        );
        await loadCatalogoMaestro();
      }
      setExcelFiles([]);
      setExcelHoja('');
      setShowExcelModal(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo importar el archivo Excel.'
      );
    } finally {
      setSubmittingExcel(false);
    }
  };

  const handleRequestExtraordinario = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const claveNorm = extForm.clave.trim().toUpperCase();
    const cantidad = Number(extForm.cantidad);
    const pu = Number(extForm.precioUnitario);
    const idUnidadNum = Number(extForm.idUnidad || defaultUnidadId);
    const apuRef = extForm.dictamenApuUrl.trim() || apuFiles[0]?.name || '';

    if (!claveNorm || !extForm.descripcion.trim() || cantidad <= 0 || pu <= 0 || !idUnidadNum) {
      setErrorMsg('Completa clave, descripción, unidad, cantidad (> 0) y precio unitario (> 0).');
      return;
    }

    if (!apuRef) {
      setErrorMsg(
        'Evidencia requerida (RN-RES-04.1): adjunta el archivo PDF del dictamen APU o captura su URL.'
      );
      return;
    }

    setConfirmExtSign(true);
  };

  const handleConfirmExtraordinarioSign = async ({ firma }: { firma?: string }) => {
    if (idObra === null || !firma) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmittingExt(true);

    try {
      const claveNorm = extForm.clave.trim().toUpperCase();
      const idUnidadNum = Number(extForm.idUnidad || defaultUnidadId);
      const apuRef =
        extForm.dictamenApuUrl.trim() ||
        `docs/apu/${apuFiles[0]?.name ?? `${claveNorm}_APU.pdf`}`;

      await obrasService.inyectarConceptoExtraordinario({
        id_obra: idObra,
        id_unidad: idUnidadNum,
        partida: extForm.partida.trim() || 'EXTRAORDINARIOS',
        subpartida: extForm.subpartida.trim() || 'EXTRAORDINARIOS',
        clave_concepto: claveNorm,
        descripcion: extForm.descripcion.trim(),
        cantidad_presupuestada: Number(extForm.cantidad),
        precio_unitario: Number(extForm.precioUnitario),
        dictamen_apu_url: apuRef,
        firma_electronica_residente: firma,
      });

      setConfirmExtSign(false);
      setShowAddExtModal(false);
      setExtForm({
        partida: 'EXTRAORDINARIOS',
        subpartida: 'EXTRAORDINARIOS',
        clave: '',
        descripcion: '',
        idUnidad: defaultUnidadId,
        cantidad: '',
        precioUnitario: '',
        dictamenApuUrl: '',
      });
      setApuFiles([]);
      setSuccessMsg(
        `Concepto extraordinario ${claveNorm} autorizado con firma electrónica e inyectado en el catálogo (RF-RES-04).`
      );
      await refreshObraData();
    } catch (err) {
      setConfirmExtSign(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo inyectar el concepto extraordinario.'
      );
    } finally {
      setSubmittingExt(false);
    }
  };

  const showActionsColumn = canManageOrdinarios && !obraCongelada;
  const totalColumns = showActionsColumn ? 9 : 8;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            Contrato {selectedObra.contrato} · Presupuesto por partidas y subpartidas
          </p>
          <h1 className="text-2xl font-normal text-fg tracking-tight mt-0.5">
            Catálogo de conceptos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void Promise.all([refreshObraData(), loadCatalogoMaestro()])}
            disabled={loadingDetail || loadingMaestro}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface text-xs font-medium text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingDetail || loadingMaestro ? 'animate-spin' : ''}`}
            />
            <span>Actualizar</span>
          </button>

          {(canManageOrdinarios || canImportMaestro) && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setExcelScope(canManageOrdinarios ? 'obra' : 'maestro');
                setShowExcelModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line-strong bg-surface hover:border-brand text-xs font-semibold text-fg-soft cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-ok-fg" />
              <span>Importar Excel (.xlsx)</span>
            </button>
          )}

          {canManageOrdinarios && (
            <button
              type="button"
              disabled={obraCongelada || idObra === null}
              onClick={() => {
                setErrorMsg(null);
                setOrdForm((prev) => ({ ...prev, idUnidad: prev.idUnidad || defaultUnidadId }));
                setShowAddOrdModal(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                obraCongelada || idObra === null
                  ? 'bg-line text-fg-muted cursor-not-allowed'
                  : 'bg-brand hover:bg-brand-hover text-white cursor-pointer'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Agregar concepto base</span>
            </button>
          )}

          {isResidente && (
            <button
              type="button"
              disabled={obraCongelada || idObra === null}
              onClick={() => {
                setErrorMsg(null);
                setExtForm((prev) => ({ ...prev, idUnidad: prev.idUnidad || defaultUnidadId }));
                setShowAddExtModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Inyectar extraordinario (APU)</span>
            </button>
          )}
        </div>
      </div>

      {/* Tarjeta de control presupuestal */}
      <div className="bg-surface border border-line rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-fg">
              Control de tope presupuestal (Resumen por Partidas)
            </span>
            {obraCongelada && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                <Lock className="w-3 h-3" /> Obra congelada
              </span>
            )}
          </div>
          <span className="text-fg-soft">
            <strong>{formatMXN(totalesPresupuesto.totalGeneral)}</strong> de{' '}
            <strong>{formatMXN(totalesPresupuesto.topeObra)}</strong> tope de obra (
            {porcentajeAsignado.toFixed(1)}%)
          </span>
        </div>

        <div className="h-2 bg-subtle rounded-full overflow-hidden">
          <div className="h-full bg-brand rounded-full" style={{ width: `${porcentajeAsignado}%` }} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-[11px]">
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Total Presupuesto Calculado</span>
            <strong className="text-accent text-xs">
              {formatMXN(totalesPresupuesto.totalGeneral)}
            </strong>
          </div>
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Saldo Disponible en Catálogo</span>
            <strong className="text-ok-fg text-xs">
              {formatMXN(totalesPresupuesto.saldoDisponible)}
            </strong>
          </div>
          <div className="p-2.5 rounded-lg bg-canvas border border-line">
            <span className="text-fg-muted block">Conceptos / Catálogo Maestro</span>
            <strong className="text-fg text-xs">
              {conceptos.length} en obra · {catalogoMaestro.length} en maestro
            </strong>
          </div>
        </div>
      </div>

      {/* Resumen visual de última importación Excel */}
      {lastImportSummary && (
        <div className="bg-info-bg/50 border border-brand/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-fg flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-accent" />
              Resumen de importación Excel a la obra
            </p>
            <div className="flex flex-wrap gap-4 text-[11px] text-fg-soft">
              <span>
                Reutilizados del maestro:{' '}
                <strong className="text-accent">{lastImportSummary.reutilizados_maestro}</strong>
              </span>
              <span>
                Nuevos en maestro:{' '}
                <strong className="text-ok-fg">{lastImportSummary.nuevos_en_maestro}</strong>
              </span>
              <span>
                Vinculados a la obra:{' '}
                <strong className="text-fg">{lastImportSummary.vinculados_a_obra}</strong>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastImportSummary(null)}
            className="text-[11px] underline text-fg-muted cursor-pointer"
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
          <button type="button" onClick={() => setErrorMsg(null)} className="underline cursor-pointer">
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
          <button type="button" onClick={() => setSuccessMsg(null)} className="underline cursor-pointer">
            Cerrar
          </button>
        </div>
      )}

      {/* Filtros: Búsqueda + Partida + Tipo */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por clave, concepto, partida, subpartida o unidad"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg focus:border-brand"
          />
        </div>

        <select
          aria-label="Filtrar por partida"
          value={partidaFilter}
          onChange={(e) => setPartidaFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg-soft cursor-pointer"
        >
          <option value="TODAS">Todas las partidas ({partidasDisponibles.length})</option>
          {partidasDisponibles.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por tipo de concepto"
          value={tipoFilter}
          onChange={(e) => setTipoFilter(e.target.value as 'TODOS' | 'ORDINARIO' | 'EXTRAORDINARIO')}
          className="px-3 py-2 text-xs rounded-lg bg-surface border border-line text-fg-soft cursor-pointer"
        >
          <option value="TODOS">Todos los tipos</option>
          <option value="ORDINARIO">Ordinarios</option>
          <option value="EXTRAORDINARIO">Extraordinarios (APU)</option>
        </select>
      </div>

      {/* Tabla agrupada por partidas y subpartidas */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {loadingDetail ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Cargando catálogo de conceptos desde el servidor...</span>
          </div>
        ) : groupedByPartida.length === 0 ? (
          <div className="py-12 text-center text-xs text-fg-muted">
            No hay conceptos registrados para esta obra o no coinciden con los filtros.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-220 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                  <th className="py-3 px-4">Clave</th>
                  <th className="py-3 px-3">Descripción del Concepto</th>
                  <th className="py-3 px-2">Uni.</th>
                  <th className="py-3 px-2 text-right">Cantidad (+Adic.)</th>
                  <th className="py-3 px-2 text-right">P. Referencia</th>
                  <th className="py-3 px-2 text-right">P.U.</th>
                  <th className="py-3 px-3 text-right">Importe</th>
                  <th className="py-3 px-3 text-right">%</th>
                  {showActionsColumn && <th className="py-3 px-4 text-right">Acción</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {groupedByPartida.map(({ partida, subpartidas, subtotal, incidenciaPct }) => (
                  <React.Fragment key={partida}>
                    {/* Encabezado de partida */}
                    <tr className="bg-subtle/70">
                      <td
                        colSpan={totalColumns}
                        className="py-2 px-4 text-[11px] font-bold uppercase tracking-wide text-fg"
                      >
                        {partida}
                      </td>
                    </tr>

                    {subpartidas.map(({ subpartida, items, subtotal: subTotal }) => (
                      <React.Fragment key={`${partida}::${subpartida}`}>
                        {/* Encabezado de subpartida */}
                        {subpartidas.length > 1 || subpartida !== partida ? (
                          <tr className="bg-canvas/50">
                            <td
                              colSpan={totalColumns - 2}
                              className="py-1.5 px-6 text-[10px] font-semibold uppercase tracking-wider text-fg-muted"
                            >
                              Subpartida: {subpartida} ({items.length})
                            </td>
                            <td
                              colSpan={2}
                              className="py-1.5 px-3 text-right text-[10px] font-semibold text-fg-soft"
                            >
                              Subtotal: {formatMXN(subTotal)}
                            </td>
                          </tr>
                        ) : null}

                        {items.map((c) => {
                          const volTotal =
                            c.cantidadPresupuestada + c.cantidadAdicionalAutorizada;
                          const importe = volTotal * c.precioUnitario;
                          const pctConcepto =
                            totalesPresupuesto.totalGeneral > 0
                              ? (importe / totalesPresupuesto.totalGeneral) * 100
                              : 0;
                          const isExpanded = expandedIds.includes(c.id_obra_concepto);

                          return (
                            <React.Fragment key={c.id_obra_concepto}>
                              <tr className="hover:bg-subtle/50 transition-colors">
                                <td className="py-3 px-4 whitespace-nowrap align-top">
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(c.id_obra_concepto)}
                                    className="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline cursor-pointer"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                    <span>{c.clave}</span>
                                  </button>
                                </td>

                                <td className="py-3 px-3 align-top">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-fg">{c.descripcion}</span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                        c.tipo === 'EXTRAORDINARIO'
                                          ? 'bg-warn-bg text-warn-fg'
                                          : 'bg-info-bg text-accent'
                                      }`}
                                    >
                                      {c.tipo}
                                    </span>
                                  </div>
                                  {c.dictamen_apu_url && (
                                    <p className="text-[10px] text-fg-muted mt-1 font-mono">
                                      APU: {c.dictamen_apu_url}
                                    </p>
                                  )}
                                </td>

                                <td className="py-3 px-2 text-fg-muted align-top">{c.unidad}</td>

                                <td className="py-3 px-2 text-right whitespace-nowrap align-top">
                                  <span>{c.cantidadPresupuestada.toLocaleString('es-MX')}</span>
                                  {c.cantidadAdicionalAutorizada > 0 && (
                                    <span className="ml-1 text-[10px] font-semibold text-ok-fg">
                                      (+{c.cantidadAdicionalAutorizada})
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-2 text-right whitespace-nowrap text-fg-muted align-top">
                                  {c.precioReferencia !== null
                                    ? formatMXN(c.precioReferencia)
                                    : '—'}
                                </td>

                                <td className="py-3 px-2 text-right whitespace-nowrap font-medium text-fg align-top">
                                  {formatMXN(c.precioUnitario)}
                                </td>

                                <td className="py-3 px-3 text-right font-semibold whitespace-nowrap align-top">
                                  {formatMXN(importe)}
                                </td>

                                <td className="py-3 px-3 text-right whitespace-nowrap text-fg-muted align-top">
                                  {pctConcepto.toFixed(1)}%
                                </td>

                                {showActionsColumn && (
                                  <td className="py-3 px-4 text-right align-top">
                                    {c.tipo === 'ORDINARIO' ? (
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(c)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-line-strong hover:border-brand text-[11px] font-medium text-fg-soft cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        <span>Editar</span>
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-fg-muted">APU</span>
                                    )}
                                  </td>
                                )}
                              </tr>

                              {isExpanded && (
                                <tr className="bg-canvas/70">
                                  <td colSpan={totalColumns} className="px-6 py-3.5 text-[11px]">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                      <div>
                                        <span className="text-fg-muted block">Partida / Subpartida</span>
                                        <span className="font-medium text-fg">
                                          {c.partida} · {c.subpartida}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-fg-muted block">IDs de trazabilidad</span>
                                        <span className="font-mono text-fg-soft">
                                          Concepto Obra #{c.id_obra_concepto} · Maestro #{c.id_concepto_maestro}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-fg-muted block">Autorización Residente</span>
                                        <span className="font-medium text-fg-soft">
                                          {c.autorizado_por_residente ? 'Sí (Autorizado)' : 'Línea base ordinaria'}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </React.Fragment>
                    ))}

                    {/* Subtotal por partida */}
                    <tr className="bg-canvas/90 font-semibold text-[11px]">
                      <td colSpan={6} className="py-2.5 px-4 text-right text-fg-soft uppercase">
                        Total de {partida}:
                      </td>
                      <td className="py-2.5 px-3 text-right text-fg whitespace-nowrap">
                        {formatMXN(subtotal)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-accent whitespace-nowrap">
                        {incidenciaPct.toFixed(1)}%
                      </td>
                      {showActionsColumn && <td />}
                    </tr>
                  </React.Fragment>
                ))}

                {/* Gran Total */}
                <tr className="bg-info-bg/50 font-bold text-xs border-t-2 border-line">
                  <td colSpan={6} className="py-3 px-4 text-right uppercase text-fg">
                    Total general del catálogo visible:
                  </td>
                  <td className="py-3 px-3 text-right text-accent whitespace-nowrap">
                    {formatMXN(groupedByPartida.reduce((acc, g) => acc + g.subtotal, 0))}
                  </td>
                  <td className="py-3 px-3 text-right text-accent whitespace-nowrap">100.0%</td>
                  {showActionsColumn && <td />}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal 1: Agregar concepto ordinario (usando Catálogo Maestro real del backend) */}
      {showAddOrdModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingOrd && setShowAddOrdModal(false)}
        >
          <form
            onSubmit={handleSaveOrdinario}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-2xl w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <h3 className="text-sm font-semibold text-fg">
                  Nuevo concepto del catálogo original
                </h3>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Vincula un concepto desde el Catálogo Maestro (`GET /catalogo-maestro`) o captura uno nuevo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddOrdModal(false)}
                disabled={submittingOrd}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-info-bg/40 border border-brand/30 space-y-1.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                <BookMarked className="w-3.5 h-3.5" />
                <span>Seleccionar desde Catálogo Maestro ({catalogoMaestro.length} disponibles)</span>
              </label>
              <select
                value={selectedMaestroId}
                onChange={(e) => handleSelectMaestroTemplate(e.target.value)}
                disabled={submittingOrd || loadingMaestro}
                className="w-full px-3 py-2 text-xs rounded-lg border border-line-strong bg-surface cursor-pointer"
              >
                <option value="">— Captura manual o selecciona un concepto maestro —</option>
                {maestroGrouped.map(([partName, items]) => (
                  <optgroup key={partName} label={partName}>
                    {items.map((tpl) => (
                      <option key={tpl.id_concepto_maestro} value={tpl.id_concepto_maestro}>
                        {tpl.clave_concepto} · {tpl.descripcion.slice(0, 75)} ({tpl.unidad})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Partida *</label>
                <input
                  type="text"
                  value={ordForm.partida}
                  onChange={(e) => setOrdForm({ ...ordForm, partida: e.target.value })}
                  disabled={submittingOrd}
                  placeholder="Ej. CIMENTACION"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Subpartida *</label>
                <input
                  type="text"
                  value={ordForm.subpartida}
                  onChange={(e) => setOrdForm({ ...ordForm, subpartida: e.target.value })}
                  disabled={submittingOrd}
                  placeholder="Ej. EXCAVACIONES"
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Clave *</label>
                <input
                  type="text"
                  placeholder="Ej. CIM-001"
                  value={ordForm.clave}
                  onChange={(e) => setOrdForm({ ...ordForm, clave: e.target.value })}
                  disabled={submittingOrd}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Unidad de medida *</label>
                <select
                  value={ordForm.idUnidad || defaultUnidadId}
                  onChange={(e) => setOrdForm({ ...ordForm, idUnidad: e.target.value })}
                  disabled={submittingOrd}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  {unidadesMedida.map((u) => (
                    <option key={u.id_unidad} value={u.id_unidad}>
                      {u.clave} · {u.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-fg-muted mb-1">Descripción *</label>
              <textarea
                rows={2}
                placeholder="Descripción detallada del concepto"
                value={ordForm.descripcion}
                onChange={(e) => setOrdForm({ ...ordForm, descripcion: e.target.value })}
                disabled={submittingOrd}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Cantidad *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={ordForm.cantidad}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => setOrdForm({ ...ordForm, cantidad: e.target.value })}
                  disabled={submittingOrd}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Precio Unitario (MXN) *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={ordForm.precioUnitario}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => setOrdForm({ ...ordForm, precioUnitario: e.target.value })}
                  disabled={submittingOrd}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div className="p-2 rounded-lg bg-canvas border border-line flex flex-col justify-center">
                <span className="text-[10px] text-fg-muted">Importe estimado</span>
                <strong className="text-accent">
                  {formatMXN(Number(ordForm.cantidad || 0) * Number(ordForm.precioUnitario || 0))}
                </strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setShowAddOrdModal(false)}
                disabled={submittingOrd}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingOrd}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingOrd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submittingOrd ? 'Guardando...' : 'Guardar concepto'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Importar Excel (.xlsx) a Obra o Catálogo Maestro */}
      {showExcelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingExcel && setShowExcelModal(false)}
        >
          <form
            onSubmit={handleImportExcel}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-ok-fg shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    Importar catálogo desde Excel (.xlsx)
                  </h3>
                  <p className="text-[11px] text-fg-muted">
                    Carga masiva de partidas, subpartidas y conceptos directamente al backend.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExcelModal(false)}
                disabled={submittingExcel}
                className="p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {canManageOrdinarios && canImportMaestro && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setExcelScope('obra')}
                  className={`px-3 py-2 rounded-lg border font-medium cursor-pointer ${
                    excelScope === 'obra'
                      ? 'bg-brand text-white border-brand'
                      : 'bg-canvas text-fg-soft border-line-strong'
                  }`}
                >
                  Importar a Obra #{idObra ?? '—'}
                </button>
                <button
                  type="button"
                  onClick={() => setExcelScope('maestro')}
                  className={`px-3 py-2 rounded-lg border font-medium cursor-pointer ${
                    excelScope === 'maestro'
                      ? 'bg-brand text-white border-brand'
                      : 'bg-canvas text-fg-soft border-line-strong'
                  }`}
                >
                  Importar al Catálogo Maestro
                </button>
              </div>
            )}

            <div>
              <label className="block text-[10px] text-fg-muted mb-1">
                Nombre de la hoja Excel (opcional, ej. M0448)
              </label>
              <input
                type="text"
                value={excelHoja}
                onChange={(e) => setExcelHoja(e.target.value)}
                disabled={submittingExcel}
                placeholder="Dejar vacío para usar la hoja principal"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <FileDropzone
              files={excelFiles}
              onChange={setExcelFiles}
              maxFiles={1}
              accept=".xlsx"
              helperText="Selecciona un archivo de presupuesto en formato Excel (.xlsx, máx. 10 MB)"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setShowExcelModal(false)}
                disabled={submittingExcel}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingExcel || excelFiles.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingExcel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submittingExcel ? 'Importando...' : 'Importar archivo'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Editar concepto ordinario antes de congelamiento */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingEdit && setEditTarget(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 space-y-3.5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h3 className="text-sm font-semibold text-fg">
                Editar concepto · {editTarget.clave}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                disabled={submittingEdit}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Partida</label>
                <input
                  type="text"
                  value={editForm.partida}
                  onChange={(e) => setEditForm({ ...editForm, partida: e.target.value })}
                  disabled={submittingEdit}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Subpartida</label>
                <input
                  type="text"
                  value={editForm.subpartida}
                  onChange={(e) => setEditForm({ ...editForm, subpartida: e.target.value })}
                  disabled={submittingEdit}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Clave</label>
                <input
                  type="text"
                  value={editForm.clave}
                  onChange={(e) => setEditForm({ ...editForm, clave: e.target.value })}
                  disabled={submittingEdit}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Unidad</label>
                <select
                  value={editForm.idUnidad}
                  onChange={(e) => setEditForm({ ...editForm, idUnidad: e.target.value })}
                  disabled={submittingEdit}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                >
                  {unidadesMedida.map((u) => (
                    <option key={u.id_unidad} value={u.id_unidad}>
                      {u.clave} · {u.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-fg-muted mb-1">Descripción</label>
              <textarea
                rows={2}
                value={editForm.descripcion}
                onChange={(e) => setEditForm({ ...editForm, descripcion: e.target.value })}
                disabled={submittingEdit}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Cantidad</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editForm.cantidad}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => setEditForm({ ...editForm, cantidad: e.target.value })}
                  disabled={submittingEdit}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div>
                <label className="block text-[10px] text-fg-muted mb-1">Precio Unitario (MXN)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editForm.precioUnitario}
                  onKeyDown={blockNegativeKey}
                  onChange={(e) => setEditForm({ ...editForm, precioUnitario: e.target.value })}
                  disabled={submittingEdit}
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                disabled={submittingEdit}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingEdit}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submittingEdit ? 'Actualizando...' : 'Guardar cambios'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 4: Inyectar concepto extraordinario (RF-RES-04) */}
      {showAddExtModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingExt && setShowAddExtModal(false)}
        >
          <form
            onSubmit={handleRequestExtraordinario}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-2xl w-full p-5 space-y-3.5 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
          >
            <h3 className="text-sm font-semibold text-fg">
              Inyectar Concepto Extraordinario (RF-RES-04)
            </h3>
            <p className="text-[11px] text-fg-muted">
              Requiere referencia de dictamen APU y firma electrónica del Residente.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Clave (ej. EXT-001)"
                value={extForm.clave}
                onChange={(e) => setExtForm({ ...extForm, clave: e.target.value })}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              <select
                value={extForm.idUnidad || defaultUnidadId}
                onChange={(e) => setExtForm({ ...extForm, idUnidad: e.target.value })}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                {unidadesMedida.map((u) => (
                  <option key={u.id_unidad} value={u.id_unidad}>
                    {u.clave} · {u.nombre}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              placeholder="Descripción del trabajo extraordinario no previsto"
              value={extForm.descripcion}
              onChange={(e) => setExtForm({ ...extForm, descripcion: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder="Cantidad presupuestada (> 0)"
                value={extForm.cantidad}
                onKeyDown={blockNegativeKey}
                onChange={(e) => setExtForm({ ...extForm, cantidad: e.target.value })}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder="Precio Unitario autorizado (MXN)"
                value={extForm.precioUnitario}
                onKeyDown={blockNegativeKey}
                onChange={(e) => setExtForm({ ...extForm, precioUnitario: e.target.value })}
                className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <input
              type="text"
              placeholder="URL o ruta del Dictamen APU (opcional si adjuntas PDF abajo)"
              value={extForm.dictamenApuUrl}
              onChange={(e) => setExtForm({ ...extForm, dictamenApuUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />

            <FileDropzone
              files={apuFiles}
              onChange={setApuFiles}
              maxFiles={1}
              accept=".pdf"
              helperText="Adjunta el dictamen técnico y APU autorizado (PDF, máx. 10 MB)"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setShowAddExtModal(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs rounded-lg bg-brand text-white font-semibold cursor-pointer"
              >
                Continuar a firma
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmActionModal
        open={confirmExtSign}
        title="Firmar inyección de concepto extraordinario"
        description={`Se incorporará ${extForm.clave.toUpperCase()} al catálogo oficial de la Obra #${
          idObra ?? ''
        } con P.U. de ${formatMXN(Number(extForm.precioUnitario || 0))}.`}
        confirmLabel={submittingExt ? 'Firmando...' : 'Firmar e inyectar'}
        requireSignature
        onCancel={() => !submittingExt && setConfirmExtSign(false)}
        onConfirm={(payload) => void handleConfirmExtraordinarioSign(payload)}
      />
    </div>
  );
};
