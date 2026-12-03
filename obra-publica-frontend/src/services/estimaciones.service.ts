import { apiDelete, apiGet, apiPatch, apiPost, apiUpload } from './api';

export interface BackendEstimacionDetalleItem {
  id_estimacion_detalle: number;
  id_estimacion: number;
  id_obra_concepto: number;
  cantidad_estimada: number | string;
}

export interface BackendRevisionEstimacion {
  id_revision: number;
  id_estimacion: number;
  id_supervisor: number;
  id_estatus_revision: number;
  clave_estatus_revision?: string | null;
  version_revisada: number;
  fecha_recepcion: string;
  fecha_autorizacion?: string | null;
  observaciones_rechazo?: string | null;
  monto_autorizado_neto: number | string;
  sello_firma_supervisor?: string | null;
  advertencia_calidad?: string | null;
  advertencias_calidad: string[];
}

export interface BackendFacturacionEstimacion {
  id_factura: number;
  id_estimacion: number;
  folio_fiscal: string;
  monto_factura: number | string;
  ruta_pdf: string;
  ruta_xml: string;
  fecha_carga: string;
}

export interface BackendEstimacionPagada {
  id_estimacion: number;
  id_estatus_pago: number;
  folio_estimacion: string;
  monto_pagado: number | string;
  fecha_pago: string;
}

export interface BackendEstimacion {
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
  monto_bruto: number | string;
  monto_amortizacion: number | string;
  iva: number | string;
  retencion_atraso: number | string;
  retencion_sfp: number | string;
  monto_neto: number | string;
  ultimo_motivo_rechazo?: string | null;
  fecha_ultima_modificacion?: string | null;
  advertencias_calidad: string[];
}

export interface BackendEstimacionDetalle extends BackendEstimacion {
  detalles: BackendEstimacionDetalleItem[];
  revisiones: BackendRevisionEstimacion[];
  facturacion?: BackendFacturacionEstimacion | null;
  pago?: BackendEstimacionPagada | null;
}

export interface BackendCaratulaDetalleItem {
  id_obra_concepto: number;
  clave_concepto: string;
  descripcion: string;
  unidad: string;
  acumulado_anterior: number | string;
  cantidad_estimada: number | string;
  acumulado_actual: number | string;
  saldo: number | string;
  precio_unitario: number | string;
  importe: number | string;
}

export interface BackendEstimacionCaratula {
  nombre_obra: string;
  lugar_obra?: string | null;
  numero_contrato?: string | null;
  fecha_contrato?: string | null;
  numero_adendum?: string | null;
  fecha_adendum?: string | null;
  razon_social_contratista?: string | null;
  rfc_contratista?: string | null;
  registro_iva?: string | null;
  registro_cmic?: string | null;
  registro_padron?: string | null;
  numero_fianza_cumplimiento?: string | null;
  fecha_emision_fianza_cumplimiento?: string | null;
  numero_fianza_anticipo?: string | null;
  fecha_emision_fianza_anticipo?: string | null;
  monto_contrato: number | string;
  monto_anticipo: number | string;
  ejercicio_fiscal: number;
  monto_anticipo_ejercicio: number | string;
  porcentaje_amortizacion_default: number | string;
  periodo_inicio: string;
  periodo_fin: string;
  fecha_presentacion: string;
  numero_estimacion: number;
  tipo_estimacion: string;
  importe_estimado: number | string;
  acumulado_anterior: number | string;
  acumulado_actual: number | string;
  saldo_por_estimar: number | string;
  amortizacion_actual: number | string;
  amortizacion_acumulada_anterior: number | string;
  amortizacion_acumulada_actual: number | string;
  saldo_por_amortizar: number | string;
  iva: number | string;
  retencion_atraso: number | string;
  retencion_sfp: number | string;
  total_neto: number | string;
  detalles: BackendCaratulaDetalleItem[];
}

export interface BackendAlertaPlazoRevision {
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

export interface BackendEstimacionCreate {
  id_obra: number;
  id_tipo_estimacion: number;
  numero_estimacion: number;
  periodo_inicio: string;
  periodo_fin: string;
  monto_bruto?: number;
  monto_amortizacion?: number;
  retencion_atraso?: number;
  detalles: { id_obra_concepto: number; cantidad_estimada: number }[];
}

export interface BackendEstimacionUpdate {
  periodo_inicio?: string;
  periodo_fin?: string;
  monto_bruto?: number;
  monto_amortizacion?: number;
  retencion_atraso?: number;
  detalles?: { id_obra_concepto: number; cantidad_estimada: number }[];
}

export interface BackendDictamenInput {
  estatus_dictamen: 'APROBADA' | 'RECHAZADA';
  correo_confirmacion: string;
  password_confirmacion: string;
  monto_autorizado_neto?: number;
  observaciones_rechazo?: string;
}

export interface BackendAutorizacionPagoInput {
  correo_confirmacion: string;
  password_confirmacion: string;
}

export interface BackendPagoCreate {
  id_estimacion: number;
  folio_estimacion: string;
  monto_pagado: number;
  fecha_pago: string;
}

export const estimacionesService = {
  listByObra(idObra: number, idTipoEstimacion?: number): Promise<BackendEstimacion[]> {
    const qs =
      idTipoEstimacion !== undefined
        ? `?id_tipo_estimacion=${encodeURIComponent(String(idTipoEstimacion))}`
        : '';
    return apiGet<BackendEstimacion[]>(`/estimaciones/obra/${idObra}${qs}`);
  },

  getDetalle(idEstimacion: number): Promise<BackendEstimacionDetalle> {
    return apiGet<BackendEstimacionDetalle>(`/estimaciones/${idEstimacion}`);
  },

  getCaratula(idEstimacion: number): Promise<BackendEstimacionCaratula> {
    return apiGet<BackendEstimacionCaratula>(`/estimaciones/${idEstimacion}/caratula`);
  },

  listRevisiones(idEstimacion: number): Promise<BackendRevisionEstimacion[]> {
    return apiGet<BackendRevisionEstimacion[]>(`/estimaciones/${idEstimacion}/revisiones`);
  },

  listAlertasPlazo(idObra: number): Promise<BackendAlertaPlazoRevision[]> {
    return apiGet<BackendAlertaPlazoRevision[]>(
      `/estimaciones/obra/${idObra}/alertas-plazo-15-dias`
    );
  },

  createBorrador(payload: BackendEstimacionCreate): Promise<BackendEstimacion> {
    return apiPost<BackendEstimacion>('/estimaciones/', payload);
  },

  corregirEstimacion(
    idEstimacion: number,
    payload: BackendEstimacionUpdate
  ): Promise<BackendEstimacion> {
    return apiPatch<BackendEstimacion>(`/estimaciones/${idEstimacion}/corregir`, payload);
  },

  deleteBorrador(idEstimacion: number): Promise<unknown> {
    return apiDelete<unknown>(`/estimaciones/${idEstimacion}/borrador`);
  },

  enviarRevision(idEstimacion: number): Promise<BackendEstimacion> {
    return apiPatch<BackendEstimacion>(`/estimaciones/${idEstimacion}/enviar-revision`);
  },

  dictaminar(
    idEstimacion: number,
    payload: BackendDictamenInput
  ): Promise<BackendRevisionEstimacion> {
    return apiPost<BackendRevisionEstimacion>(
      `/estimaciones/${idEstimacion}/dictaminar`,
      payload,
      { skipAuthRedirect: true }
    );
  },

  autorizarPago(
    idEstimacion: number,
    payload: BackendAutorizacionPagoInput
  ): Promise<BackendEstimacion> {
    return apiPatch<BackendEstimacion>(
      `/estimaciones/${idEstimacion}/autorizar-pago`,
      payload,
      { skipAuthRedirect: true }
    );
  },

  uploadFacturacionCfdi(params: {
    idEstimacion: number;
    folioFiscalUuid: string;
    montoFactura: number;
    archivoPdf: File;
    archivoXml: File;
  }): Promise<BackendFacturacionEstimacion> {
    const formData = new FormData();
    formData.append('id_estimacion', String(params.idEstimacion));
    formData.append('folio_fiscal_uuid', params.folioFiscalUuid.trim());
    formData.append('monto_factura', String(params.montoFactura));
    formData.append('archivo_pdf', params.archivoPdf);
    formData.append('archivo_xml', params.archivoXml);
    return apiUpload<BackendFacturacionEstimacion>('/estimaciones/facturacion/upload', formData);
  },

  getFacturacion(idEstimacion: number): Promise<BackendFacturacionEstimacion> {
    return apiGet<BackendFacturacionEstimacion>(`/estimaciones/${idEstimacion}/facturacion`);
  },

  registrarPago(payload: BackendPagoCreate): Promise<BackendEstimacionPagada> {
    return apiPost<BackendEstimacionPagada>('/estimaciones/pagos', payload);
  },
};
