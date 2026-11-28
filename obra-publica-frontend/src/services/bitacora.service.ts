import { apiFetch } from './api';

// ==========================================
// 1. CATÁLOGOS DE APOYO
// ==========================================
export interface TipoNotaBitacoraPublic {
  id_tipo_nota: number;
  clave: string;
  nombre: string;
  id_rol_exclusivo?: number | null;
  min_imagenes: number;
  activo: boolean;
}

export interface TipoEnsayoPublic {
  id_tipo_ensayo: number;
  clave: string;
  nombre: string;
  norma_referencia?: string | null;
  activo: boolean;
}

// ==========================================
// 2. EVIDENCIAS ADJUNTAS
// ==========================================
export interface EvidenciaAdjuntaCreatePayload {
  id_nota?: number | null;
  id_reporte?: number | null;
  ruta_archivo: string;
  descripcion_pie_foto?: string | null;
}

export interface EvidenciaAdjuntaPublic {
  id_evidencia: number;
  id_nota?: number | null;
  id_reporte?: number | null;
  ruta_archivo: string;
  descripcion_pie_foto?: string | null;
  fecha_carga: string;
}

// ==========================================
// 3. NOTAS DE BITÁCORA INMUTABLE
// ==========================================
export interface BitacoraNotaCreatePayload {
  id_obra: number;
  clave_tipo_nota: string;
  asunto: string;
  descripcion: string;
  id_obra_concepto_adicional?: number | null;
  cantidad_adicional_autorizada?: number | null;
}

export interface BitacoraNotaFirmaPayload {
  firma_electronica: string;
}

export interface BitacoraNotaPublic {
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
  evidencias: EvidenciaAdjuntaPublic[];
}

// ==========================================
// 4. REPORTES DIARIOS DE SUPERVISIÓN E INCIDENTES
// ==========================================
export type ClimaBackend = 'SOLEADO' | 'NUBLADO' | 'LLUVIOSO' | 'TORMENTA';
export type IncidenteEstatusBackend = 'CREADO' | 'EMITIDO' | 'ATENDIDO';

export interface ReporteIncidenteInputPayload {
  suceso: string;
  accion_solucion?: string | null;
  clave_estatus: IncidenteEstatusBackend;
}

export interface ReporteIncidenteEstatusUpdatePayload {
  clave_estatus: IncidenteEstatusBackend;
  accion_solucion?: string | null;
}

export interface ReporteIncidentePublic {
  id_incidente: number;
  id_reporte: number;
  id_estatus_incidente: number;
  clave_estatus: IncidenteEstatusBackend | string;
  suceso: string;
  accion_solucion?: string | null;
}

export interface ReporteDiarioCreatePayload {
  id_obra: number;
  fecha_reporte: string;
  actividades_realizadas?: string | null;
  clima?: ClimaBackend | null;
  horas_lluvia?: number | null;
  maquinaria_cantidad?: number | null;
  equipo_cantidad?: number | null;
  personal_cantidad?: number | null;
  porcentaje_avance_reportado?: number | null;
  incidentes?: ReporteIncidenteInputPayload[];
}

export interface ReporteDiarioUpdatePayload {
  actividades_realizadas?: string | null;
  clima?: ClimaBackend | null;
  horas_lluvia?: number | null;
  maquinaria_cantidad?: number | null;
  equipo_cantidad?: number | null;
  personal_cantidad?: number | null;
  porcentaje_avance_reportado?: number | null;
  incidentes?: ReporteIncidenteInputPayload[];
}

export interface ReporteDiarioFirmaPayload {
  firma_electronica_supervisor: string;
}

export interface ReporteDiarioSupervisionPublic {
  id_reporte: number;
  id_obra: number;
  id_supervisor: number;
  fecha_reporte: string;
  id_estatus_reporte: number;
  estatus_reporte: string;
  actividades_realizadas?: string | null;
  clima?: ClimaBackend | string | null;
  horas_lluvia: string | number;
  maquinaria_cantidad: number;
  equipo_cantidad: number;
  personal_cantidad: number;
  porcentaje_avance_reportado?: string | number | null;
  porcentaje_financiero_actual: string | number;
  firmado: boolean;
  sello_digital?: string | null;
  fecha_envio?: string | null;
  fecha_firma?: string | null;
  incidentes: ReporteIncidentePublic[];
  evidencias: EvidenciaAdjuntaPublic[];
  advertencia_calidad?: string | null;
}

// ==========================================
// 5. CONTROL DE CALIDAD Y PRUEBAS DE LABORATORIO
// ==========================================
export interface ControlCalidadPruebaCreatePayload {
  id_obra_concepto: number;
  id_tipo_ensayo: number;
  clave_dictamen: 'APROBADO' | 'RECHAZADO';
  fecha_muestreo: string;
  valor_obtenido: string;
  url_reporte_laboratorio: string;
}

export interface ControlCalidadPruebaPublic {
  id_prueba: number;
  id_obra_concepto: number;
  id_tipo_ensayo: number;
  id_estatus_dictamen: number;
  clave_dictamen?: string | null;
  fecha_muestreo: string;
  valor_obtenido: string;
  url_reporte_laboratorio: string;
}

// ==========================================
// SERVICIO DE BITÁCORA Y EXPEDIENTE
// ==========================================
export const bitacoraService = {
  // --- Catálogos ---
  getTiposNotaBitacora: () =>
    apiFetch<TipoNotaBitacoraPublic[]>('/usuarios-accesos/catalogos/tipos-nota-bitacora'),

  getTiposEnsayo: () =>
    apiFetch<TipoEnsayoPublic[]>('/usuarios-accesos/catalogos/tipos-ensayo'),

  // --- Notas de Bitácora ---
  getNotasObra: (id_obra: number, skip = 0, limit = 50) =>
    apiFetch<BitacoraNotaPublic[]>(
      `/bitacora-expediente/obras/${id_obra}/notas?skip=${skip}&limit=${limit}`
    ),

  createNota: (payload: BitacoraNotaCreatePayload) =>
    apiFetch<BitacoraNotaPublic>('/bitacora-expediente/notas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  firmarNota: (id_nota: number, payload: BitacoraNotaFirmaPayload) =>
    apiFetch<BitacoraNotaPublic>(`/bitacora-expediente/notas/${id_nota}/firmar`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // --- Evidencias ---
  addEvidencia: (payload: EvidenciaAdjuntaCreatePayload) =>
    apiFetch<EvidenciaAdjuntaPublic>('/bitacora-expediente/evidencias', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getEvidenciasNota: (id_nota: number) =>
    apiFetch<EvidenciaAdjuntaPublic[]>(`/bitacora-expediente/notas/${id_nota}/evidencias`),

  getEvidenciasReporte: (id_reporte: number) =>
    apiFetch<EvidenciaAdjuntaPublic[]>(
      `/bitacora-expediente/reportes-diarios/${id_reporte}/evidencias`
    ),

  deleteEvidencia: (id_evidencia: number) =>
    apiFetch<{ mensaje?: string }>(`/bitacora-expediente/evidencias/${id_evidencia}`, {
      method: 'DELETE',
    }),

  // --- Reportes Diarios de Supervisión ---
  getReportesDiarios: (id_obra: number, skip = 0, limit = 50) =>
    apiFetch<ReporteDiarioSupervisionPublic[]>(
      `/bitacora-expediente/obras/${id_obra}/reportes-diarios?skip=${skip}&limit=${limit}`
    ),

  createReporteDiario: (payload: ReporteDiarioCreatePayload) =>
    apiFetch<ReporteDiarioSupervisionPublic>('/bitacora-expediente/reportes-diarios', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateReporteDiario: (id_reporte: number, payload: ReporteDiarioUpdatePayload) =>
    apiFetch<ReporteDiarioSupervisionPublic>(
      `/bitacora-expediente/reportes-diarios/${id_reporte}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  enviarReporteDiario: (id_reporte: number) =>
    apiFetch<ReporteDiarioSupervisionPublic>(
      `/bitacora-expediente/reportes-diarios/${id_reporte}/enviar`,
      { method: 'PATCH' }
    ),

  firmarReporteDiario: (id_reporte: number, payload: ReporteDiarioFirmaPayload) =>
    apiFetch<ReporteDiarioSupervisionPublic>(
      `/bitacora-expediente/reportes-diarios/${id_reporte}/firmar`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  updateEstatusIncidente: (
    id_incidente: number,
    payload: ReporteIncidenteEstatusUpdatePayload
  ) =>
    apiFetch<ReporteIncidentePublic>(
      `/bitacora-expediente/reportes-diarios/incidentes/${id_incidente}/estatus`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  // --- Control de Calidad y Laboratorio ---
  getPruebasCalidad: (id_obra: number) =>
    apiFetch<ControlCalidadPruebaPublic[]>(
      `/bitacora-expediente/obras/${id_obra}/calidad-pruebas`
    ),

  createPruebaCalidad: (payload: ControlCalidadPruebaCreatePayload) =>
    apiFetch<ControlCalidadPruebaPublic>('/bitacora-expediente/calidad-pruebas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
