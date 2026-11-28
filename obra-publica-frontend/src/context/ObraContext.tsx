import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import type { BadgeVariant } from '../components/common/StatusBadge';
import {
  adminService,
  type ContratistaPublic,
  type TipoConceptoPublic,
  type UnidadMedidaPublic,
} from '../services/admin.service';
import {
  obrasService,
  toNumber,
  type AvanceFisicoPublic,
  type ConceptoCatalogoPublic,
  type ContratoPublic,
  type ObraPublic,
  type PolizaPublic,
  type ResumenPresupuestoObraPublic,
} from '../services/obras.service';

export type ResourceCategory = 'MAQUINARIA' | 'PERSONAL' | 'EQUIPO';

export interface ResourceCatalogItem {
  id: string;
  categoria: ResourceCategory;
  nombre: string;
  unidad: string;
  totalFlota: number;
}

export interface ResourceAllocation {
  resourceId: string;
  cantidad: number;
}

export const RESOURCE_CATALOG: ResourceCatalogItem[] = [
  // Maquinaria pesada (exclusiva por obra)
  { id: 'maq-retro', categoria: 'MAQUINARIA', nombre: 'Retroexcavadora', unidad: 'unid.', totalFlota: 4 },
  { id: 'maq-excavadora', categoria: 'MAQUINARIA', nombre: 'Excavadora', unidad: 'unid.', totalFlota: 3 },
  { id: 'maq-motoniveladora', categoria: 'MAQUINARIA', nombre: 'Motoniveladora', unidad: 'unid.', totalFlota: 2 },
  { id: 'maq-bulldozer', categoria: 'MAQUINARIA', nombre: 'Bulldozer', unidad: 'unid.', totalFlota: 3 },
  { id: 'maq-grua', categoria: 'MAQUINARIA', nombre: 'Grúa hidráulica', unidad: 'unid.', totalFlota: 3 },
  { id: 'maq-bomba', categoria: 'MAQUINARIA', nombre: 'Bomba de concreto', unidad: 'unid.', totalFlota: 2 },
  { id: 'maq-comp', categoria: 'MAQUINARIA', nombre: 'Compactador vibratorio', unidad: 'unid.', totalFlota: 4 },
  { id: 'maq-volteo', categoria: 'MAQUINARIA', nombre: 'Camión de volteo (14 m³)', unidad: 'unid.', totalFlota: 8 },

  // Personal involucrado por especialidad
  { id: 'per-albanil', categoria: 'PERSONAL', nombre: 'Oficiales albañiles', unidad: 'trab.', totalFlota: 45 },
  { id: 'per-peon', categoria: 'PERSONAL', nombre: 'Peones / Ayudantes generales', unidad: 'trab.', totalFlota: 60 },
  { id: 'per-fierrero', categoria: 'PERSONAL', nombre: 'Fierreros y armadores', unidad: 'trab.', totalFlota: 30 },
  { id: 'per-carpintero', categoria: 'PERSONAL', nombre: 'Carpinteros y encofradores', unidad: 'trab.', totalFlota: 25 },
  { id: 'per-electricista', categoria: 'PERSONAL', nombre: 'Electricistas y plomeros', unidad: 'trab.', totalFlota: 15 },
  { id: 'per-operador', categoria: 'PERSONAL', nombre: 'Operadores de maquinaria', unidad: 'trab.', totalFlota: 12 },
  { id: 'per-topo', categoria: 'PERSONAL', nombre: 'Topógrafos y técnicos', unidad: 'trab.', totalFlota: 8 },

  // Equipo menor y medición
  { id: 'eq-revolvedora', categoria: 'EQUIPO', nombre: 'Revolvedora de concreto', unidad: 'eq.', totalFlota: 6 },
  { id: 'eq-vibrador', categoria: 'EQUIPO', nombre: 'Vibrador de inmersión', unidad: 'eq.', totalFlota: 8 },
  { id: 'eq-estacion', categoria: 'EQUIPO', nombre: 'Estación total / Nivel óptico', unidad: 'eq.', totalFlota: 4 },
  { id: 'eq-soldar', categoria: 'EQUIPO', nombre: 'Planta de soldar', unidad: 'eq.', totalFlota: 5 },
  { id: 'eq-cortadora', categoria: 'EQUIPO', nombre: 'Cortadora de concreto / acero', unidad: 'eq.', totalFlota: 5 },
  { id: 'eq-taladro', categoria: 'EQUIPO', nombre: 'Taladros', unidad: 'eq.', totalFlota: 10 },
  { id: 'eq-soldadora', categoria: 'EQUIPO', nombre: 'Soldadora', unidad: 'eq.', totalFlota: 6 },
];

export interface ObraPortfolioItem {
  id: string;
  idObra: number;
  contrato: string;
  nombre: string;
  ubicacion: string;
  contratista: string;
  estado: BadgeVariant;
  vacanteRol?: string;
  avanceFisico: number;
  avanceProgramado: number;
  avanceFinanciero: number;
  fechaInicio: string;
  fechaTermino: string;
  presupuestoTotal: number;
  montoLabel: string;
  asignados: string[];
}

export interface ObraConceptoView extends ConceptoCatalogoPublic {
  clave: string;
  unidad: string;
  cantidadPresupuestada: number;
  cantidadAdicionalAutorizada: number;
  cantidadEjecutada: number;
  precioUnitario: number;
  precioReferencia: number | null;
  tipo: 'ORDINARIO' | 'EXTRAORDINARIO';
}

const EMPTY_OBRA_ITEM: ObraPortfolioItem = {
  id: '',
  idObra: 0,
  contrato: 'Sin contrato',
  nombre: 'Sin obra seleccionada',
  ubicacion: 'Dirección de Obras',
  contratista: 'Sin contratista asignado',
  estado: 'EN_CONFIGURACION',
  avanceFisico: 0,
  avanceProgramado: 0,
  avanceFinanciero: 0,
  fechaInicio: '',
  fechaTermino: '',
  presupuestoTotal: 0,
  montoLabel: '$0 MXN',
  asignados: [],
};

function formatCompactMXN(amount: number): string {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)} M`;
  }
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(amount);
}

function normalizeStatus(clave?: string | null): BadgeVariant {
  const upper = (clave ?? 'EN_CONFIGURACION').toUpperCase();
  const valid: BadgeVariant[] = [
    'EN_CONFIGURACION',
    'EN_EJECUCION',
    'ALERTA_VACANTE_OPERATIVA',
    'SUSPENDIDA',
    'FINIQUITADA',
  ];
  return valid.includes(upper as BadgeVariant)
    ? (upper as BadgeVariant)
    : 'EN_CONFIGURACION';
}

function computeProgramadoPct(fechaInicio: string, fechaFin: string): number {
  const start = new Date(`${fechaInicio}T00:00:00`).getTime();
  const end = new Date(`${fechaFin}T00:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  const now = Date.now();
  if (now <= start) return 0;
  if (now >= end) return 100;
  return Number((((now - start) / (end - start)) * 100).toFixed(1));
}

interface ObraContextValue {
  idObra: number | null;
  obras: ObraPortfolioItem[];
  obrasRaw: ObraPublic[];
  selectedObra: ObraPortfolioItem;
  selectedObraRaw: ObraPublic | null;
  selectedObraMontoContrato: number;
  selectedContrato: ContratoPublic | null;
  selectedContratos: ContratoPublic[];
  selectedPolizas: PolizaPublic[];
  selectedConceptos: ObraConceptoView[];
  resumenPartidas: ResumenPresupuestoObraPublic | null;
  avancesFisicos: AvanceFisicoPublic[];
  unidadesMedida: UnidadMedidaPublic[];
  tiposConcepto: TipoConceptoPublic[];
  empresas: ContratistaPublic[];
  loadingObras: boolean;
  loadingDetail: boolean;
  obraError: string | null;
  selectObraById: (obraId: string | number) => void;
  refreshObraData: () => Promise<void>;
  updateObraStatus: (
    obraId: string,
    estado: ObraPortfolioItem['estado'],
    vacanteRol?: string
  ) => void;
  getAvailableForObra: (obraId: string, resourceId: string) => number;
  setObraAllocations: (obraId: string, allocations: ResourceAllocation[]) => void;
}

const ObraContext = createContext<ObraContextValue | undefined>(undefined);

export const ObraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [obrasRaw, setObrasRaw] = useState<ObraPublic[]>([]);
  const [contratosByObra, setContratosByObra] = useState<Record<number, ContratoPublic[]>>({});
  const [avancesByObra, setAvancesByObra] = useState<Record<number, AvanceFisicoPublic[]>>({});
  const [empresas, setEmpresas] = useState<ContratistaPublic[]>([]);
  const [unidadesMedida, setUnidadesMedida] = useState<UnidadMedidaPublic[]>([]);
  const [tiposConcepto, setTiposConcepto] = useState<TipoConceptoPublic[]>([]);

  const [selectedObraNumId, setSelectedObraNumId] = useState<number | null>(null);
  const [selectedPolizas, setSelectedPolizas] = useState<PolizaPublic[]>([]);
  const [selectedConceptosRaw, setSelectedConceptosRaw] = useState<ConceptoCatalogoPublic[]>([]);
  const [resumenPartidas, setResumenPartidas] = useState<ResumenPresupuestoObraPublic | null>(
    null
  );

  const [loadingObras, setLoadingObras] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [obraError, setObraError] = useState<string | null>(null);

  const [allocationsByObra, setAllocationsByObra] = useState<
    Record<string, ResourceAllocation[]>
  >({});

  const loadPortfolio = useCallback(async () => {
    if (!user) return;
    setLoadingObras(true);
    setObraError(null);

    try {
      const [obrasData, empresasData, unidadesData, tiposData] = await Promise.all([
        obrasService.getObras(0, 100),
        adminService.getEmpresas(0, 100).catch(() => [] as ContratistaPublic[]),
        adminService.getUnidadesMedida().catch(() => [] as UnidadMedidaPublic[]),
        adminService.getTiposConcepto().catch(() => [] as TipoConceptoPublic[]),
      ]);

      setObrasRaw(obrasData);
      setEmpresas(empresasData);
      setUnidadesMedida(unidadesData);
      setTiposConcepto(tiposData);

      const metaEntries = await Promise.all(
        obrasData.map(async (obra) => {
          const [contratos, avances] = await Promise.all([
            obrasService.getContratosObra(obra.id_obra).catch(() => [] as ContratoPublic[]),
            obrasService.getAvancesFisicos(obra.id_obra).catch(() => [] as AvanceFisicoPublic[]),
          ]);
          return { id_obra: obra.id_obra, contratos, avances };
        })
      );

      const nextContratos: Record<number, ContratoPublic[]> = {};
      const nextAvances: Record<number, AvanceFisicoPublic[]> = {};
      for (const entry of metaEntries) {
        nextContratos[entry.id_obra] = entry.contratos;
        nextAvances[entry.id_obra] = entry.avances;
      }
      setContratosByObra(nextContratos);
      setAvancesByObra(nextAvances);

      setSelectedObraNumId((prev) => {
        if (prev !== null && obrasData.some((o) => o.id_obra === prev)) {
          return prev;
        }
        return obrasData.length > 0 ? obrasData[0].id_obra : null;
      });
    } catch (err) {
      setObraError(
        err instanceof Error ? err.message : 'No se pudieron cargar las obras del servidor.'
      );
    } finally {
      setLoadingObras(false);
    }
  }, [user]);

  const loadSelectedObraDetail = useCallback(
    async (targetId: number | null) => {
      if (!user || targetId === null) {
        setSelectedPolizas([]);
        setSelectedConceptosRaw([]);
        setResumenPartidas(null);
        return;
      }

      setLoadingDetail(true);
      try {
        const [contratos, conceptos, resumen, avances] = await Promise.all([
          obrasService.getContratosObra(targetId).catch(() => [] as ContratoPublic[]),
          obrasService.getConceptosObra(targetId).catch(() => [] as ConceptoCatalogoPublic[]),
          obrasService
            .getResumenPartidas(targetId)
            .catch(() => null as ResumenPresupuestoObraPublic | null),
          obrasService.getAvancesFisicos(targetId).catch(() => [] as AvanceFisicoPublic[]),
        ]);

        setContratosByObra((prev) => ({ ...prev, [targetId]: contratos }));
        setAvancesByObra((prev) => ({ ...prev, [targetId]: avances }));
        setSelectedConceptosRaw(conceptos);
        setResumenPartidas(resumen);

        const primaryContrato = contratos[0] ?? null;
        if (primaryContrato) {
          const polizas = await obrasService
            .getPolizasContrato(primaryContrato.id_contrato)
            .catch(() => [] as PolizaPublic[]);
          setSelectedPolizas(polizas);
        } else {
          setSelectedPolizas([]);
        }
      } catch (err) {
        setObraError(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el detalle de la obra seleccionada.'
        );
      } finally {
        setLoadingDetail(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) {
      setObrasRaw([]);
      setContratosByObra({});
      setAvancesByObra({});
      setSelectedObraNumId(null);
      setSelectedPolizas([]);
      setSelectedConceptosRaw([]);
      setResumenPartidas(null);
      setObraError(null);
      return;
    }
    void loadPortfolio();
  }, [user, loadPortfolio]);

  useEffect(() => {
    if (!user || selectedObraNumId === null) return;
    void loadSelectedObraDetail(selectedObraNumId);
  }, [user, selectedObraNumId, loadSelectedObraDetail]);

  const empresaNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const emp of empresas) {
      map.set(emp.id_contratista, emp.razon_social);
    }
    return map;
  }, [empresas]);

  const unidadClaveMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const u of unidadesMedida) {
      map.set(u.id_unidad, u.clave);
    }
    return map;
  }, [unidadesMedida]);

  const tipoConceptoMap = useMemo(() => {
    const map = new Map<number, TipoConceptoPublic>();
    for (const t of tiposConcepto) {
      map.set(t.id_tipo_concepto, t);
    }
    return map;
  }, [tiposConcepto]);

  const obras: ObraPortfolioItem[] = useMemo(() => {
    return obrasRaw.map((obra) => {
      const contratos = contratosByObra[obra.id_obra] ?? [];
      const contrato = contratos[0] ?? null;
      const avances = avancesByObra[obra.id_obra] ?? [];
      const ultimoAvance = avances[0] ?? null;
      const presupuesto = toNumber(contrato?.monto_contrato ?? obra.presupuesto_total, 0);
      const avanceFisico = toNumber(ultimoAvance?.porcentaje_fisico, 0);
      const avanceFinanciero = toNumber(ultimoAvance?.porcentaje_financiero_real, 0);
      const contratistaNombre =
        contrato && empresaNameMap.has(contrato.id_contratista)
          ? empresaNameMap.get(contrato.id_contratista) ?? 'Contratista asignado'
          : contrato
            ? `Contratista #${contrato.id_contratista}`
            : 'Sin contrato vinculado';

      return {
        id: `OBRA-${obra.id_obra}`,
        idObra: obra.id_obra,
        contrato: contrato?.numero_contrato ?? `Sin contrato (#${obra.id_obra})`,
        nombre: obra.nombre_obra,
        ubicacion: 'Dirección de Obras Públicas',
        contratista: contratistaNombre,
        estado: normalizeStatus(obra.clave_estatus),
        avanceFisico,
        avanceProgramado: computeProgramadoPct(obra.fecha_inicio, obra.fecha_fin),
        avanceFinanciero,
        fechaInicio: obra.fecha_inicio,
        fechaTermino: obra.fecha_fin,
        presupuestoTotal: presupuesto,
        montoLabel: formatCompactMXN(presupuesto),
        asignados: [],
      };
    });
  }, [obrasRaw, contratosByObra, avancesByObra, empresaNameMap]);

  const selectedObra = useMemo(() => {
    if (selectedObraNumId === null) return obras[0] ?? EMPTY_OBRA_ITEM;
    return obras.find((o) => o.idObra === selectedObraNumId) ?? obras[0] ?? EMPTY_OBRA_ITEM;
  }, [obras, selectedObraNumId]);

  const selectedObraRaw = useMemo(() => {
    if (selectedObraNumId === null) return obrasRaw[0] ?? null;
    return obrasRaw.find((o) => o.id_obra === selectedObraNumId) ?? obrasRaw[0] ?? null;
  }, [obrasRaw, selectedObraNumId]);

  const idObra = selectedObraRaw?.id_obra ?? null;

  const selectedContratos = useMemo(
    () => (idObra !== null ? contratosByObra[idObra] ?? [] : []),
    [contratosByObra, idObra]
  );

  const selectedContrato = selectedContratos[0] ?? null;

  const avancesFisicos = useMemo(
    () => (idObra !== null ? avancesByObra[idObra] ?? [] : []),
    [avancesByObra, idObra]
  );

  const selectedObraMontoContrato = useMemo(
    () =>
      toNumber(
        selectedContrato?.monto_contrato ?? selectedObraRaw?.presupuesto_total,
        0
      ),
    [selectedContrato, selectedObraRaw]
  );

  const selectedConceptos: ObraConceptoView[] = useMemo(() => {
    return selectedConceptosRaw.map((c) => {
      const tipoMeta = tipoConceptoMap.get(c.id_tipo_concepto);
      const isExtra =
        c.autorizado_por_residente ||
        Boolean(c.dictamen_apu_url) ||
        Boolean(tipoMeta?.requiere_apu) ||
        (tipoMeta?.clave ?? '').toUpperCase().includes('EXTRA');

      return {
        ...c,
        clave: c.clave_concepto,
        unidad: unidadClaveMap.get(c.id_unidad) ?? `U#${c.id_unidad}`,
        cantidadPresupuestada: toNumber(c.cantidad_presupuestada, 0),
        cantidadAdicionalAutorizada: toNumber(c.cantidad_adicional_autorizada, 0),
        cantidadEjecutada: 0,
        precioUnitario: toNumber(c.precio_unitario, 0),
        precioReferencia:
          c.precio_referencia !== null && c.precio_referencia !== undefined
            ? toNumber(c.precio_referencia, 0)
            : null,
        tipo: isExtra ? 'EXTRAORDINARIO' : 'ORDINARIO',
      };
    });
  }, [selectedConceptosRaw, tipoConceptoMap, unidadClaveMap]);

  const selectObraById = useCallback(
    (obraId: string | number) => {
      if (typeof obraId === 'number') {
        if (obrasRaw.some((o) => o.id_obra === obraId)) {
          setSelectedObraNumId(obraId);
        }
        return;
      }
      const matched = obras.find(
        (o) => o.id === obraId || String(o.idObra) === obraId
      );
      if (matched) {
        setSelectedObraNumId(matched.idObra);
      }
    },
    [obras, obrasRaw]
  );

  const refreshObraData = useCallback(async () => {
    await loadPortfolio();
    if (selectedObraNumId !== null) {
      await loadSelectedObraDetail(selectedObraNumId);
    }
  }, [loadPortfolio, loadSelectedObraDetail, selectedObraNumId]);

  const updateObraStatus = useCallback(
    (obraId: string, estado: ObraPortfolioItem['estado']) => {
      const target = obras.find((o) => o.id === obraId || String(o.idObra) === obraId);
      if (!target) return;
      setObrasRaw((prev) =>
        prev.map((o) =>
          o.id_obra === target.idObra ? { ...o, clave_estatus: estado } : o
        )
      );
    },
    [obras]
  );

  const getAvailableForObra = useCallback(
    (obraId: string, resourceId: string): number => {
      const item = RESOURCE_CATALOG.find((r) => r.id === resourceId);
      if (!item) return 0;

      let usedInOtherObras = 0;
      for (const [otherObraId, list] of Object.entries(allocationsByObra)) {
        if (otherObraId === obraId) continue;
        const found = list.find((a) => a.resourceId === resourceId);
        if (found) usedInOtherObras += found.cantidad;
      }

      return Math.max(0, item.totalFlota - usedInOtherObras);
    },
    [allocationsByObra]
  );

  const setObraAllocations = useCallback(
    (obraId: string, allocations: ResourceAllocation[]) => {
      setAllocationsByObra((prev) => ({
        ...prev,
        [obraId]: allocations,
      }));
    },
    []
  );

  return (
    <ObraContext.Provider
      value={{
        idObra,
        obras,
        obrasRaw,
        selectedObra,
        selectedObraRaw,
        selectedObraMontoContrato,
        selectedContrato,
        selectedContratos,
        selectedPolizas,
        selectedConceptos,
        resumenPartidas,
        avancesFisicos,
        unidadesMedida,
        tiposConcepto,
        empresas,
        loadingObras,
        loadingDetail,
        obraError,
        selectObraById,
        refreshObraData,
        updateObraStatus,
        getAvailableForObra,
        setObraAllocations,
      }}
    >
      {children}
    </ObraContext.Provider>
  );
};

export function useObra(): ObraContextValue {
  const ctx = useContext(ObraContext);
  if (!ctx) {
    throw new Error('useObra debe utilizarse dentro de un ObraProvider');
  }
  return ctx;
}
