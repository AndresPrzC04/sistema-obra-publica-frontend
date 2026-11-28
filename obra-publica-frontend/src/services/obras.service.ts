import { apiFetch } from './api';
import type { ContratistaPublic, ObraPublic } from './admin.service';

export type { ContratistaPublic, ObraPublic };

export function toNumber(value: string | number | null | undefined, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// ==========================================
// 1. OBRAS, CONTRATOS Y PÓLIZAS
// ==========================================
export interface ObraCreatePayload {
  nombre_obra: string;
  presupuesto_total: number;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface ObraUpdatePayload {
  nombre_obra?: string;
  presupuesto_total?: number;
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface ContratoPublic {
  id_contrato: number;
  id_obra: number;
  id_contratista: number;
  id_estatus: number;
  numero_contrato: string;
  monto_contrato: string | number;
  monto_anticipo: string | number;
  archivo_contrato?: string | null;
}

export interface ContratoCreatePayload {
  id_obra: number;
  id_contratista: number;
  numero_contrato: string;
  monto_contrato: number;
  monto_anticipo?: number;
  archivo_contrato?: string | null;
}

export interface ContratoUpdatePayload {
  id_contratista?: number;
  numero_contrato?: string;
  monto_contrato?: number;
  monto_anticipo?: number;
  archivo_contrato?: string | null;
}

export interface PolizaPublic {
  id_poliza: number;
  id_contrato: number;
  id_tipo_poliza: number;
  numero_poliza: string;
  fecha_vencimiento: string;
  archivo_poliza: string;
}

export interface PolizaCreatePayload {
  id_contrato: number;
  id_tipo_poliza: number;
  numero_poliza: string;
  fecha_vencimiento: string;
  archivo_poliza: string;
}

export interface PolizaUpdatePayload {
  fecha_vencimiento?: string;
  archivo_poliza?: string | null;
}

// ==========================================
// 2. CATÁLOGO MAESTRO Y CONCEPTOS POR OBRA
// ==========================================
export interface ConceptoMaestroPublic {
  id_concepto_maestro: number;
  id_subpartida: number;
  partida: string;
  subpartida: string;
  id_unidad: number;
  unidad: string;
  clave_concepto: string;
  descripcion: string;
  precio_referencia?: string | number | null;
  activo: boolean;
}

export interface ConceptoMaestroCreatePayload {
  id_unidad: number;
  partida?: string;
  subpartida?: string;
  clave_concepto: string;
  descripcion: string;
  precio_referencia?: number | null;
}

export interface ConceptoCatalogoCreatePayload {
  id_obra?: number;
  id_concepto_maestro?: number | null;
  id_unidad?: number | null;
  partida?: string;
  subpartida?: string;
  clave_concepto?: string | null;
  descripcion?: string | null;
  cantidad_presupuestada: number;
  precio_unitario: number;
}

export interface ConceptoCatalogoUpdatePayload {
  id_unidad?: number;
  partida?: string;
  subpartida?: string;
  clave_concepto?: string;
  descripcion?: string;
  cantidad_presupuestada?: number;
  precio_unitario?: number;
}

export interface ConceptoExtraordinarioPayload {
  id_obra: number;
  id_unidad: number;
  partida?: string;
  subpartida?: string;
  clave_concepto: string;
  descripcion: string;
  cantidad_presupuestada: number;
  precio_unitario: number;
  dictamen_apu_url: string;
  firma_electronica_residente: string;
}

export interface ConceptoCatalogoPublic {
  id_obra_concepto: number;
  id_concepto_maestro: number;
  id_obra: number;
  id_tipo_concepto: number;
  id_unidad: number;
  id_subpartida: number;
  partida: string;
  subpartida: string;
  clave_concepto: string;
  descripcion: string;
  precio_referencia?: string | number | null;
  cantidad_presupuestada: string | number;
  cantidad_adicional_autorizada: string | number;
  precio_unitario: string | number;
  dictamen_apu_url?: string | null;
  autorizado_por_residente: boolean;
}

export interface ImportacionExcelObraPublic {
  reutilizados_maestro: number;
  nuevos_en_maestro: number;
  vinculados_a_obra: number;
  conceptos: ConceptoCatalogoPublic[];
}

export interface SubtotalSubpartidaPublic {
  subpartida: string;
  cantidad_conceptos: number;
  importe_subtotal: string | number;
}

export interface SubtotalPartidaPublic {
  partida: string;
  cantidad_conceptos: number;
  importe_subtotal: string | number;
  subpartidas: SubtotalSubpartidaPublic[];
}

export interface ResumenPresupuestoObraPublic {
  id_obra: number;
  nombre_obra: string;
  total_conceptos: number;
  total_presupuesto_calculado: string | number;
  presupuesto_tope_obra: string | number;
  saldo_disponible_catalogo: string | number;
  partidas: SubtotalPartidaPublic[];
}

// ==========================================
// 3. AVANCES, REPORTES DIRECTIVOS Y FINIQUITO
// ==========================================
export interface AvanceFisicoPublic {
  id_avance: number;
  id_obra: number;
  id_reporte?: number | null;
  fecha_corte: string;
  porcentaje_fisico: string | number;
  porcentaje_financiero_real: string | number;
}

export interface DashboardObraItem {
  id_obra: number;
  nombre_obra: string;
  estado_general: string;
  presupuesto_total: string | number;
  monto_contrato: string | number;
  fecha_inicio: string;
  fecha_fin: string;
  avance_fisico_real_pct: string | number;
  avance_financiero_real_pct: string | number;
  cumple_candado_fisico_financiero: boolean;
  alertas_plazo_revision: string[];
}

export interface ReporteGerencialFinanciero {
  id_obra: number;
  nombre_obra: string;
  numero_contrato?: string | null;
  contratista?: string | null;
  presupuesto_total_contratado: string | number;
  monto_bruto_estimado: string | number;
  amortizacion_anticipo_descontada: string | number;
  monto_neto_autorizado: string | number;
  monto_efectivamente_liquidado: string | number;
  saldo_pendiente_por_ejercer: string | number;
  avance_fisico_real_pct: string | number;
  avance_financiero_real_pct: string | number;
  fecha_generacion: string;
}

export interface FiniquitoSolicitudPayload {
  firma_electronica_residente: string;
  observaciones_finiquito?: string | null;
}

export interface ActaFiniquitoResumen {
  id_obra: number;
  nombre_obra: string;
  numero_contrato: string;
  estado_obra: string;
  estado_contrato: string;
  monto_original_contratado: string | number;
  monto_ejercido_ordinario: string | number;
  monto_ejercido_adicionales: string | number;
  monto_ejercido_extraordinarios: string | number;
  monto_total_ejercido: string | number;
  total_anticipo_amortizado: string | number;
  saldo_final_liquidado: string | number;
  sello_digital_residente: string;
}

// ==========================================
// SERVICIO DE OBRAS Y CONTRATOS
// ==========================================
export const obrasService = {
  // --- Obras ---
  getObras: (skip = 0, limit = 100) =>
    apiFetch<ObraPublic[]>(`/obras-contratos/obras?skip=${skip}&limit=${limit}`),

  getObra: (id_obra: number) =>
    apiFetch<ObraPublic>(`/obras-contratos/obras/${id_obra}`),

  createObra: (payload: ObraCreatePayload) =>
    apiFetch<ObraPublic>('/obras-contratos/obras', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateObra: (id_obra: number, payload: ObraUpdatePayload) =>
    apiFetch<ObraPublic>(`/obras-contratos/obras/${id_obra}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // --- Contratos ---
  getContratosObra: (id_obra: number) =>
    apiFetch<ContratoPublic[]>(`/obras-contratos/obras/${id_obra}/contratos`),

  createContrato: (payload: ContratoCreatePayload) =>
    apiFetch<ContratoPublic>('/obras-contratos/contratos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateContrato: (id_contrato: number, payload: ContratoUpdatePayload) =>
    apiFetch<ContratoPublic>(`/obras-contratos/contratos/${id_contrato}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // --- Pólizas ---
  getPolizasContrato: (id_contrato: number) =>
    apiFetch<PolizaPublic[]>(`/obras-contratos/contratos/${id_contrato}/polizas`),

  createPoliza: (payload: PolizaCreatePayload) =>
    apiFetch<PolizaPublic>('/obras-contratos/polizas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePoliza: (id_poliza: number, payload: PolizaUpdatePayload) =>
    apiFetch<PolizaPublic>(`/obras-contratos/polizas/${id_poliza}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // --- Catálogo Maestro ---
  getCatalogoMaestro: (params?: {
    q?: string;
    partida?: string;
    skip?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.q) query.set('q', params.q);
    if (params?.partida) query.set('partida', params.partida);
    if (params?.skip !== undefined) query.set('skip', String(params.skip));
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiFetch<ConceptoMaestroPublic[]>(
      `/obras-contratos/catalogo-maestro${qs ? `?${qs}` : ''}`
    );
  },

  createConceptoMaestro: (payload: ConceptoMaestroCreatePayload) =>
    apiFetch<ConceptoMaestroPublic>('/obras-contratos/catalogo-maestro', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importarCatalogoMaestroExcel: (archivo: File, hoja?: string) => {
    const formData = new FormData();
    formData.append('archivo', archivo);
    const qs = hoja?.trim() ? `?hoja=${encodeURIComponent(hoja.trim())}` : '';
    return apiFetch<ConceptoMaestroPublic[]>(
      `/obras-contratos/catalogo-maestro/importar-excel${qs}`,
      {
        method: 'POST',
        body: formData,
      }
    );
  },

  // --- Conceptos por Obra ---
  getConceptosObra: (id_obra: number) =>
    apiFetch<ConceptoCatalogoPublic[]>(`/obras-contratos/obras/${id_obra}/conceptos`),

  getResumenPartidas: (id_obra: number) =>
    apiFetch<ResumenPresupuestoObraPublic>(
      `/obras-contratos/obras/${id_obra}/conceptos/resumen-partidas`
    ),

  cargarCatalogoObra: (id_obra: number, conceptos: ConceptoCatalogoCreatePayload[]) =>
    apiFetch<ConceptoCatalogoPublic[]>(`/obras-contratos/obras/${id_obra}/catalogo`, {
      method: 'POST',
      body: JSON.stringify(conceptos),
    }),

  importarCatalogoObraExcel: (id_obra: number, archivo: File, hoja?: string) => {
    const formData = new FormData();
    formData.append('archivo', archivo);
    const qs = hoja?.trim() ? `?hoja=${encodeURIComponent(hoja.trim())}` : '';
    return apiFetch<ImportacionExcelObraPublic>(
      `/obras-contratos/obras/${id_obra}/catalogo/importar-excel${qs}`,
      {
        method: 'POST',
        body: formData,
      }
    );
  },

  updateConceptoObra: (id_obra_concepto: number, payload: ConceptoCatalogoUpdatePayload) =>
    apiFetch<ConceptoCatalogoPublic>(`/obras-contratos/conceptos/${id_obra_concepto}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  inyectarConceptoExtraordinario: (payload: ConceptoExtraordinarioPayload) =>
    apiFetch<ConceptoCatalogoPublic>('/obras-contratos/conceptos/extraordinarios', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Avances, Dashboard Directivo y Finiquito ---
  getAvancesFisicos: (id_obra: number) =>
    apiFetch<AvanceFisicoPublic[]>(`/obras-contratos/obras/${id_obra}/avances-fisicos`),

  getDashboardDirectivo: () =>
    apiFetch<DashboardObraItem[]>('/obras-contratos/directivo/dashboard'),

  getReporteFinanciero: (id_obra: number) =>
    apiFetch<ReporteGerencialFinanciero>(
      `/obras-contratos/directivo/obras/${id_obra}/reporte-financiero`
    ),

  emitirFiniquito: (id_obra: number, payload: FiniquitoSolicitudPayload) =>
    apiFetch<ActaFiniquitoResumen>(`/obras-contratos/obras/${id_obra}/finiquito`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
