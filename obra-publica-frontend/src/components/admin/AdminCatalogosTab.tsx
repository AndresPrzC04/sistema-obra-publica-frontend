import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  MailCheck,
  Layers,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  Building2,
} from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import {
  adminService,
  type ContratistaPublic,
  type CorreoAutorizadoPublic,
  type EstatusPublic,
  type TipoConceptoPublic,
  type TipoEstimacionPublic,
  type TipoPolizaPublic,
  type UnidadMedidaPublic,
} from '../../services/admin.service';

type CatalogSectionId =
  | 'correos'
  | 'empresas'
  | 'unidades'
  | 'tipos-concepto'
  | 'tipos-estimacion'
  | 'tipos-poliza'
  | 'estatus';

const CATALOG_TABS: readonly { id: CatalogSectionId; label: string }[] = [
  { id: 'correos', label: 'Correos y Dominios' },
  { id: 'empresas', label: 'Empresas Contratistas' },
  { id: 'unidades', label: 'Unidades de Medida' },
  { id: 'tipos-concepto', label: 'Tipos de Concepto' },
  { id: 'tipos-estimacion', label: 'Tipos de Estimación' },
  { id: 'tipos-poliza', label: 'Tipos de Póliza' },
  { id: 'estatus', label: 'Estatus Institucionales' },
];

export const AdminCatalogosTab: React.FC = () => {
  const [activeCatalog, setActiveCatalog] = useState<CatalogSectionId>('correos');

  const [correos, setCorreos] = useState<CorreoAutorizadoPublic[]>([]);
  const [empresas, setEmpresas] = useState<ContratistaPublic[]>([]);
  const [unidades, setUnidades] = useState<UnidadMedidaPublic[]>([]);
  const [tiposConcepto, setTiposConcepto] = useState<TipoConceptoPublic[]>([]);
  const [tiposEstimacion, setTiposEstimacion] = useState<TipoEstimacionPublic[]>([]);
  const [tiposPoliza, setTiposPoliza] = useState<TipoPolizaPublic[]>([]);
  const [estatusList, setEstatusList] = useState<EstatusPublic[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Campos de formulario dinámicos según catálogo activo
  const [tipoRegistroCorreo, setTipoRegistroCorreo] = useState<'DOMINIO' | 'CORREO'>('DOMINIO');
  const [valorCorreo, setValorCorreo] = useState('');
  const [correoContratistaId, setCorreoContratistaId] = useState<string>('');

  const [rfcEmpresa, setRfcEmpresa] = useState('');
  const [razonSocialEmpresa, setRazonSocialEmpresa] = useState('');

  const [clave, setClave] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [requiereApu, setRequiereApu] = useState(false);
  const [ambitoEstatus, setAmbitoEstatus] = useState('OBRA');

  const loadAllCatalogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [
        correosData,
        empresasData,
        unidadesData,
        conceptosData,
        estimacionesData,
        polizasData,
        estatusData,
      ] = await Promise.all([
        adminService.getCorreosAutorizados({ solo_activos: false }),
        adminService.getEmpresas(0, 100),
        adminService.getUnidadesMedida(),
        adminService.getTiposConcepto(),
        adminService.getTiposEstimacion(),
        adminService.getTiposPoliza(),
        adminService.getEstatus(),
      ]);

      setCorreos(correosData);
      setEmpresas(empresasData);
      setUnidades(unidadesData);
      setTiposConcepto(conceptosData);
      setTiposEstimacion(estimacionesData);
      setTiposPoliza(polizasData);
      setEstatusList(estatusData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los catálogos maestros.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllCatalogs();
  }, [loadAllCatalogs]);

  const empresaNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const emp of empresas) {
      map.set(emp.id_contratista, `${emp.razon_social} (${emp.rfc})`);
    }
    return map;
  }, [empresas]);

  const countsByTab: Record<CatalogSectionId, number> = {
    correos: correos.length,
    empresas: empresas.length,
    unidades: unidades.length,
    'tipos-concepto': tiposConcepto.length,
    'tipos-estimacion': tiposEstimacion.length,
    'tipos-poliza': tiposPoliza.length,
    estatus: estatusList.length,
  };

  const resetInputs = () => {
    setValorCorreo('');
    setCorreoContratistaId('');
    setRfcEmpresa('');
    setRazonSocialEmpresa('');
    setClave('');
    setNombre('');
    setDescripcion('');
    setRequiereApu(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (activeCatalog === 'correos') {
        const valorNorm = valorCorreo.trim();
        if (!valorNorm) {
          throw new Error('Captura un dominio o correo electrónico autorizado.');
        }
        await adminService.createCorreoAutorizado({
          tipo_registro: tipoRegistroCorreo,
          valor: valorNorm,
          id_contratista: correoContratistaId ? Number(correoContratistaId) : null,
        });
        setSuccessMsg(`Registro "${valorNorm}" agregado al diccionario de correos autorizados.`);
      } else if (activeCatalog === 'empresas') {
        const rfcNorm = rfcEmpresa.trim().toUpperCase();
        const razonNorm = razonSocialEmpresa.trim();
        if (rfcNorm.length < 12 || rfcNorm.length > 13 || !razonNorm) {
          throw new Error('Captura un RFC válido (12 a 13 caracteres) y la razón social.');
        }
        await adminService.createEmpresa({
          rfc: rfcNorm,
          razon_social: razonNorm,
        });
        setSuccessMsg(`Empresa contratista "${razonNorm}" registrada correctamente.`);
      } else if (activeCatalog === 'unidades') {
        if (!clave.trim() || !nombre.trim()) {
          throw new Error('Captura la clave y el nombre de la unidad de medida.');
        }
        await adminService.createUnidadMedida({
          clave: clave.trim(),
          nombre: nombre.trim(),
        });
        setSuccessMsg(`Unidad de medida "${clave.trim().toUpperCase()}" registrada.`);
      } else if (activeCatalog === 'tipos-concepto') {
        if (!clave.trim() || !nombre.trim()) {
          throw new Error('Captura la clave y el nombre del tipo de concepto.');
        }
        await adminService.createTipoConcepto({
          clave: clave.trim(),
          nombre: nombre.trim(),
          requiere_apu: requiereApu,
        });
        setSuccessMsg(`Tipo de concepto "${nombre.trim()}" registrado.`);
      } else if (activeCatalog === 'tipos-estimacion') {
        if (!clave.trim() || !nombre.trim()) {
          throw new Error('Captura la clave y el nombre del tipo de estimación.');
        }
        await adminService.createTipoEstimacion({
          clave: clave.trim(),
          nombre: nombre.trim(),
          descripcion: descripcion.trim() || null,
        });
        setSuccessMsg(`Tipo de estimación "${nombre.trim()}" registrado.`);
      } else if (activeCatalog === 'tipos-poliza') {
        if (!clave.trim() || !nombre.trim()) {
          throw new Error('Captura la clave y el nombre del tipo de póliza.');
        }
        await adminService.createTipoPoliza({
          clave: clave.trim(),
          nombre: nombre.trim(),
        });
        setSuccessMsg(`Tipo de póliza "${nombre.trim()}" registrado.`);
      } else if (activeCatalog === 'estatus') {
        if (!ambitoEstatus.trim() || !clave.trim() || !nombre.trim()) {
          throw new Error('Captura ámbito, clave y nombre del estatus.');
        }
        await adminService.createEstatus({
          ambito: ambitoEstatus.trim(),
          clave: clave.trim(),
          nombre: nombre.trim(),
        });
        setSuccessMsg(`Estatus "${clave.trim().toUpperCase()}" registrado en ámbito ${ambitoEstatus.toUpperCase()}.`);
      }

      resetInputs();
      await loadAllCatalogs();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el elemento en el catálogo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (
    key: string,
    action: () => Promise<unknown>,
    label: string
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyKey(key);
    try {
      await action();
      setSuccessMsg(`"${label}" desactivado lógicamente (RN-ADM-05.1).`);
      await loadAllCatalogs();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `No se pudo desactivar "${label}".`
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Selector de subcatálogos */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATALOG_TABS.map((tab) => {
            const active = activeCatalog === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveCatalog(tab.id);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand text-white border-brand'
                    : 'bg-surface text-fg-soft border-line hover:bg-subtle'
                }`}
              >
                {tab.label}{' '}
                <span className="opacity-75">({countsByTab[tab.id]})</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadAllCatalogs()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong text-xs text-fg-soft hover:bg-subtle cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-accent ${loading ? 'animate-spin' : ''}`} />
          <span>Recargar</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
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
        <div className="flex items-start justify-between gap-2 p-3 rounded-lg bg-ok-bg border border-ok-line text-ok-fg text-xs">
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

      {/* Formulario de alta según catálogo */}
      <form
        onSubmit={handleSubmit}
        className="bg-surface border border-line rounded-xl p-5 space-y-3 text-xs"
      >
        <div className="flex items-center gap-2">
          {activeCatalog === 'empresas' ? (
            <Building2 className="w-4 h-4 text-accent" />
          ) : (
            <MailCheck className="w-4 h-4 text-accent" />
          )}
          <h2 className="text-sm font-semibold text-fg ">
            Nuevo registro · {CATALOG_TABS.find((t) => t.id === activeCatalog)?.label}
          </h2>
        </div>

        {activeCatalog === 'correos' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={tipoRegistroCorreo}
              onChange={(e) => setTipoRegistroCorreo(e.target.value as 'DOMINIO' | 'CORREO')}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              <option value="DOMINIO">DOMINIO (ej. obra.gob.mx)</option>
              <option value="CORREO">CORREO específico (ej. usuario@dominio.mx)</option>
            </select>
            <input
              type="text"
              placeholder={
                tipoRegistroCorreo === 'DOMINIO'
                  ? 'Dominio sin @ (ej. constructora.mx)'
                  : 'Correo completo (ej. juan@constructora.mx)'
              }
              value={valorCorreo}
              onChange={(e) => setValorCorreo(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            <select
              value={correoContratistaId}
              onChange={(e) => setCorreoContratistaId(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              <option value="">Institucional interno (roles internos)</option>
              {empresas
                .filter((emp) => emp.activo)
                .map((emp) => (
                  <option key={emp.id_contratista} value={emp.id_contratista}>
                    Contratista: {emp.razon_social} ({emp.rfc})
                  </option>
                ))}
            </select>
          </div>
        )}

        {activeCatalog === 'empresas' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="RFC (12 a 13 caracteres, ej. CNO9804128A3)"
              maxLength={13}
              value={rfcEmpresa}
              onChange={(e) => setRfcEmpresa(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas uppercase font-mono"
            />
            <input
              type="text"
              placeholder="Razón social completa"
              value={razonSocialEmpresa}
              onChange={(e) => setRazonSocialEmpresa(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>
        )}

        {(activeCatalog === 'unidades' || activeCatalog === 'tipos-poliza') && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder={
                activeCatalog === 'unidades' ? 'Clave (ej. M3, PZA, KG)' : 'Clave (ej. ANTICIPO)'
              }
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas uppercase"
            />
            <input
              type="text"
              placeholder="Nombre descriptivo"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>
        )}

        {activeCatalog === 'tipos-concepto' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
            <input
              type="text"
              placeholder="Clave (ej. EXTRAORDINARIO)"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas uppercase"
            />
            <input
              type="text"
              placeholder="Nombre del tipo de concepto"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer">
              <input
                type="checkbox"
                checked={requiereApu}
                onChange={(e) => setRequiereApu(e.target.checked)}
                disabled={submitting}
              />
              <span>Requiere dictamen APU</span>
            </label>
          </div>
        )}

        {activeCatalog === 'tipos-estimacion' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Clave (ej. ORDINARIA)"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas uppercase"
            />
            <input
              type="text"
              placeholder="Nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            <input
              type="text"
              placeholder="Descripción (opcional)"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>
        )}

        {activeCatalog === 'estatus' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={ambitoEstatus}
              onChange={(e) => setAmbitoEstatus(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
            >
              <option value="OBRA">Ámbito: OBRA</option>
              <option value="CONTRATO">Ámbito: CONTRATO</option>
              <option value="ESTIMACION">Ámbito: ESTIMACION</option>
              <option value="BITACORA">Ámbito: BITACORA</option>
            </select>
            <input
              type="text"
              placeholder="Clave (ej. EN_EJECUCION)"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas uppercase"
            />
            <input
              type="text"
              placeholder="Nombre visible"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={submitting}
              className="px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>{submitting ? 'Guardando...' : 'Registrar en catálogo'}</span>
          </button>
        </div>
      </form>

      {/* Listado real del catálogo activo */}
      <div className="bg-surface border border-line rounded-xl divide-y divide-line text-xs">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Cargando catálogo desde el servidor...</span>
          </div>
        ) : (
          <>
            {activeCatalog === 'correos' &&
              (correos.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin correos o dominios registrados.
                </p>
              ) : (
                correos.map((item) => {
                  const key = `correo-${item.id_correo_autorizado}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-fg font-mono">{item.valor}</span>
                            <span className="text-[10px] text-fg-muted">
                              · {item.tipo_registro}
                            </span>
                          </div>
                          <p className="text-[11px] text-fg-muted mt-0.5">
                            {item.id_contratista !== null && item.id_contratista !== undefined
                              ? `Contratista: ${
                                  empresaNameMap.get(item.id_contratista) ??
                                  `ID #${item.id_contratista}`
                                }`
                              : 'Institucional interno (roles internos)'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={item.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {item.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () =>
                                  adminService.desactivarCorreoAutorizado(
                                    item.id_correo_autorizado
                                  ),
                                item.valor
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeCatalog === 'empresas' &&
              (empresas.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin empresas contratistas registradas.
                </p>
              ) : (
                empresas.map((emp) => {
                  const key = `emp-${emp.id_contratista}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Building2 className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-fg">{emp.razon_social}</span>
                            <span className="text-[10px] text-fg-muted font-mono">
                              · ID #{emp.id_contratista}
                            </span>
                          </div>
                          <p className="text-[11px] text-fg-muted font-mono mt-0.5">
                            RFC: {emp.rfc}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={emp.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {emp.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () => adminService.desactivarEmpresa(emp.id_contratista),
                                emp.razon_social
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeCatalog === 'unidades' &&
              (unidades.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin unidades de medida activas.
                </p>
              ) : (
                unidades.map((u) => {
                  const key = `unidad-${u.id_unidad}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <span className="font-semibold text-fg font-mono">{u.clave}</span>
                          <span className="ml-2 text-fg-soft">{u.nombre}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={u.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {u.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () => adminService.desactivarUnidadMedida(u.id_unidad),
                                u.clave
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeCatalog === 'tipos-concepto' &&
              (tiposConcepto.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin tipos de concepto activos.
                </p>
              ) : (
                tiposConcepto.map((tc) => {
                  const key = `tc-${tc.id_tipo_concepto}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-fg font-mono">{tc.clave}</span>
                            <span className="text-fg-soft">{tc.nombre}</span>
                          </div>
                          <p className="text-[11px] text-fg-muted mt-0.5">
                            {tc.requiere_apu ? 'Requiere dictamen APU' : 'No requiere dictamen APU'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={tc.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {tc.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () =>
                                  adminService.desactivarTipoConcepto(tc.id_tipo_concepto),
                                tc.clave
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeCatalog === 'tipos-estimacion' &&
              (tiposEstimacion.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin tipos de estimación activos.
                </p>
              ) : (
                tiposEstimacion.map((te) => {
                  const key = `te-${te.id_tipo_estimacion}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-fg font-mono">{te.clave}</span>
                            <span className="text-fg-soft">{te.nombre}</span>
                          </div>
                          {te.descripcion && (
                            <p className="text-[11px] text-fg-muted mt-0.5">{te.descripcion}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={te.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {te.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () =>
                                  adminService.desactivarTipoEstimacion(
                                    te.id_tipo_estimacion
                                  ),
                                te.clave
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeCatalog === 'tipos-poliza' &&
              (tiposPoliza.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin tipos de póliza activos.
                </p>
              ) : (
                tiposPoliza.map((tp) => {
                  const key = `tp-${tp.id_tipo_poliza}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <span className="font-semibold text-fg font-mono">{tp.clave}</span>
                          <span className="ml-2 text-fg-soft">{tp.nombre}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={tp.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {tp.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () => adminService.desactivarTipoPoliza(tp.id_tipo_poliza),
                                tp.clave
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeCatalog === 'estatus' &&
              (estatusList.length === 0 ? (
                <p className="p-6 text-center text-fg-muted">
                  Sin estatus institucionales activos.
                </p>
              ) : (
                estatusList.map((est) => {
                  const key = `est-${est.id_estatus}`;
                  return (
                    <div
                      key={key}
                      className="p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-subtle text-[10px] font-semibold text-fg-soft">
                              {est.ambito}
                            </span>
                            <span className="font-semibold text-fg font-mono">{est.clave}</span>
                            <span className="text-fg-soft">{est.nombre}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={est.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                        {est.activo && (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void handleDeactivate(
                                key,
                                () => adminService.desactivarEstatus(est.id_estatus),
                                est.clave
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === key ? 'Procesando...' : 'Desactivar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}
          </>
        )}
      </div>
    </div>
  );
};
