import {
  apiDelete,
  apiDownloadBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiUpload,
  type DownloadBlobResult,
} from './api';

export interface BackendContratista {
  id_contratista: number;
  rfc: string;
  razon_social: string;
  registro_iva?: string | null;
  registro_cmic?: string | null;
  registro_padron?: string | null;
  activo: boolean;
}

export interface BackendContratistaCreate {
  rfc: string;
  razon_social: string;
  registro_iva?: string | null;
  registro_cmic?: string | null;
  registro_padron?: string | null;
}

export interface BackendObra {
  id_obra: number;
  id_estatus: number;
  clave_estatus?: string | null;
  nombre_obra: string;
  lugar_obra?: string | null;
  presupuesto_total: number | string;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface BackendObraCreate {
  nombre_obra: string;
  lugar_obra?: string | null;
  presupuesto_total: number;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface BackendObraUpdate {
  nombre_obra?: string;
  lugar_obra?: string | null;
  presupuesto_total?: number;
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface BackendContrato {
  id_contrato: number;
  id_obra: number;
  id_contratista: number;
  id_estatus: number;
  numero_contrato: string;
  fecha_contrato?: string | null;
  numero_adendum?: string | null;
  fecha_adendum?: string | null;
  monto_contrato: number | string;
  monto_anticipo: number | string;
  archivo_contrato?: string | null;
}

export interface BackendContratoCreate {
  id_obra: number;
  id_contratista: number;
  numero_contrato: string;
  fecha_contrato?: string | null;
  numero_adendum?: string | null;
  fecha_adendum?: string | null;
  monto_contrato: number;
  monto_anticipo?: number;
  archivo_contrato?: string | null;
}

export interface BackendContratoUpdate {
  id_contratista?: number;
  numero_contrato?: string;
  fecha_contrato?: string | null;
  numero_adendum?: string | null;
  fecha_adendum?: string | null;
  monto_contrato?: number;
  monto_anticipo?: number;
  archivo_contrato?: string | null;
}

export interface BackendContratoAnticipo {
  id_anticipo: number;
  id_contrato: number;
  ejercicio_fiscal: number;
  monto_anticipo: number | string;
  porcentaje_amortizacion_default: number | string;
}

export interface BackendContratoAnticipoCreate {
  ejercicio_fiscal: number;
  monto_anticipo: number;
  porcentaje_amortizacion_default: number;
}

export interface BackendPoliza {
  id_poliza: number;
  id_contrato: number;
  id_tipo_poliza: number;
  numero_poliza: string;
  fecha_emision?: string | null;
  fecha_vencimiento: string;
  archivo_poliza: string;
}

export interface BackendPolizaCreate {
  id_contrato: number;
  id_tipo_poliza: number;
  numero_poliza: string;
  fecha_emision?: string | null;
  fecha_vencimiento: string;
  archivo_poliza: string;
}

export interface BackendPolizaUpdate {
  fecha_emision?: string | null;
  fecha_vencimiento?: string;
  archivo_poliza?: string;
}

export interface BackendConceptoMaestro {
  id_concepto_maestro: number;
  id_subpartida: number;
  partida: string;
  subpartida: string;
  id_unidad: number;
  unidad: string;
  clave_concepto: string;
  descripcion: string;
  precio_referencia?: number | string | null;
  activo: boolean;
}

export interface BackendConceptoObra {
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
  precio_referencia?: number | string | null;
  cantidad_presupuestada: number | string;
  cantidad_adicional_autorizada: number | string;
  precio_unitario: number | string;
  fecha_inicio_programada?: string | null;
  fecha_fin_programada?: string | null;
  dictamen_apu_url?: string | null;
  autorizado_por_residente: boolean;
}

export interface BackendConceptoCatalogoCreate {
  id_obra?: number;
  id_concepto_maestro?: number | null;
  id_unidad?: number | null;
  partida?: string;
  subpartida?: string;
  clave_concepto?: string | null;
  descripcion?: string | null;
  cantidad_presupuestada: number;
  precio_unitario: number;
  fecha_inicio_programada?: string | null;
  fecha_fin_programada?: string | null;
}

export interface BackendConceptoCatalogoUpdate {
  id_unidad?: number;
  partida?: string;
  subpartida?: string;
  clave_concepto?: string;
  descripcion?: string;
  cantidad_presupuestada?: number;
  precio_unitario?: number;
  fecha_inicio_programada?: string | null;
  fecha_fin_programada?: string | null;
}

export interface BackendImportacionExcelObra {
  reutilizados_maestro: number;
  nuevos_en_maestro: number;
  vinculados_a_obra: number;
  conceptos: BackendConceptoObra[];
}

export interface BackendSubtotalSubpartida {
  subpartida: string;
  cantidad_conceptos: number;
  importe_subtotal: number | string;
}

export interface BackendSubtotalPartida {
  partida: string;
  cantidad_conceptos: number;
  importe_subtotal: number | string;
  subpartidas: BackendSubtotalSubpartida[];
}

export interface BackendResumenPresupuestoObra {
  id_obra: number;
  nombre_obra: string;
  total_conceptos: number;
  total_presupuesto_calculado: number | string;
  presupuesto_tope_obra: number | string;
  saldo_disponible_catalogo: number | string;
  partidas: BackendSubtotalPartida[];
}

export interface BackendAvanceFisico {
  id_avance: number;
  id_obra: number;
  id_reporte?: number | null;
  fecha_corte: string;
  porcentaje_fisico: number | string;
  porcentaje_financiero_real: number | string;
}

export interface BackendDashboardObraItem {
  id_obra: number;
  nombre_obra: string;
  estado_general: string;
  presupuesto_total: number | string;
  monto_contrato: number | string;
  fecha_inicio: string;
  fecha_fin: string;
  avance_fisico_programado_pct: number | string;
  avance_fisico_real_pct: number | string;
  avance_financiero_autorizado_pct: number | string;
  avance_financiero_pagado_pct: number | string;
  avance_financiero_real_pct: number | string;
  cumple_candado_fisico_financiero: boolean;
  alertas_plazo_revision: string[];
}

export interface BackendActividadCritica {
  id_obra_concepto: number;
  clave_concepto: string;
  descripcion: string;
  fecha_inicio_programada?: string | null;
  fecha_fin_programada?: string | null;
  cantidad_presupuestada: number | string;
  cantidad_aprobada: number | string;
  porcentaje_ejecutado: number | string;
  vencida_con_atraso: boolean;
  dias_atraso: number;
}

export interface BackendAlertaInterna {
  tipo: string;
  severidad: 'AMARILLA' | 'ROJA';
  id_obra: number;
  nombre_obra: string;
  mensaje: string;
  referencia_id?: number | null;
}

export interface BackendReporteFinanciero {
  id_obra: number;
  nombre_obra: string;
  numero_contrato?: string | null;
  contratista?: string | null;
  presupuesto_total_contratado: number | string;
  monto_bruto_estimado: number | string;
  amortizacion_anticipo_descontada: number | string;
  monto_neto_autorizado: number | string;
  monto_efectivamente_liquidado: number | string;
  saldo_pendiente_por_ejercer: number | string;
  avance_fisico_real_pct: number | string;
  avance_financiero_real_pct: number | string;
  fecha_generacion: string;
}

export type CategoriaDocumentoObra =
  | 'CONTRATO'
  | 'POLIZA'
  | 'FACTURA_PDF'
  | 'FACTURA_XML'
  | 'PRUEBA_CALIDAD'
  | 'DICTAMEN_APU'
  | 'EVIDENCIA'
  | 'DOCUMENTO_PREVIO';

export interface BackendDocumentoObra {
  id_documento: number;
  categoria: CategoriaDocumentoObra;
  nombre_archivo: string;
  tipo_documento: string;
  fecha_carga?: string | null;
  usuario_registro?: string | null;
  download_url: string;
}

export type BloqueDocumentoPrevio = 'PLANEACION' | 'CONTRATACION' | 'INICIO_OPERATIVO';

export interface BackendTipoDocumentoPrevio {
  id_tipo_doc: number;
  clave: string;
  nombre: string;
  bloque: BloqueDocumentoPrevio;
  obligatorio_recomendado: boolean;
  activo: boolean;
}

export interface BackendObraDocumentoPrevio {
  id_doc_previo: number;
  id_obra: number;
  id_tipo_doc: number;
  clave_tipo_doc: string;
  nombre_tipo_doc: string;
  bloque: string;
  obligatorio_recomendado: boolean;
  id_usuario_carga: number;
  usuario_carga?: string | null;
  nombre_original: string;
  observaciones?: string | null;
  fecha_carga: string;
  activo: boolean;
  download_url: string;
}

export interface BackendChecklistTipoDocumentoPrevioItem {
  id_tipo_doc: number;
  clave: string;
  nombre: string;
  bloque: string;
  obligatorio_recomendado: boolean;
  cargado: boolean;
  cantidad_archivos: number;
}

export interface BackendChecklistDocumentosPreviosResumen {
  total_recomendados: number;
  recomendados_cargados: number;
  recomendados_faltantes: number;
  porcentaje_completitud: number | string;
  tipos_faltantes: string[];
  detalle_checklist: BackendChecklistTipoDocumentoPrevioItem[];
}

export interface BackendObraDocumentosPreviosRespuesta {
  id_obra: number;
  resumen_checklist: BackendChecklistDocumentosPreviosResumen;
  documentos: BackendObraDocumentoPrevio[];
}

export interface BackendFiniquitoSolicitud {
  correo_confirmacion: string;
  password_confirmacion: string;
  observaciones_finiquito?: string | null;
}

export interface BackendActaFiniquitoResumen {
  id_obra: number;
  nombre_obra: string;
  numero_contrato: string;
  estado_obra: string;
  estado_contrato: string;
  monto_original_contratado: number | string;
  monto_ejercido_ordinario: number | string;
  monto_ejercido_adicionales: number | string;
  monto_ejercido_extraordinarios: number | string;
  monto_total_ejercido: number | string;
  total_anticipo_amortizado: number | string;
  saldo_final_liquidado: number | string;
  sello_digital_residente: string;
}

export interface ListObrasParams {
  skip?: number;
  limit?: number;
  q?: string;
  estatus?: string;
}

export const obrasService = {
  // --- Empresas Contratistas ---
  listEmpresas(skip = 0, limit = 100): Promise<BackendContratista[]> {
    const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    return apiGet<BackendContratista[]>(`/obras-contratos/empresas?${params.toString()}`);
  },

  createEmpresa(payload: BackendContratistaCreate): Promise<BackendContratista> {
    return apiPost<BackendContratista>('/obras-contratos/empresas', payload);
  },

  deactivateEmpresa(idContratista: number): Promise<BackendContratista> {
    return apiPatch<BackendContratista>(
      `/obras-contratos/empresas/${idContratista}/desactivar`
    );
  },

  // --- Obras (RF-ADM-04 / RF-ADM-06) ---
  listObras(params: ListObrasParams = {}): Promise<BackendObra[]> {
    const query = new URLSearchParams();
    if (params.skip !== undefined) query.set('skip', String(params.skip));
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.q && params.q.trim()) query.set('q', params.q.trim());
    if (params.estatus && params.estatus !== 'TODAS') {
      query.set('estatus', params.estatus);
    }
    const qs = query.toString();
    return apiGet<BackendObra[]>(`/obras-contratos/obras${qs ? `?${qs}` : ''}`);
  },

  getObra(idObra: number): Promise<BackendObra> {
    return apiGet<BackendObra>(`/obras-contratos/obras/${idObra}`);
  },

  createObra(payload: BackendObraCreate): Promise<BackendObra> {
    return apiPost<BackendObra>('/obras-contratos/obras', payload);
  },

  updateObra(idObra: number, payload: BackendObraUpdate): Promise<BackendObra> {
    return apiPatch<BackendObra>(`/obras-contratos/obras/${idObra}`, payload);
  },

  // --- Alertas internas, avances físicos, actividades críticas y dashboard (T-10) ---
  listAlertasInternas(): Promise<BackendAlertaInterna[]> {
    return apiGet<BackendAlertaInterna[]>('/obras-contratos/obras/alertas-internas');
  },

  listAvancesFisicos(idObra: number): Promise<BackendAvanceFisico[]> {
    return apiGet<BackendAvanceFisico[]>(`/obras-contratos/obras/${idObra}/avances-fisicos`);
  },

  listActividadesCriticas(idObra: number): Promise<BackendActividadCritica[]> {
    return apiGet<BackendActividadCritica[]>(
      `/obras-contratos/obras/${idObra}/actividades-criticas`
    );
  },

  getDirectivoDashboard(): Promise<BackendDashboardObraItem[]> {
    return apiGet<BackendDashboardObraItem[]>('/obras-contratos/directivo/dashboard');
  },

  getReporteFinanciero(idObra: number): Promise<BackendReporteFinanciero> {
    return apiGet<BackendReporteFinanciero>(
      `/obras-contratos/directivo/obras/${idObra}/reporte-financiero`
    );
  },

  exportReporteFinanciero(
    idObra: number,
    formato: 'pdf' | 'xlsx'
  ): Promise<DownloadBlobResult> {
    return apiDownloadBlob(
      `/obras-contratos/directivo/obras/${idObra}/reporte-financiero/exportar?formato=${formato}`
    );
  },

  // --- Repositorio Previo al Inicio de Obra (Checklist flexible) ---
  listTiposDocumentoPrevio(): Promise<BackendTipoDocumentoPrevio[]> {
    return apiGet<BackendTipoDocumentoPrevio[]>(
      '/obras-contratos/catalogos/tipos-documento-previo'
    );
  },

  listDocumentosPrevios(idObra: number): Promise<BackendObraDocumentosPreviosRespuesta> {
    return apiGet<BackendObraDocumentosPreviosRespuesta>(
      `/obras-contratos/obras/${idObra}/documentos-previos`
    );
  },

  uploadDocumentoPrevio(
    idObra: number,
    formData: FormData
  ): Promise<BackendObraDocumentoPrevio> {
    return apiUpload<BackendObraDocumentoPrevio>(
      `/obras-contratos/obras/${idObra}/documentos-previos/upload`,
      formData
    );
  },

  deleteDocumentoPrevio(idObra: number, idDocPrevio: number): Promise<unknown> {
    return apiDelete<unknown>(
      `/obras-contratos/obras/${idObra}/documentos-previos/${idDocPrevio}`
    );
  },

  // --- Documentos de Obra (RF-ADM-07) y Finiquito (RF-RES-05) ---
  listDocumentosObra(idObra: number): Promise<BackendDocumentoObra[]> {
    return apiGet<BackendDocumentoObra[]>(`/obras-contratos/obras/${idObra}/documentos`);
  },

  downloadDocumentoObra(
    idObra: number,
    categoria: CategoriaDocumentoObra,
    idDocumento: number
  ): Promise<DownloadBlobResult> {
    const params = new URLSearchParams({
      categoria,
      id_documento: String(idDocumento),
    });
    return apiDownloadBlob(
      `/obras-contratos/obras/${idObra}/documentos/descargar?${params.toString()}`
    );
  },

  emitirFiniquito(
    idObra: number,
    payload: BackendFiniquitoSolicitud
  ): Promise<BackendActaFiniquitoResumen> {
    return apiPost<BackendActaFiniquitoResumen>(
      `/obras-contratos/obras/${idObra}/finiquito`,
      payload,
      { skipAuthRedirect: true }
    );
  },

  // --- Contratos ---
  listContratosByObra(idObra: number): Promise<BackendContrato[]> {
    return apiGet<BackendContrato[]>(`/obras-contratos/obras/${idObra}/contratos`);
  },

  createContrato(payload: BackendContratoCreate): Promise<BackendContrato> {
    return apiPost<BackendContrato>('/obras-contratos/contratos', payload);
  },

  updateContrato(idContrato: number, payload: BackendContratoUpdate): Promise<BackendContrato> {
    return apiPatch<BackendContrato>(`/obras-contratos/contratos/${idContrato}`, payload);
  },

  // --- Anticipos por ejercicio fiscal ---
  listAnticiposByContrato(idContrato: number): Promise<BackendContratoAnticipo[]> {
    return apiGet<BackendContratoAnticipo[]>(
      `/obras-contratos/contratos/${idContrato}/anticipos`
    );
  },

  createAnticipo(
    idContrato: number,
    payload: BackendContratoAnticipoCreate
  ): Promise<BackendContratoAnticipo> {
    return apiPost<BackendContratoAnticipo>(
      `/obras-contratos/contratos/${idContrato}/anticipos`,
      payload
    );
  },

  // --- Pólizas de fianza ---
  listPolizasByContrato(idContrato: number): Promise<BackendPoliza[]> {
    return apiGet<BackendPoliza[]>(`/obras-contratos/contratos/${idContrato}/polizas`);
  },

  createPoliza(payload: BackendPolizaCreate): Promise<BackendPoliza> {
    return apiPost<BackendPoliza>('/obras-contratos/polizas', payload);
  },

  updatePoliza(idPoliza: number, payload: BackendPolizaUpdate): Promise<BackendPoliza> {
    return apiPatch<BackendPoliza>(`/obras-contratos/polizas/${idPoliza}`, payload);
  },

  // --- Catálogo Maestro y Conceptos por Obra (RF-SUPT-01, RF-RES-04) ---
  listCatalogoMaestro(params?: {
    q?: string;
    partida?: string;
    skip?: number;
    limit?: number;
  }): Promise<BackendConceptoMaestro[]> {
    const query = new URLSearchParams();
    if (params?.q?.trim()) query.set('q', params.q.trim());
    if (params?.partida?.trim()) query.set('partida', params.partida.trim());
    if (params?.skip !== undefined) query.set('skip', String(params.skip));
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiGet<BackendConceptoMaestro[]>(
      `/obras-contratos/catalogo-maestro${qs ? `?${qs}` : ''}`
    );
  },

  importCatalogoMaestroExcel(file: File, hoja?: string): Promise<BackendConceptoMaestro[]> {
    const formData = new FormData();
    formData.append('archivo', file);
    const qs = hoja?.trim() ? `?hoja=${encodeURIComponent(hoja.trim())}` : '';
    return apiUpload<BackendConceptoMaestro[]>(
      `/obras-contratos/catalogo-maestro/importar-excel${qs}`,
      formData
    );
  },

  listConceptosObra(idObra: number): Promise<BackendConceptoObra[]> {
    return apiGet<BackendConceptoObra[]>(`/obras-contratos/obras/${idObra}/conceptos`);
  },

  getResumenPartidasObra(idObra: number): Promise<BackendResumenPresupuestoObra> {
    return apiGet<BackendResumenPresupuestoObra>(
      `/obras-contratos/obras/${idObra}/conceptos/resumen-partidas`
    );
  },

  cargarCatalogoObra(
    idObra: number,
    conceptos: BackendConceptoCatalogoCreate[]
  ): Promise<BackendConceptoObra[]> {
    return apiPost<BackendConceptoObra[]>(
      `/obras-contratos/obras/${idObra}/catalogo`,
      conceptos
    );
  },

  importConceptosObraExcel(
    idObra: number,
    file: File,
    hoja?: string
  ): Promise<BackendImportacionExcelObra> {
    const formData = new FormData();
    formData.append('archivo', file);
    const qs = hoja?.trim() ? `?hoja=${encodeURIComponent(hoja.trim())}` : '';
    return apiUpload<BackendImportacionExcelObra>(
      `/obras-contratos/obras/${idObra}/conceptos/importar-excel${qs}`,
      formData
    );
  },

  updateConceptoObra(
    idObraConcepto: number,
    payload: BackendConceptoCatalogoUpdate
  ): Promise<BackendConceptoObra> {
    return apiPatch<BackendConceptoObra>(
      `/obras-contratos/conceptos/${idObraConcepto}`,
      payload
    );
  },

  createConceptoExtraordinarioUpload(formData: FormData): Promise<BackendConceptoObra> {
    return apiUpload<BackendConceptoObra>(
      '/obras-contratos/conceptos/extraordinarios/upload',
      formData,
      { skipAuthRedirect: true }
    );
  },
};
