import { createContext } from 'react';
import type {
  ContratistaRecord,
  ContratoObra,
  ObraPortfolioItem,
  OperationalRole,
  PolizaFianza,
} from '../types/obra.types';
import type { ListObrasParams } from '../services/obras.service';
import type { ResourceAllocation } from '../constants/resources';

export interface CatalogoConcepto {
  clave: string;
  partidaId: string;
  descripcion: string;
  alcances: string[];
  unidad: string;
  cantidadPresupuestada: number;
  cantidadAdicionalAutorizada: number;
  cantidadEjecutada: number;
  costoMateriales: number;
  costoInstalacion: number;
  costoDirecto: number;
  indirectosPct: number;
  indirectosMonto: number;
  precioUnitario: number;
  fecha_inicio_programada: string;
  fecha_fin_programada: string;
  tipo: 'ORDINARIO' | 'EXTRAORDINARIO';
  autorizadoPorResidente?: boolean;
  dictamenApuNombre?: string;
}

export interface NewObraInput {
  nombre_obra: string;
  presupuesto_total: number;
  fecha_inicio: string; // YYYY-MM-DD
  fecha_fin: string; // YYYY-MM-DD
  lugar_obra?: string;
  ubicacion?: string;
}

export interface ObraContextValue {
  obras: ObraPortfolioItem[];
  loadingObras: boolean;
  obrasError: string | null;
  hasSelectedObra: boolean;
  selectedObra: ObraPortfolioItem;
  selectedObraMontoContrato: number;
  selectedConceptos: CatalogoConcepto[];
  contratistas: ContratistaRecord[];
  selectedContrato: ContratoObra | null;
  selectedPolizas: PolizaFianza[];
  pendingBitacoraByRole: Record<OperationalRole, number>;
  refreshObras: (params?: ListObrasParams) => Promise<ObraPortfolioItem[]>;
  selectObraById: (obraId: string) => void;
  addObra: (input: NewObraInput) => Promise<ObraPortfolioItem>;
  updateObra: (
    obraId: string,
    input: Partial<NewObraInput>
  ) => Promise<ObraPortfolioItem>;
  updateObraStatus: (
    obraId: string,
    estado: ObraPortfolioItem['estado'],
    vacanteRol?: string
  ) => void;
  updateObraAvance: (
    obraId: string,
    updates: Partial<
      Pick<ObraPortfolioItem, 'avanceFisico' | 'avanceProgramado' | 'avanceFinanciero'>
    >
  ) => void;
  getAvailableForObra: (obraId: string, resourceId: string) => number;
  setObraAllocations: (obraId: string, allocations: ResourceAllocation[]) => void;
  addConceptoToSelectedObra: (concepto: CatalogoConcepto) => void;
  updateConceptoInSelectedObra: (originalClave: string, concepto: CatalogoConcepto) => void;
  importConceptosToSelectedObra: (nuevos: CatalogoConcepto[]) => { added: number; updated: number };
  autorizarAdicionalConcepto: (clave: string, delta: number) => void;
  addContratista: (
    input: Omit<ContratistaRecord, 'id' | 'activo'>
  ) => Promise<ContratistaRecord>;
  toggleContratistaActivo: (id: string) => Promise<void>;
  saveContratoForSelectedObra: (
    input: Omit<ContratoObra, 'id' | 'obraId'>,
    lugarObra?: string
  ) => Promise<ContratoObra>;
  savePolizaForSelectedObra: (
    input: Omit<PolizaFianza, 'id' | 'obraId' | 'contratoId'> & { id?: string }
  ) => Promise<PolizaFianza>;
  deletePolizaForSelectedObra: (polizaId: string) => void;
  setPendingBitacoraByRole: (counts: Record<OperationalRole, number>) => void;
}

export const ObraContext = createContext<ObraContextValue | undefined>(undefined);
