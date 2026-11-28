import { apiFetch } from './api';

// ==========================================
// 1. TIPOS DE ESTIMACIÓN, DETALLES Y CARÁTULA
// ==========================================
export interface EstimacionDetalleCreatePayload {
  id_obra_concepto: number;
  cantidad_estimada: number;
}

export interface EstimacionDetallePublic {
  id_estimacion_detalle: number;
  id_estimacion: number;
  id_obra_concepto: number;
  cantidad_estimada: string | number;
}

export interface EstimacionCreatePayload {
  id_obra: number;
  id_tipo_estimacion: number;
  numero_estimacion: number;
  periodo_inicio: string;
  periodo_fin: string;
  monto_bruto?: number | null;
  monto_amortizacion?: number;
  retencion_atraso?: number;
  detalles: EstimacionDetalleCreatePayload[];
}

export interface EstimacionUpdatePayload {
  monto_bruto?: number | null;
  monto_amortizacion?: number | null;
  retencion_atraso?: number | null;
  detalles?: EstimacionDetalleCreatePayload[];
}

export interface EstimacionPublic {
  id_estimacion: number;
  id_obra: number;
  id_superintendente: number;
  id_tipo_estimacion: number;
  clave_tipo_estimacion?: string | null;
  id_estatus: number;
  clave_estatus?: string | null;
  numero_estimacion: number;
  version_subsanacion: number;
  periodo_inicio: string;
  periodo_fin: string;
  fecha_presentacion: string;
  monto_bruto: string | number;
  monto_amortizacion: string | number;
  iva: string | number;
  retencion_atraso: string | number;
  retencion_sfp: string | number;
  monto_neto: string | number;
}

export interface EstimacionCaratulaDetallePublic {
  id_obra_concepto: number;
  clave_concepto: string;
  descripcion: string;
  unidad: string;
  acumulado_anterior: string | number;
  cantidad_estimada: string | number;
  acumulado_actual: string | number;
  saldo: string | number;
  precio_unitario: string | number;
  importe: string | number;
}

export interface EstimacionCaratulaPublic {
  numero_contrato?: string | null;
  razon_social_contratista?: string | null;
  rfc_contratista?: string | null;
  numero_fianza_anticipo?: string | null;
  monto_contrato: string | number;
  monto_anticipo: string | number;
  fecha_presentacion: string;
  numero_estimacion: number;
  tipo_estimacion: string;
  importe_estimado: string | number;
  acumulado_anterior: string | number;
  acumulado_actual: string | number;
  saldo_por_estimar: string | number;
  amortizacion_actual: string | number;
  amortizacion_acumulada_anterior: string | number;
  amortizacion_acumulada_actual: string | number;
  saldo_por_amortizar: string | number;
  iva: string | number;
  retencion_atraso: string | number;
  retencion_sfp: string | number;
  total_neto: string | number;
  detalles: EstimacionCaratulaDetallePublic[];
}

// ==========================================
// 2. REVISIONES, ALERTAS, AUTORIZACIÓN, CFDI Y PAGOS
// ==========================================
export interface DictamenRevisionPayload {
  estatus_dictamen: 'APROBADA' | 'RECHAZADA';
  firma_electronica_supervisor: string;
  monto_autorizado_neto?: number | null;
  observaciones_rechazo?: string | null;
}

export interface RevisionEstimacionPublic {
  id_revision: number;
  id_estimacion: number;
  id_supervisor: number;
  id_estatus_revision: number;
  clave_estatus_revision?: string | null;
  version_revisada: number;
  fecha_recepcion: string;
  fecha_autorizacion?: string | null;
  observaciones_rechazo?: string | null;
  monto_autorizado_neto: string | number;
  sello_firma_supervisor?: string | null;
  advertencia_calidad?: string | null;
}

export interface AlertaPlazoRevisionPublic {
  id_revision: number;
  id_estimacion: number;
  id_obra: number;
  numero_estimacion: number;
  version_revisada: number;
  fecha_recepcion: string;
  dias_transcurridos: number;
  dias_restantes_plazo_15: number;
  nivel_alerta: string;
  mensaje: string;
}

export interface AutorizacionPagoPayload {
  firma_electronica_residente: string;
}

export interface FacturacionEstimacionCreatePayload {
  id_estimacion: number;
  folio_fiscal: string;
  monto_factura: number;
  ruta_pdf: string;
  ruta_xml: string;
}

export interface FacturacionEstimacionPublic {
  id_factura: number;
  id_estimacion: number;
  folio_fiscal: string;
  monto_factura: string | number;
  ruta_pdf: string;
  ruta_xml: string;
  fecha_carga: string;
}

export interface EstimacionPagadaCreatePayload {
  id_estimacion: number;
  folio_estimacion: string;
  monto_pagado: number;
  fecha_pago?: string;
}

export interface EstimacionPagadaPublic {
  id_estimacion: number;
  id_estatus_pago: number;
  folio_estimacion: string;
  monto_pagado: string | number;
  fecha_pago: string;
}

export interface EstimacionPublicDetalle extends EstimacionPublic {
  detalles: EstimacionDetallePublic[];
  revisiones: RevisionEstimacionPublic[];
  facturacion?: FacturacionEstimacionPublic | null;
  pago?: EstimacionPagadaPublic | null;
}

// ==========================================
// SERVICIO DE ESTIMACIONES
// ==========================================
export const estimacionesService = {
  getEstimacionesObra: (id_obra: number) =>
    apiFetch<EstimacionPublic[]>(`/estimaciones/obra/${id_obra}`),

  getEstimacionDetalle: (id_estimacion: number) =>
    apiFetch<EstimacionPublicDetalle>(`/estimaciones/${id_estimacion}`),

  getEstimacionCaratula: (id_estimacion: number) =>
    apiFetch<EstimacionCaratulaPublic>(`/estimaciones/${id_estimacion}/caratula`),

  createEstimacion: (payload: EstimacionCreatePayload) =>
    apiFetch<EstimacionPublic>('/estimaciones/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  corregirEstimacion: (id_estimacion: number, payload: EstimacionUpdatePayload) =>
    apiFetch<EstimacionPublic>(`/estimaciones/${id_estimacion}/corregir`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteBorrador: (id_estimacion: number) =>
    apiFetch<{ mensaje?: string }>(`/estimaciones/${id_estimacion}/borrador`, {
      method: 'DELETE',
    }),

  enviarRevision: (id_estimacion: number) =>
    apiFetch<EstimacionPublic>(`/estimaciones/${id_estimacion}/enviar-revision`, {
      method: 'PATCH',
    }),

  dictaminarEstimacion: (id_estimacion: number, payload: DictamenRevisionPayload) =>
    apiFetch<RevisionEstimacionPublic>(`/estimaciones/${id_estimacion}/dictaminar`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRevisiones: (id_estimacion: number) =>
    apiFetch<RevisionEstimacionPublic[]>(`/estimaciones/${id_estimacion}/revisiones`),

  getAlertasPlazo15Dias: (id_obra: number) =>
    apiFetch<AlertaPlazoRevisionPublic[]>(
      `/estimaciones/obra/${id_obra}/alertas-plazo-15-dias`
    ),

  autorizarPago: (id_estimacion: number, payload: AutorizacionPagoPayload) =>
    apiFetch<EstimacionPublic>(`/estimaciones/${id_estimacion}/autorizar-pago`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adjuntarFacturacion: (payload: FacturacionEstimacionCreatePayload) =>
    apiFetch<FacturacionEstimacionPublic>('/estimaciones/facturacion', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFacturacion: (id_estimacion: number) =>
    apiFetch<FacturacionEstimacionPublic>(`/estimaciones/${id_estimacion}/facturacion`),

  registrarPago: (payload: EstimacionPagadaCreatePayload) =>
    apiFetch<EstimacionPagadaPublic>('/estimaciones/pagos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
