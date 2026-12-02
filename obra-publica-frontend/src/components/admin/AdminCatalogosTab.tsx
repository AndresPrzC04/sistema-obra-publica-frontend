import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Layers,
  Building2,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { useToast } from '../common/ToastProvider';
import { useObra } from '../../context/ObraContext';
import { validarRFC } from '../../utils/businessRules';
import {
  adminService,
  type BackendEstatus,
  type BackendTipoConcepto,
  type BackendTipoEnsayo,
  type BackendTipoEstimacion,
  type BackendTipoNotaBitacora,
  type BackendTipoPoliza,
  type BackendUnidadMedida,
} from '../../services/admin.service';

type CatalogKey =
  | 'unidades-medida'
  | 'tipos-concepto'
  | 'tipos-estimacion'
  | 'tipos-poliza'
  | 'estatus'
  | 'tipos-nota-bitacora'
  | 'tipos-ensayo';

interface NormalizedCatalogRow {
  id: number;
  clave: string;
  nombre: string;
  extra?: string;
  activo: boolean;
  canDeactivate: boolean;
}

const CATALOG_TABS: readonly { key: CatalogKey; label: string; creatable: boolean }[] = [
  { key: 'unidades-medida', label: 'Unidades de Medida', creatable: true },
  { key: 'tipos-concepto', label: 'Tipos de Concepto', creatable: true },
  { key: 'tipos-estimacion', label: 'Tipos de Estimación', creatable: true },
  { key: 'tipos-poliza', label: 'Tipos de Póliza', creatable: true },
  { key: 'estatus', label: 'Estatus Institucionales', creatable: true },
  { key: 'tipos-nota-bitacora', label: 'Tipos Nota Bitácora', creatable: false },
  { key: 'tipos-ensayo', label: 'Tipos de Ensayo', creatable: false },
];

export const AdminCatalogosTab: React.FC = () => {
  const { contratistas, addContratista, toggleContratistaActivo } = useObra();
  const { notifySuccess, notifyError } = useToast();

  // --- Alta de Empresa Contratista ---
  const [rfcContratista, setRfcContratista] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [dominioCorreo, setDominioCorreo] = useState('');
  const [registroIva, setRegistroIva] = useState('');
  const [registroCmic, setRegistroCmic] = useState('');
  const [registroPadron, setRegistroPadron] = useState('');
  const [ctrFieldErrors, setCtrFieldErrors] = useState<Record<string, string>>({});
  const [ctrError, setCtrError] = useState<string | null>(null);
  const [ctrSuccess, setCtrSuccess] = useState<string | null>(null);
  const [savingContratista, setSavingContratista] = useState(false);

  // --- Catálogos Maestros Institucionales (7 endpoints FastAPI) ---
  const [activeCatalog, setActiveCatalog] = useState<CatalogKey>('unidades-medida');
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);
  const [catFieldErrors, setCatFieldErrors] = useState<Record<string, string>>({});
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogSuccess, setCatalogSuccess] = useState<string | null>(null);
  const [savingCatalog, setSavingCatalog] = useState(false);

  const [unidades, setUnidades] = useState<BackendUnidadMedida[]>([]);
  const [tiposConcepto, setTiposConcepto] = useState<BackendTipoConcepto[]>([]);
  const [tiposEstimacion, setTiposEstimacion] = useState<BackendTipoEstimacion[]>([]);
  const [tiposPoliza, setTiposPoliza] = useState<BackendTipoPoliza[]>([]);
  const [estatusList, setEstatusList] = useState<BackendEstatus[]>([]);
  const [tiposNota, setTiposNota] = useState<BackendTipoNotaBitacora[]>([]);
  const [tiposEnsayo, setTiposEnsayo] = useState<BackendTipoEnsayo[]>([]);

  // Campos de creación dinámica según el catálogo activo
  const [clave, setClave] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [ambito, setAmbito] = useState('OBRA');
  const [requiereApu, setRequiereApu] = useState(false);

  const loadAllCatalogs = useCallback(async () => {
    setLoadingCatalogs(true);
    setCatalogError(null);
    try {
      const [u, tc, te, tp, es, tn, tens] = await Promise.all([
        adminService.listUnidadesMedida(),
        adminService.listTiposConcepto(),
        adminService.listTiposEstimacion(),
        adminService.listTiposPoliza(),
        adminService.listEstatus(),
        adminService.listTiposNotaBitacora(),
        adminService.listTiposEnsayo(),
      ]);
      setUnidades(u);
      setTiposConcepto(tc);
      setTiposEstimacion(te);
      setTiposPoliza(tp);
      setEstatusList(es);
      setTiposNota(tn);
      setTiposEnsayo(tens);
    } catch (err) {
      setCatalogError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los catálogos institucionales.'
      );
    } finally {
      setLoadingCatalogs(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      adminService.listUnidadesMedida(),
      adminService.listTiposConcepto(),
      adminService.listTiposEstimacion(),
      adminService.listTiposPoliza(),
      adminService.listEstatus(),
      adminService.listTiposNotaBitacora(),
      adminService.listTiposEnsayo(),
    ])
      .then(([u, tc, te, tp, es, tn, tens]) => {
        if (cancelled) return;
        setUnidades(u);
        setTiposConcepto(tc);
        setTiposEstimacion(te);
        setTiposPoliza(tp);
        setEstatusList(es);
        setTiposNota(tn);
        setTiposEnsayo(tens);
        setCatalogError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCatalogError(
            err instanceof Error
              ? err.message
              : 'No se pudieron cargar los catálogos institucionales.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalogs(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleAddContratista = async (e: React.FormEvent) => {
    e.preventDefault();
    setCtrError(null);
    setCtrSuccess(null);

    const rfcNorm = rfcContratista.trim().toUpperCase();
    const razonNorm = razonSocial.trim();

    const errs: Record<string, string> = {};
    const rfcCheck = validarRFC(rfcNorm);
    if (!rfcCheck.valido) {
      errs.rfc = rfcCheck.error ?? 'RFC de contratista inválido.';
    } else if (contratistas.some((c) => c.rfc.toUpperCase() === rfcNorm)) {
      errs.rfc = `Ya existe una empresa contratista registrada con el RFC ${rfcNorm}.`;
    }
    if (!razonNorm) {
      errs.razonSocial = 'Captura la razón social de la empresa contratista.';
    }
    setCtrFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const domTrim = dominioCorreo.trim().toLowerCase();
    const domFormatted = domTrim
      ? domTrim.startsWith('@')
        ? domTrim
        : `@${domTrim}`
      : undefined;

    setSavingContratista(true);
    try {
      const created = await addContratista({
        rfc: rfcNorm,
        razon_social: razonNorm,
        dominioCorreo: domFormatted,
        registro_iva: registroIva,
        registro_cmic: registroCmic,
        registro_padron: registroPadron,
      });

      if (domFormatted && Number.isInteger(Number(created.id))) {
        await adminService.createCorreoAutorizado({
          id_contratista: Number(created.id),
          tipo_registro: 'DOMINIO',
          valor: domFormatted,
        });
      }

      setRfcContratista('');
      setRazonSocial('');
      setDominioCorreo('');
      setRegistroIva('');
      setRegistroCmic('');
      setRegistroPadron('');
      setCtrFieldErrors({});
      const msg = `Empresa contratista "${created.razon_social}" (RFC: ${created.rfc}) registrada correctamente.`;
      setCtrSuccess(msg);
      notifySuccess('Registrar empresa contratista', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la empresa contratista.';
      setCtrError(msg);
      notifyError('Registrar empresa contratista', msg);
    } finally {
      setSavingContratista(false);
    }
  };

  const handleDeactivateContratista = async (id: string) => {
    setCtrError(null);
    setCtrSuccess(null);
    try {
      await toggleContratistaActivo(id);
      const msg = 'Empresa contratista inactivada lógicamente.';
      setCtrSuccess(msg);
      notifySuccess('Desactivar empresa contratista', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo inactivar la empresa contratista.';
      setCtrError(msg);
      notifyError('Desactivar empresa contratista', msg);
    }
  };

  const handleCreateCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogError(null);
    setCatalogSuccess(null);

    const claveNorm = clave.trim().toUpperCase();
    const nombreTrim = nombre.trim();

    const errs: Record<string, string> = {};
    if (!claveNorm) errs.clave = 'La clave del registro es obligatoria.';
    if (!nombreTrim) errs.nombre = 'El nombre descriptivo es obligatorio.';
    setCatFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingCatalog(true);
    try {
      if (activeCatalog === 'unidades-medida') {
        const created = await adminService.createUnidadMedida({
          clave: claveNorm,
          nombre: nombreTrim,
        });
        setUnidades((prev) => [...prev, created]);
      } else if (activeCatalog === 'tipos-concepto') {
        const created = await adminService.createTipoConcepto({
          clave: claveNorm,
          nombre: nombreTrim,
          requiere_apu: requiereApu,
        });
        setTiposConcepto((prev) => [...prev, created]);
      } else if (activeCatalog === 'tipos-estimacion') {
        const created = await adminService.createTipoEstimacion({
          clave: claveNorm,
          nombre: nombreTrim,
          descripcion: descripcion.trim() || undefined,
        });
        setTiposEstimacion((prev) => [...prev, created]);
      } else if (activeCatalog === 'tipos-poliza') {
        const created = await adminService.createTipoPoliza({
          clave: claveNorm,
          nombre: nombreTrim,
        });
        setTiposPoliza((prev) => [...prev, created]);
      } else if (activeCatalog === 'estatus') {
        const created = await adminService.createEstatus({
          ambito: ambito.trim().toUpperCase() || 'OBRA',
          clave: claveNorm,
          nombre: nombreTrim,
        });
        setEstatusList((prev) => [...prev, created]);
      }

      setClave('');
      setNombre('');
      setDescripcion('');
      setRequiereApu(false);
      setCatFieldErrors({});
      const msg = `Registro "${claveNorm} · ${nombreTrim}" dado de alta en el catálogo.`;
      setCatalogSuccess(msg);
      notifySuccess('Agregar registro de catálogo', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el elemento en el catálogo.';
      setCatalogError(msg);
      notifyError('Agregar registro de catálogo', msg);
    } finally {
      setSavingCatalog(false);
    }
  };

  // RN-ADM-05.1: Desactivación lógica en backend (nunca borrado físico)
  const handleDeactivateCatalogItem = async (id: number) => {
    setCatalogError(null);
    setCatalogSuccess(null);
    try {
      if (activeCatalog === 'unidades-medida') {
        await adminService.desactivarUnidadMedida(id);
        setUnidades((prev) => prev.filter((item) => item.id_unidad !== id));
      } else if (activeCatalog === 'tipos-concepto') {
        await adminService.desactivarTipoConcepto(id);
        setTiposConcepto((prev) => prev.filter((item) => item.id_tipo_concepto !== id));
      } else if (activeCatalog === 'tipos-estimacion') {
        await adminService.desactivarTipoEstimacion(id);
        setTiposEstimacion((prev) => prev.filter((item) => item.id_tipo_estimacion !== id));
      } else if (activeCatalog === 'tipos-poliza') {
        await adminService.desactivarTipoPoliza(id);
        setTiposPoliza((prev) => prev.filter((item) => item.id_tipo_poliza !== id));
      } else if (activeCatalog === 'estatus') {
        await adminService.desactivarEstatus(id);
        setEstatusList((prev) => prev.filter((item) => item.id_estatus !== id));
      }
      const msg = 'Elemento desactivado lógicamente (RN-ADM-05.1).';
      setCatalogSuccess(msg);
      notifySuccess('Desactivar elemento de catálogo', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo desactivar el elemento del catálogo.';
      setCatalogError(msg);
      notifyError('Desactivar elemento de catálogo', msg);
    }
  };

  const activeRows: NormalizedCatalogRow[] = (() => {
    switch (activeCatalog) {
      case 'unidades-medida':
        return unidades.map((u) => ({
          id: u.id_unidad,
          clave: u.clave,
          nombre: u.nombre,
          activo: u.activo,
          canDeactivate: true,
        }));
      case 'tipos-concepto':
        return tiposConcepto.map((t) => ({
          id: t.id_tipo_concepto,
          clave: t.clave,
          nombre: t.nombre,
          extra: t.requiere_apu ? 'Requiere APU' : 'Catálogo ordinario',
          activo: t.activo,
          canDeactivate: true,
        }));
      case 'tipos-estimacion':
        return tiposEstimacion.map((t) => ({
          id: t.id_tipo_estimacion,
          clave: t.clave,
          nombre: t.nombre,
          extra: t.descripcion ?? undefined,
          activo: t.activo,
          canDeactivate: true,
        }));
      case 'tipos-poliza':
        return tiposPoliza.map((t) => ({
          id: t.id_tipo_poliza,
          clave: t.clave,
          nombre: t.nombre,
          activo: t.activo,
          canDeactivate: true,
        }));
      case 'estatus':
        return estatusList.map((e) => ({
          id: e.id_estatus,
          clave: e.clave,
          nombre: e.nombre,
          extra: `Ámbito: ${e.ambito}`,
          activo: e.activo,
          canDeactivate: true,
        }));
      case 'tipos-nota-bitacora':
        return tiposNota.map((t) => ({
          id: t.id_tipo_nota,
          clave: t.clave,
          nombre: t.nombre,
          extra: `Mín. imágenes: ${t.min_imagenes}`,
          activo: t.activo,
          canDeactivate: false,
        }));
      case 'tipos-ensayo':
        return tiposEnsayo.map((t) => ({
          id: t.id_tipo_ensayo,
          clave: t.clave,
          nombre: t.nombre,
          extra: t.norma_referencia ? `Norma: ${t.norma_referencia}` : undefined,
          activo: t.activo,
          canDeactivate: false,
        }));
    }
  })();

  const activeTabMeta = CATALOG_TABS.find((t) => t.key === activeCatalog)!;

  return (
    <div className="space-y-6">
      {/* Sección 1: Alta y Padrón de Empresas Contratistas */}
      <div className="space-y-4">
        <form
          onSubmit={(e) => void handleAddContratista(e)}
          className="bg-surface border border-line rounded-xl p-5 space-y-3.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-accent" />
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  Alta de Empresa Contratista
                </h2>
                <p className="text-[11px] text-fg-muted">
                  Registra empresas contratistas en 3NF (RFC y Razón Social) para vincularlas en Contratos y habilitar dominios de Superintendente.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-info-bg text-accent text-[11px] font-semibold">
              {contratistas.length} registrada(s)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                RFC (12–13 caracteres) *
              </label>
              <input
                type="text"
                maxLength={13}
                disabled={savingContratista}
                placeholder="Ej. CNO9804128A3"
                value={rfcContratista}
                onChange={(e) => {
                  setRfcContratista(
                    e.target.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '')
                  );
                  setCtrFieldErrors((p) => ({ ...p, rfc: '' }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono uppercase"
              />
              {ctrFieldErrors.rfc && (
                <p className="text-[11px] text-danger-fg">{ctrFieldErrors.rfc}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Razón Social *
              </label>
              <input
                type="text"
                disabled={savingContratista}
                placeholder="Ej. Constructora del Pacífico, S.A. de C.V."
                value={razonSocial}
                onChange={(e) => {
                  setRazonSocial(e.target.value);
                  setCtrFieldErrors((p) => ({ ...p, razonSocial: '' }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
              {ctrFieldErrors.razonSocial && (
                <p className="text-[11px] text-danger-fg">{ctrFieldErrors.razonSocial}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Dominio de correo autorizado (opcional)
              </label>
              <input
                type="text"
                disabled={savingContratista}
                placeholder="Ej. @constructorapacifico.mx"
                value={dominioCorreo}
                onChange={(e) => setDominioCorreo(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Registro IVA (opcional)
              </label>
              <input
                type="text"
                disabled={savingContratista}
                placeholder="Ej. IVA-CDMX-980412"
                value={registroIva}
                onChange={(e) => setRegistroIva(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Registro CMIC (opcional)
              </label>
              <input
                type="text"
                disabled={savingContratista}
                placeholder="Ej. CMIC-2024-04182"
                value={registroCmic}
                onChange={(e) => setRegistroCmic(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-fg-soft">
                Registro Padrón / Dependencia (opcional)
              </label>
              <input
                type="text"
                disabled={savingContratista}
                placeholder="Ej. SOP-PAD-2024-019"
                value={registroPadron}
                onChange={(e) => setRegistroPadron(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
              />
            </div>
          </div>

          {ctrError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ctrError}</span>
            </div>
          )}

          {ctrSuccess && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-ok-bg border border-ok-line text-ok-fg">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ctrSuccess}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingContratista}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
            >
              {savingContratista ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{savingContratista ? 'Registrando...' : 'Registrar contratista'}</span>
            </button>
          </div>
        </form>

        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-line flex items-center justify-between">
            <h3 className="text-xs font-semibold text-fg">
              Padrón de Empresas Contratistas
            </h3>
            <span className="text-[11px] text-fg-muted">
              Disponible en formularios de Contratos
            </span>
          </div>
          {contratistas.length === 0 ? (
            <div className="p-6 text-center text-xs text-fg-muted">
              No hay empresas contratistas registradas aún.
            </div>
          ) : (
            <div className="divide-y divide-line text-xs">
              {contratistas.map((ctr) => (
                <div
                  key={ctr.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-fg">{ctr.razon_social}</span>
                      <span className="px-2 py-0.5 rounded bg-info-bg text-accent font-mono text-[10px] font-semibold">
                        RFC: {ctr.rfc}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-muted pt-0.5">
                      {ctr.registro_iva && (
                        <span className="px-1.5 py-0.5 rounded bg-subtle font-mono text-[10px]">
                          IVA: {ctr.registro_iva}
                        </span>
                      )}
                      {ctr.registro_cmic && (
                        <span className="px-1.5 py-0.5 rounded bg-subtle font-mono text-[10px]">
                          CMIC: {ctr.registro_cmic}
                        </span>
                      )}
                      {ctr.registro_padron && (
                        <span className="px-1.5 py-0.5 rounded bg-subtle font-mono text-[10px]">
                          Padrón: {ctr.registro_padron}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <StatusBadge status={ctr.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                    {ctr.activo && (
                      <button
                        type="button"
                        onClick={() => void handleDeactivateContratista(ctr.id)}
                        className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-brand text-[11px] font-medium cursor-pointer"
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Sección 2: Catálogos Maestros Institucionales en 3NF (RF-ADM-05) */}
      <div className="space-y-4">
        <div className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-accent" />
              <div>
                <h2 className="text-sm font-semibold text-fg">
                  Catálogos Maestros Institucionales (RF-ADM-05)
                </h2>
                <p className="text-[11px] text-fg-muted">
                  Altas, consultas y desactivación lógica conectadas a FastAPI (RN-ADM-05.1).
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={loadingCatalogs}
              onClick={() => void loadAllCatalogs()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong bg-canvas hover:border-brand text-[11px] font-medium text-fg-soft cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCatalogs ? 'animate-spin' : ''}`} />
              <span>Recargar catálogos</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATALOG_TABS.map((tab) => {
              const active = activeCatalog === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveCatalog(tab.key);
                    setCatalogError(null);
                    setCatalogSuccess(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand text-white'
                      : 'bg-canvas border border-line text-fg-soft hover:border-brand'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTabMeta.creatable && (
            <form
              onSubmit={(e) => void handleCreateCatalogItem(e)}
              className="p-3.5 rounded-lg bg-canvas border border-line space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activeCatalog === 'estatus' && (
                  <select
                    value={ambito}
                    onChange={(e) => setAmbito(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-line-strong bg-surface cursor-pointer"
                  >
                    <option value="OBRA">Ámbito: OBRA</option>
                    <option value="CONTRATO">Ámbito: CONTRATO</option>
                    <option value="ESTIMACION">Ámbito: ESTIMACION</option>
                    <option value="REPORTE">Ámbito: REPORTE</option>
                  </select>
                )}

                <div>
                  <input
                    type="text"
                    disabled={savingCatalog}
                    placeholder="Clave (ej. M3, ORDINARIO, ANTICIPO)"
                    value={clave}
                    onChange={(e) => {
                      setClave(e.target.value.toUpperCase());
                      setCatFieldErrors((p) => ({ ...p, clave: '' }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface font-mono uppercase"
                  />
                  {catFieldErrors.clave && (
                    <p className="text-[11px] text-danger-fg mt-1">{catFieldErrors.clave}</p>
                  )}
                </div>

                <div>
                  <input
                    type="text"
                    disabled={savingCatalog}
                    placeholder="Nombre descriptivo"
                    value={nombre}
                    onChange={(e) => {
                      setNombre(e.target.value);
                      setCatFieldErrors((p) => ({ ...p, nombre: '' }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
                  />
                  {catFieldErrors.nombre && (
                    <p className="text-[11px] text-danger-fg mt-1">{catFieldErrors.nombre}</p>
                  )}
                </div>

                {activeCatalog === 'tipos-estimacion' && (
                  <input
                    type="text"
                    disabled={savingCatalog}
                    placeholder="Descripción (opcional)"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-line-strong bg-surface"
                  />
                )}

                {activeCatalog === 'tipos-concepto' && (
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-line bg-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requiereApu}
                      onChange={(e) => setRequiereApu(e.target.checked)}
                    />
                    <span className="text-[11px] font-medium text-fg-soft">
                      Requiere dictamen APU
                    </span>
                  </label>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingCatalog}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
                >
                  {savingCatalog ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Agregar a {activeTabMeta.label}</span>
                </button>
              </div>
            </form>
          )}

          {catalogError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{catalogError}</span>
            </div>
          )}

          {catalogSuccess && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-ok-bg border border-ok-line text-ok-fg">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{catalogSuccess}</span>
            </div>
          )}

          {loadingCatalogs ? (
            <div className="p-8 flex flex-col items-center justify-center gap-2 text-fg-muted">
              <Loader2 className="w-5 h-5 animate-spin text-accent" />
              <span>Cargando registros de {activeTabMeta.label}...</span>
            </div>
          ) : activeRows.length === 0 ? (
            <div className="p-6 text-center text-fg-muted border border-line rounded-lg">
              No hay registros activos en {activeTabMeta.label}.
            </div>
          ) : (
            <div className="border border-line rounded-xl divide-y divide-line">
              {activeRows.map((item) => (
                <div
                  key={`${activeCatalog}-${item.id}`}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <Layers className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-info-bg text-accent font-mono text-[10px] font-semibold">
                          {item.clave}
                        </span>
                        <span className="font-semibold text-fg">{item.nombre}</span>
                      </div>
                      {item.extra && (
                        <p className="text-[11px] text-fg-muted mt-0.5">{item.extra}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <StatusBadge status={item.activo ? 'ACTIVO' : 'SUSPENDIDO'} />
                    {item.canDeactivate && item.activo && (
                      <button
                        type="button"
                        onClick={() => void handleDeactivateCatalogItem(item.id)}
                        className="px-2.5 py-1 rounded-lg border border-line-strong hover:border-danger-line hover:text-danger-fg text-[11px] font-medium cursor-pointer"
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
