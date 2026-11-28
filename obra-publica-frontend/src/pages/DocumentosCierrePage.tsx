import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Lock,
  ShieldCheck,
  FolderOpen,
  Plus,
  Pencil,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useObra } from '../context/ObraContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { ConfirmActionModal } from '../components/common/ConfirmActionModal';
import { adminService, type TipoPolizaPublic } from '../services/admin.service';
import {
  obrasService,
  toNumber,
  type ActaFiniquitoResumen,
  type ContratoPublic,
  type PolizaPublic,
} from '../services/obras.service';

const formatMXN = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(n);

export const DocumentosCierrePage: React.FC = () => {
  const { user } = useAuth();
  const {
    idObra,
    selectedObra,
    selectedContrato,
    selectedContratos,
    selectedPolizas,
    empresas,
    loadingDetail,
    refreshObraData,
  } = useObra();

  const [tiposPoliza, setTiposPoliza] = useState<TipoPolizaPublic[]>([]);
  const [finiquitoResumen, setFiniquitoResumen] = useState<ActaFiniquitoResumen | null>(null);
  const [confirmCierreOpen, setConfirmCierreOpen] = useState(false);
  const [submittingFiniquito, setSubmittingFiniquito] = useState(false);

  // Modal contrato (Admin)
  const [contratoModalOpen, setContratoModalOpen] = useState(false);
  const [editingContrato, setEditingContrato] = useState<ContratoPublic | null>(null);
  const [contratoForm, setContratoForm] = useState({
    idContratista: '',
    numeroContrato: '',
    montoContrato: '',
    montoAnticipo: '0',
    archivoContrato: '',
  });
  const [submittingContrato, setSubmittingContrato] = useState(false);

  // Modal póliza (Admin)
  const [polizaModalOpen, setPolizaModalOpen] = useState(false);
  const [editingPoliza, setEditingPoliza] = useState<PolizaPublic | null>(null);
  const [polizaForm, setPolizaForm] = useState({
    idTipoPoliza: '',
    numeroPoliza: '',
    fechaVencimiento: '',
    archivoPoliza: '',
  });
  const [submittingPoliza, setSubmittingPoliza] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isResidente = user?.rol === 'RESIDENTE';
  const isDirectivo = user?.rol === 'DIRECTIVO';
  const isAdmin = user?.rol === 'ADMINISTRADOR';
  const obraFiniquitada = selectedObra.estado === 'FINIQUITADA' || finiquitoResumen !== null;

  const loadTiposPoliza = useCallback(async () => {
    try {
      const data = await adminService.getTiposPoliza();
      setTiposPoliza(data);
    } catch {
      // Catálogo opcional si falla la carga inicial
    }
  }, []);

  useEffect(() => {
    void loadTiposPoliza();
  }, [loadTiposPoliza]);

  const tipoPolizaNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const tp of tiposPoliza) {
      map.set(tp.id_tipo_poliza, `${tp.clave} · ${tp.nombre}`);
    }
    return map;
  }, [tiposPoliza]);

  const empresaNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const emp of empresas) {
      map.set(emp.id_contratista, `${emp.razon_social} (${emp.rfc})`);
    }
    return map;
  }, [empresas]);

  const handleConfirmFiniquito = async ({
    firma,
    motivo,
  }: {
    firma?: string;
    motivo?: string;
  }) => {
    if (idObra === null || !firma) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmittingFiniquito(true);

    try {
      const acta = await obrasService.emitirFiniquito(idObra, {
        firma_electronica_residente: firma,
        observaciones_finiquito: motivo || null,
      });
      setFiniquitoResumen(acta);
      setConfirmCierreOpen(false);
      setSuccessMsg(
        `Acta de Recepción Física y Finiquito emitida correctamente. Obra marcada como ${acta.estado_obra}.`
      );
      await refreshObraData();
    } catch (err) {
      setConfirmCierreOpen(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo emitir el finiquito de la obra.'
      );
    } finally {
      setSubmittingFiniquito(false);
    }
  };

  const openCreateContrato = () => {
    setErrorMsg(null);
    setEditingContrato(null);
    setContratoForm({
      idContratista: empresas[0] ? String(empresas[0].id_contratista) : '',
      numeroContrato: '',
      montoContrato: String(selectedObra.presupuestoTotal || ''),
      montoAnticipo: '0',
      archivoContrato: '',
    });
    setContratoModalOpen(true);
  };

  const openEditContrato = (c: ContratoPublic) => {
    setErrorMsg(null);
    setEditingContrato(c);
    setContratoForm({
      idContratista: String(c.id_contratista),
      numeroContrato: c.numero_contrato,
      montoContrato: String(c.monto_contrato),
      montoAnticipo: String(c.monto_anticipo ?? 0),
      archivoContrato: c.archivo_contrato ?? '',
    });
    setContratoModalOpen(true);
  };

  const handleSaveContrato = async (e: React.FormEvent) => {
    e.preventDefault();
    if (idObra === null) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const monto = Number(contratoForm.montoContrato);
    const anticipo = Number(contratoForm.montoAnticipo || 0);
    const idContratista = Number(contratoForm.idContratista);

    if (!contratoForm.numeroContrato.trim() || !idContratista || monto <= 0 || anticipo < 0) {
      setErrorMsg('Completa empresa contratista, número de contrato y montos válidos.');
      return;
    }

    setSubmittingContrato(true);
    try {
      if (editingContrato) {
        await obrasService.updateContrato(editingContrato.id_contrato, {
          id_contratista: idContratista,
          numero_contrato: contratoForm.numeroContrato.trim(),
          monto_contrato: monto,
          monto_anticipo: anticipo,
          archivo_contrato: contratoForm.archivoContrato.trim() || null,
        });
        setSuccessMsg(`Contrato ${contratoForm.numeroContrato.trim()} actualizado.`);
      } else {
        await obrasService.createContrato({
          id_obra: idObra,
          id_contratista: idContratista,
          numero_contrato: contratoForm.numeroContrato.trim(),
          monto_contrato: monto,
          monto_anticipo: anticipo,
          archivo_contrato: contratoForm.archivoContrato.trim() || null,
        });
        setSuccessMsg(`Contrato ${contratoForm.numeroContrato.trim()} registrado.`);
      }
      setContratoModalOpen(false);
      await refreshObraData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el contrato.');
    } finally {
      setSubmittingContrato(false);
    }
  };

  const openCreatePoliza = () => {
    setErrorMsg(null);
    setEditingPoliza(null);
    setPolizaForm({
      idTipoPoliza: tiposPoliza[0] ? String(tiposPoliza[0].id_tipo_poliza) : '',
      numeroPoliza: '',
      fechaVencimiento: '',
      archivoPoliza: '',
    });
    setPolizaModalOpen(true);
  };

  const openEditPoliza = (p: PolizaPublic) => {
    setErrorMsg(null);
    setEditingPoliza(p);
    setPolizaForm({
      idTipoPoliza: String(p.id_tipo_poliza),
      numeroPoliza: p.numero_poliza,
      fechaVencimiento: p.fecha_vencimiento,
      archivoPoliza: p.archivo_poliza,
    });
    setPolizaModalOpen(true);
  };

  const handleSavePoliza = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContrato) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!polizaForm.fechaVencimiento || !polizaForm.archivoPoliza.trim()) {
      setErrorMsg('Captura la fecha de vencimiento y la referencia/archivo de la póliza.');
      return;
    }

    setSubmittingPoliza(true);
    try {
      if (editingPoliza) {
        await obrasService.updatePoliza(editingPoliza.id_poliza, {
          fecha_vencimiento: polizaForm.fechaVencimiento,
          archivo_poliza: polizaForm.archivoPoliza.trim(),
        });
        setSuccessMsg(`Póliza ${editingPoliza.numero_poliza} renovada correctamente.`);
      } else {
        const idTipo = Number(polizaForm.idTipoPoliza);
        if (!idTipo || !polizaForm.numeroPoliza.trim()) {
          throw new Error('Selecciona el tipo de póliza y captura su número.');
        }
        await obrasService.createPoliza({
          id_contrato: selectedContrato.id_contrato,
          id_tipo_poliza: idTipo,
          numero_poliza: polizaForm.numeroPoliza.trim(),
          fecha_vencimiento: polizaForm.fechaVencimiento,
          archivo_poliza: polizaForm.archivoPoliza.trim(),
        });
        setSuccessMsg(`Póliza ${polizaForm.numeroPoliza.trim()} registrada correctamente.`);
      }
      setPolizaModalOpen(false);
      await refreshObraData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la póliza.');
    } finally {
      setSubmittingPoliza(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted ">
            {selectedObra.contrato} · Expediente legal, pólizas y cierre administrativo
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h1 className="text-2xl font-normal text-fg tracking-tight">
              Documentos, Recepción Física y Finiquito
            </h1>
            <StatusBadge status={obraFiniquitada ? 'FINIQUITADA' : selectedObra.estado} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refreshObraData()}
          disabled={loadingDetail}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong bg-surface hover:bg-subtle text-xs text-fg-soft cursor-pointer self-start disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingDetail ? 'animate-spin' : ''}`} />
          <span>Actualizar expediente</span>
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

      {/* Panel de Recepción Física y Finiquito (RF-RES-05) */}
      <div className="bg-surface border border-line rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2 className="text-sm font-semibold text-fg ">
              Cierre de contrato y consolidación de finiquito (RF-RES-05)
            </h2>
            <p className="text-[11px] text-fg-muted mt-0.5">
              El backend valida automáticamente las precondiciones (aviso de terminación con ≥ 6 fotos y cero estimaciones pendientes) al firmar el cierre.
            </p>
          </div>
          {finiquitoResumen && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-ok-bg text-ok-fg font-mono text-[10px]">
              <ShieldCheck className="w-3.5 h-3.5" />
              {finiquitoResumen.sello_digital_residente}
            </span>
          )}
        </div>

        {/* Resumen financiero devuelto por POST /finiquito o datos base del contrato */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          {finiquitoResumen ? (
            [
              {
                label: 'Contratado original',
                value: toNumber(finiquitoResumen.monto_original_contratado),
              },
              {
                label: 'Est. Ordinarias',
                value: toNumber(finiquitoResumen.monto_ejercido_ordinario),
              },
              {
                label: 'Cant. Adicionales',
                value: toNumber(finiquitoResumen.monto_ejercido_adicionales),
              },
              {
                label: 'Extraordinarios',
                value: toNumber(finiquitoResumen.monto_ejercido_extraordinarios),
              },
              {
                label: 'Anticipo amortizado',
                value: toNumber(finiquitoResumen.total_anticipo_amortizado),
              },
              {
                label: 'Saldo liquidado',
                value: toNumber(finiquitoResumen.saldo_final_liquidado),
              },
            ].map((item) => (
              <div key={item.label} className="p-3 rounded-lg bg-canvas border border-line">
                <p className="text-[10px] text-fg-muted">{item.label}</p>
                <p className="font-semibold text-fg mt-1">{formatMXN(item.value)}</p>
              </div>
            ))
          ) : (
            <>
              <div className="p-3 rounded-lg bg-canvas border border-line col-span-2">
                <p className="text-[10px] text-fg-muted">Monto contratado</p>
                <p className="font-semibold text-fg mt-1">
                  {formatMXN(
                    toNumber(
                      selectedContrato?.monto_contrato ?? selectedObra.presupuestoTotal,
                      0
                    )
                  )}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-canvas border border-line col-span-2">
                <p className="text-[10px] text-fg-muted">Anticipo pactado</p>
                <p className="font-semibold text-fg mt-1">
                  {formatMXN(toNumber(selectedContrato?.monto_anticipo, 0))}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-canvas border border-line col-span-2">
                <p className="text-[10px] text-fg-muted">Avance físico / financiero</p>
                <p className="font-semibold text-accent mt-1">
                  {selectedObra.avanceFisico}% / {selectedObra.avanceFinanciero}%
                </p>
              </div>
            </>
          )}
        </div>

        {isResidente && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-fg-muted">
              {obraFiniquitada
                ? 'Obra y contrato marcados como FINIQUITADA / CERRADA (RN-RES-05.2).'
                : 'Al firmar se ejecutará la consolidación financiera y el cierre definitivo en FastAPI.'}
            </p>
            <button
              type="button"
              disabled={obraFiniquitada || idObra === null || submittingFiniquito}
              onClick={() => {
                setErrorMsg(null);
                setConfirmCierreOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                !obraFiniquitada && idObra !== null
                  ? 'bg-brand hover:bg-brand-hover text-white cursor-pointer'
                  : 'bg-line text-fg-muted cursor-not-allowed'
              }`}
            >
              {submittingFiniquito ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>{obraFiniquitada ? 'Finiquito emitido' : 'Emitir Recepción y Finiquito'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Contratos registrados */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-fg ">
              Contratos de la obra ({selectedContratos.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {isDirectivo && (
              <span className="text-[11px] text-fg-muted">Consulta en solo lectura (RF-DIR-03)</span>
            )}
            {isAdmin && idObra !== null && !obraFiniquitada && (
              <button
                type="button"
                onClick={openCreateContrato}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Registrar contrato</span>
              </button>
            )}
          </div>
        </div>

        {selectedContratos.length === 0 ? (
          <p className="p-5 text-xs text-fg-muted">
            No hay contratos registrados para esta obra.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {selectedContratos.map((c) => (
              <div
                key={c.id_contrato}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-accent shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-fg truncate">
                      Contrato {c.numero_contrato}{' '}
                      <span className="text-[10px] font-mono text-fg-muted">
                        (ID #{c.id_contrato})
                      </span>
                    </p>
                    <p className="text-[11px] text-fg-muted">
                      {empresaNameMap.get(c.id_contratista) ?? `Contratista #${c.id_contratista}`}{' '}
                      · Monto: {formatMXN(toNumber(c.monto_contrato))} · Anticipo:{' '}
                      {formatMXN(toNumber(c.monto_anticipo))}
                    </p>
                    {c.archivo_contrato && (
                      <p className="text-[10px] text-fg-muted font-mono mt-0.5">
                        Archivo: {c.archivo_contrato}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status="ACTIVO" label="Registrado" />
                  {isAdmin && !obraFiniquitada && (
                    <button
                      type="button"
                      onClick={() => openEditContrato(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-line-strong hover:border-brand text-[11px] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pólizas de fianza del contrato */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold text-fg ">
              Pólizas de fianza del contrato ({selectedPolizas.length})
            </h2>
          </div>
          {isAdmin && selectedContrato && !obraFiniquitada && (
            <button
              type="button"
              onClick={openCreatePoliza}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar póliza</span>
            </button>
          )}
        </div>

        {selectedPolizas.length === 0 ? (
          <p className="p-5 text-xs text-fg-muted">
            {selectedContrato
              ? 'No hay pólizas registradas para el contrato activo.'
              : 'Registra primero un contrato para vincular pólizas de fianza.'}
          </p>
        ) : (
          <div className="divide-y divide-line">
            {selectedPolizas.map((pol) => (
              <div
                key={pol.id_poliza}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-accent shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-fg truncate font-mono">
                      Póliza {pol.numero_poliza}
                    </p>
                    <p className="text-[11px] text-fg-muted">
                      {tipoPolizaNameMap.get(pol.id_tipo_poliza) ?? `Tipo #${pol.id_tipo_poliza}`} ·
                      Vence: <strong>{pol.fecha_vencimiento}</strong>
                    </p>
                    <p className="text-[10px] text-fg-muted font-mono mt-0.5">
                      Archivo: {pol.archivo_poliza}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status="ACTIVO" label="Vigente" />
                  {isAdmin && !obraFiniquitada && (
                    <button
                      type="button"
                      onClick={() => openEditPoliza(pol)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-line-strong hover:border-brand text-[11px] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Renovar</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal crear / editar contrato */}
      {contratoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingContrato && setContratoModalOpen(false)}
        >
          <form
            onSubmit={handleSaveContrato}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h3 className="text-sm font-semibold text-fg">
                {editingContrato ? 'Editar contrato' : 'Registrar contrato de obra'}
              </h3>
              <button
                type="button"
                onClick={() => setContratoModalOpen(false)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-fg-soft">Empresa contratista *</label>
              <select
                value={contratoForm.idContratista}
                onChange={(e) =>
                  setContratoForm({ ...contratoForm, idContratista: e.target.value })
                }
                disabled={submittingContrato}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
              >
                {empresas.map((emp) => (
                  <option key={emp.id_contratista} value={emp.id_contratista}>
                    {emp.razon_social} ({emp.rfc})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-fg-soft">Número de contrato *</label>
              <input
                type="text"
                value={contratoForm.numeroContrato}
                onChange={(e) =>
                  setContratoForm({ ...contratoForm, numeroContrato: e.target.value })
                }
                placeholder="Ej. SOP-LP-024/2024"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-fg-soft">Monto contrato (MXN) *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={contratoForm.montoContrato}
                  onChange={(e) =>
                    setContratoForm({ ...contratoForm, montoContrato: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-fg-soft">Monto anticipo (MXN)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={contratoForm.montoAnticipo}
                  onChange={(e) =>
                    setContratoForm({ ...contratoForm, montoAnticipo: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-fg-soft">Archivo / URL de contrato</label>
              <input
                type="text"
                value={contratoForm.archivoContrato}
                onChange={(e) =>
                  setContratoForm({ ...contratoForm, archivoContrato: e.target.value })
                }
                placeholder="docs/contratos/contrato.pdf"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setContratoModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingContrato}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingContrato && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Guardar contrato</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal crear / renovar póliza */}
      {polizaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !submittingPoliza && setPolizaModalOpen(false)}
        >
          <form
            onSubmit={handleSavePoliza}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-line rounded-xl max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h3 className="text-sm font-semibold text-fg">
                {editingPoliza
                  ? `Renovar póliza ${editingPoliza.numero_poliza}`
                  : 'Registrar póliza de fianza'}
              </h3>
              <button
                type="button"
                onClick={() => setPolizaModalOpen(false)}
                className="text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingPoliza && (
              <>
                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Tipo de póliza *</label>
                  <select
                    value={polizaForm.idTipoPoliza}
                    onChange={(e) =>
                      setPolizaForm({ ...polizaForm, idTipoPoliza: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
                  >
                    {tiposPoliza.map((tp) => (
                      <option key={tp.id_tipo_poliza} value={tp.id_tipo_poliza}>
                        {tp.clave} · {tp.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-fg-soft">Número de póliza *</label>
                  <input
                    type="text"
                    value={polizaForm.numeroPoliza}
                    onChange={(e) =>
                      setPolizaForm({ ...polizaForm, numeroPoliza: e.target.value })
                    }
                    placeholder="Ej. FNZ-2026-001"
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="text-[11px] text-fg-soft">Fecha de vencimiento *</label>
              <input
                type="date"
                value={polizaForm.fechaVencimiento}
                onChange={(e) =>
                  setPolizaForm({ ...polizaForm, fechaVencimiento: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-fg-soft">Archivo / URL de póliza *</label>
              <input
                type="text"
                value={polizaForm.archivoPoliza}
                onChange={(e) =>
                  setPolizaForm({ ...polizaForm, archivoPoliza: e.target.value })
                }
                placeholder="docs/polizas/poliza.pdf"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setPolizaModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-line-strong cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingPoliza}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingPoliza && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Guardar póliza</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmActionModal
        open={confirmCierreOpen}
        title="Firmar Acta de Recepción Física y Finiquito"
        description="Esta acción consolidará el cierre financiero del contrato en FastAPI y cambiará el estado de la obra a FINIQUITADA / CERRADA de forma irreversible (RN-RES-05.2)."
        confirmLabel={submittingFiniquito ? 'Emitiendo...' : 'Firmar cierre definitivo'}
        tone="warning"
        requireSignature
        requireReason
        reasonLabel="Observaciones finales del acta de finiquito"
        onCancel={() => !submittingFiniquito && setConfirmCierreOpen(false)}
        onConfirm={(payload) => void handleConfirmFiniquito(payload)}
      />
    </div>
  );
};
