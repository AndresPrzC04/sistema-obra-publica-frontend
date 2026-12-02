import { apiDelete, apiGet, apiPatch, apiPost, apiUpload } from './api';

export interface BackendEvidencia {
  id_evidencia: number;
  id_nota?: number | null;
  id_reporte?: number | null;
  ruta_archivo: string;
  descripcion_pie_foto?: string | null;
  fecha_carga: string;
}

export interface BackendBitacoraNotaFirma {
  id_firma: number;
  id_usuario: number;
  nombre_usuario?: string | null;
  rol_usuario?: string | null;
  fecha_firma: string;
  sello_digital: string;
}

export interface BackendBitacoraNota {
  id_nota: number;
  id_obra: number;
  id_usuario: number;
  id_tipo_nota: number;
  clave_tipo_nota?: string | null;
  consecutivo_nota: number;
  asunto: string;
  descripcion: string;
  fecha_registro: string;
  firmada: boolean;
  sello_digital?: string | null;
  firmas: BackendBitacoraNotaFirma[];
  evidencias: BackendEvidencia[];
  advertencias_calidad: string[];
}

export interface BackendBitacoraNotaCreate {
  id_obra: number;
  clave_tipo_nota: string;
  asunto: string;
  descripcion: string;
  id_obra_concepto_adicional?: number | null;
  cantidad_adicional_autorizada?: number | null;
}

export interface BackendBitacoraNotaUpdate {
  asunto?: string;
  descripcion?: string;
}

export interface BackendFirmaInput {
  correo_confirmacion: string;
  password_confirmacion: string;
}

export type ClimaBackend = 'SOLEADO' | 'NUBLADO' | 'LLUVIOSO' | 'TORMENTA';
export type IncidenteEstatusBackend = 'CREADO' | 'EMITIDO' | 'ATENDIDO';

export interface BackendReporteIncidenteInput {
  suceso: string;
  accion_solucion?: string | null;
  clave_estatus: IncidenteEstatusBackend;
}

export interface BackendReporteIncidente {
  id_incidente: number;
  id_reporte: number;
  id_estatus_incidente: number;
  clave_estatus: IncidenteEstatusBackend | string;
  suceso: string;
  accion_solucion?: string | null;
}

export interface BackendReporteDiarioCreate {
  id_obra: number;
  fecha_reporte: string;
  actividades_realizadas?: string | null;
  clima?: ClimaBackend | null;
  horas_lluvia?: number | null;
  maquinaria_cantidad?: number | null;
  equipo_cantidad?: number | null;
  personal_cantidad?: number | null;
  porcentaje_avance_reportado?: number | null;
  incidentes?: BackendReporteIncidenteInput[];
}

export interface BackendReporteDiarioUpdate {
  actividades_realizadas?: string | null;
  clima?: ClimaBackend | null;
  horas_lluvia?: number | null;
  maquinaria_cantidad?: number | null;
  equipo_cantidad?: number | null;
  personal_cantidad?: number | null;
  porcentaje_avance_reportado?: number | null;
  incidentes?: BackendReporteIncidenteInput[];
}

export interface BackendReporteDiario {
  id_reporte: number;
  id_obra: number;
  id_supervisor: number;
  fecha_reporte: string;
  id_estatus_reporte: number;
  estatus_reporte: string;
  actividades_realizadas?: string | null;
  clima?: string | null;
  horas_lluvia: number | string;
  maquinaria_cantidad: number;
  equipo_cantidad: number;
  personal_cantidad: number;
  porcentaje_avance_reportado?: number | string | null;
  porcentaje_financiero_actual: number | string;
  firmado: boolean;
  sello_digital?: string | null;
  fecha_envio?: string | null;
  fecha_firma?: string | null;
  incidentes: BackendReporteIncidente[];
  evidencias: BackendEvidencia[];
  advertencia_calidad?: string | null;
  advertencias_calidad: string[];
}

export interface BackendPruebaCalidad {
  id_prueba: number;
  id_obra_concepto: number;
  id_tipo_ensayo: number;
  id_estatus_dictamen: number;
  clave_dictamen?: string | null;
  fecha_muestreo: string;
  valor_obtenido: string;
  url_reporte_laboratorio: string;
}

export const bitacoraService = {
  // --- Notas de Bitácora (RF-BIT-01, RF-BIT-02) ---
  listNotas(idObra: number, skip = 0, limit = 20): Promise<BackendBitacoraNota[]> {
    const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    return apiGet<BackendBitacoraNota[]>(
      `/bitacora-expediente/obras/${idObra}/notas?${params.toString()}`
    );
  },

  createNota(payload: BackendBitacoraNotaCreate): Promise<BackendBitacoraNota> {
    return apiPost<BackendBitacoraNota>('/bitacora-expediente/notas', payload);
  },

  updateNota(idNota: number, payload: BackendBitacoraNotaUpdate): Promise<BackendBitacoraNota> {
    return apiPatch<BackendBitacoraNota>(`/bitacora-expediente/notas/${idNota}`, payload);
  },

  firmarNota(idNota: number, payload: BackendFirmaInput): Promise<BackendBitacoraNota> {
    return apiPatch<BackendBitacoraNota>(
      `/bitacora-expediente/notas/${idNota}/firmar`,
      payload,
      { skipAuthRedirect: true }
    );
  },

  // --- Evidencias físicas ---
  uploadEvidencias(params: {
    archivos: File[];
    idNota?: number;
    idReporte?: number;
    descripcionPieFoto?: string;
  }): Promise<BackendEvidencia[]> {
    const formData = new FormData();
    for (const file of params.archivos) {
      formData.append('archivos', file);
    }
    if (params.idNota !== undefined) {
      formData.append('id_nota', String(params.idNota));
    }
    if (params.idReporte !== undefined) {
      formData.append('id_reporte', String(params.idReporte));
    }
    if (params.descripcionPieFoto?.trim()) {
      formData.append('descripcion_pie_foto', params.descripcionPieFoto.trim());
    }
    return apiUpload<BackendEvidencia[]>('/bitacora-expediente/evidencias/upload', formData);
  },

  listEvidenciasNota(idNota: number): Promise<BackendEvidencia[]> {
    return apiGet<BackendEvidencia[]>(`/bitacora-expediente/notas/${idNota}/evidencias`);
  },

  listEvidenciasReporte(idReporte: number): Promise<BackendEvidencia[]> {
    return apiGet<BackendEvidencia[]>(
      `/bitacora-expediente/reportes-diarios/${idReporte}/evidencias`
    );
  },

  deleteEvidencia(idEvidencia: number): Promise<unknown> {
    return apiDelete<unknown>(`/bitacora-expediente/evidencias/${idEvidencia}`);
  },

  // --- Reportes Diarios de Supervisión (RF-SUP-03) ---
  listReportesDiarios(
    idObra: number,
    skip = 0,
    limit = 20
  ): Promise<BackendReporteDiario[]> {
    const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    return apiGet<BackendReporteDiario[]>(
      `/bitacora-expediente/obras/${idObra}/reportes-diarios?${params.toString()}`
    );
  },

  createReporteDiario(payload: BackendReporteDiarioCreate): Promise<BackendReporteDiario> {
    return apiPost<BackendReporteDiario>('/bitacora-expediente/reportes-diarios', payload);
  },

  updateReporteDiario(
    idReporte: number,
    payload: BackendReporteDiarioUpdate
  ): Promise<BackendReporteDiario> {
    return apiPatch<BackendReporteDiario>(
      `/bitacora-expediente/reportes-diarios/${idReporte}`,
      payload
    );
  },

  enviarReporteDiario(idReporte: number): Promise<BackendReporteDiario> {
    return apiPatch<BackendReporteDiario>(
      `/bitacora-expediente/reportes-diarios/${idReporte}/enviar`
    );
  },

  firmarReporteDiario(
    idReporte: number,
    payload: BackendFirmaInput
  ): Promise<BackendReporteDiario> {
    return apiPatch<BackendReporteDiario>(
      `/bitacora-expediente/reportes-diarios/${idReporte}/firmar`,
      payload,
      { skipAuthRedirect: true }
    );
  },

  updateIncidenteEstatus(
    idIncidente: number,
    payload: { clave_estatus: IncidenteEstatusBackend; accion_solucion?: string }
  ): Promise<BackendReporteIncidente> {
    return apiPatch<BackendReporteIncidente>(
      `/bitacora-expediente/reportes-diarios/incidentes/${idIncidente}/estatus`,
      payload
    );
  },

  // --- Control de Calidad / Pruebas de Laboratorio ---
  listPruebasCalidad(idObra: number): Promise<BackendPruebaCalidad[]> {
    return apiGet<BackendPruebaCalidad[]>(
      `/bitacora-expediente/obras/${idObra}/calidad-pruebas`
    );
  },

  uploadPruebaCalidad(params: {
    idObraConcepto: number;
    idTipoEnsayo: number;
    claveDictamen: 'APROBADO' | 'RECHAZADO';
    fechaMuestreo: string;
    valorObtenido: string;
    archivo: File;
  }): Promise<BackendPruebaCalidad> {
    const formData = new FormData();
    formData.append('id_obra_concepto', String(params.idObraConcepto));
    formData.append('id_tipo_ensayo', String(params.idTipoEnsayo));
    formData.append('clave_dictamen', params.claveDictamen);
    formData.append('fecha_muestreo', params.fechaMuestreo);
    formData.append('valor_obtenido', params.valorObtenido.trim());
    formData.append('archivo', params.archivo);
    return apiUpload<BackendPruebaCalidad>(
      '/bitacora-expediente/calidad-pruebas/upload',
      formData
    );
  },
};
