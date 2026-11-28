import { apiFetch } from './api';

// ==========================================
// 1. TIPOS: ROLES Y USUARIOS
// ==========================================
export interface RolUsuarioPublic {
  id_rol_usuario: number;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
}

export interface UsuarioPublic {
  id_usuario: number;
  id_rol_usuario: number;
  nombre_completo: string;
  correo: string;
  activo: boolean;
  rol?: RolUsuarioPublic | null;
}

export interface UsuarioCreatePayload {
  id_rol_usuario: number;
  nombre_completo: string;
  correo: string;
  password: string;
  firma_electronica?: string | null;
}

export interface UsuarioUpdatePayload {
  nombre_completo?: string;
  correo?: string;
  password?: string;
  firma_electronica?: string;
  id_rol_usuario?: number;
}

export interface SuspenderUsuarioResponse {
  mensaje: string;
  rol_afectado: string;
  obras_en_alerta_vacante_operativa: number[];
  alerta_vacante: string;
}

// ==========================================
// 2. TIPOS: OBRAS, ASIGNACIONES Y RELEVOS
// ==========================================
export interface ObraPublic {
  id_obra: number;
  id_estatus: number;
  clave_estatus?: string | null;
  nombre_obra: string;
  presupuesto_total: string | number;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface ObraAsignacionPublic {
  id_asignacion: number;
  id_obra: number;
  id_usuario: number;
  fecha_inicio_asignacion: string;
  fecha_fin_asignacion?: string | null;
}

export interface ObraAsignacionCreatePayload {
  id_obra: number;
  id_usuario: number;
  fecha_inicio_asignacion?: string;
  fecha_fin_asignacion?: string | null;
}

export interface DesvincularAsignacionResponse {
  mensaje: string;
  id_obra: number;
  estado_obra: string;
  alerta_sistema: string;
}

export interface RelevoOperativoCreatePayload {
  id_obra: number;
  id_usuario_saliente: number;
  id_usuario_entrante: number;
  fecha_relevo?: string;
}

export interface RelevoOperativoResponse {
  mensaje?: string;
  [key: string]: unknown;
}

// ==========================================
// 3. TIPOS: CATÁLOGOS MAESTROS Y EMPRESAS
// ==========================================
export interface CorreoAutorizadoPublic {
  id_correo_autorizado: number;
  id_contratista?: number | null;
  tipo_registro: 'DOMINIO' | 'CORREO' | string;
  valor: string;
  activo: boolean;
}

export interface CorreoAutorizadoCreatePayload {
  id_contratista?: number | null;
  tipo_registro: 'DOMINIO' | 'CORREO';
  valor: string;
}

export interface UnidadMedidaPublic {
  id_unidad: number;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface UnidadMedidaCreatePayload {
  clave: string;
  nombre: string;
}

export interface TipoConceptoPublic {
  id_tipo_concepto: number;
  clave: string;
  nombre: string;
  requiere_apu: boolean;
  activo: boolean;
}

export interface TipoConceptoCreatePayload {
  clave: string;
  nombre: string;
  requiere_apu: boolean;
}

export interface TipoEstimacionPublic {
  id_tipo_estimacion: number;
  clave: string;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
}

export interface TipoEstimacionCreatePayload {
  clave: string;
  nombre: string;
  descripcion?: string | null;
}

export interface TipoPolizaPublic {
  id_tipo_poliza: number;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface TipoPolizaCreatePayload {
  clave: string;
  nombre: string;
}

export interface EstatusPublic {
  id_estatus: number;
  ambito: string;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface EstatusCreatePayload {
  ambito: string;
  clave: string;
  nombre: string;
}

export interface ContratistaPublic {
  id_contratista: number;
  rfc: string;
  razon_social: string;
  activo: boolean;
}

export interface ContratistaCreatePayload {
  rfc: string;
  razon_social: string;
}

// ==========================================
// 4. TIPOS: AUDITORÍA
// ==========================================
export interface AuditoriaLogPublic {
  id_log: number;
  id_obra?: number | null;
  id_usuario: number;
  id_accion: number;
  ip_origen?: string | null;
  fecha_inicio: string;
  fecha_cierre: string;
}

// ==========================================
// SERVICIO DE ADMINISTRACIÓN
// ==========================================
export const adminService = {
  // --- Roles y Usuarios ---
  getRoles: () => apiFetch<RolUsuarioPublic[]>('/usuarios-accesos/roles'),

  getUsuarios: () => apiFetch<UsuarioPublic[]>('/usuarios-accesos/usuarios'),

  createUsuario: (payload: UsuarioCreatePayload) =>
    apiFetch<UsuarioPublic>('/usuarios-accesos/usuarios', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUsuario: (id_usuario: number, payload: UsuarioUpdatePayload) =>
    apiFetch<UsuarioPublic>(`/usuarios-accesos/usuarios/${id_usuario}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  suspenderUsuario: (id_usuario: number) =>
    apiFetch<SuspenderUsuarioResponse>(`/usuarios-accesos/usuarios/${id_usuario}/suspender`, {
      method: 'PATCH',
    }),

  // --- Obras, Asignaciones y Relevos ---
  getObras: (skip = 0, limit = 100) =>
    apiFetch<ObraPublic[]>(`/obras-contratos/obras?skip=${skip}&limit=${limit}`),

  getAsignacionesPorObra: (id_obra: number) =>
    apiFetch<ObraAsignacionPublic[]>(`/usuarios-accesos/obras/${id_obra}/asignaciones`),

  createAsignacion: (payload: ObraAsignacionCreatePayload) =>
    apiFetch<ObraAsignacionPublic>('/usuarios-accesos/asignaciones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desvincularAsignacion: (id_asignacion: number) =>
    apiFetch<DesvincularAsignacionResponse>(
      `/usuarios-accesos/asignaciones/${id_asignacion}/desvincular`,
      {
        method: 'PATCH',
      }
    ),

  ejecutarRelevo: (payload: RelevoOperativoCreatePayload) =>
    apiFetch<RelevoOperativoResponse>('/usuarios-accesos/relevos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Diccionario de Correos Autorizados ---
  getCorreosAutorizados: (params?: { id_contratista?: number; solo_activos?: boolean }) => {
    const query = new URLSearchParams();
    if (params?.id_contratista !== undefined) {
      query.set('id_contratista', String(params.id_contratista));
    }
    if (params?.solo_activos !== undefined) {
      query.set('solo_activos', String(params.solo_activos));
    }
    const qs = query.toString();
    return apiFetch<CorreoAutorizadoPublic[]>(
      `/usuarios-accesos/catalogos/correos-autorizados${qs ? `?${qs}` : ''}`
    );
  },

  createCorreoAutorizado: (payload: CorreoAutorizadoCreatePayload) =>
    apiFetch<CorreoAutorizadoPublic>('/usuarios-accesos/catalogos/correos-autorizados', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarCorreoAutorizado: (id_correo_autorizado: number) =>
    apiFetch<CorreoAutorizadoPublic>(
      `/usuarios-accesos/catalogos/correos-autorizados/${id_correo_autorizado}/desactivar`,
      { method: 'PATCH' }
    ),

  // --- Unidades de Medida ---
  getUnidadesMedida: () =>
    apiFetch<UnidadMedidaPublic[]>('/usuarios-accesos/catalogos/unidades-medida'),

  createUnidadMedida: (payload: UnidadMedidaCreatePayload) =>
    apiFetch<UnidadMedidaPublic>('/usuarios-accesos/catalogos/unidades-medida', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarUnidadMedida: (id_unidad: number) =>
    apiFetch<UnidadMedidaPublic>(
      `/usuarios-accesos/catalogos/unidades-medida/${id_unidad}/desactivar`,
      { method: 'PATCH' }
    ),

  // --- Tipos de Concepto ---
  getTiposConcepto: () =>
    apiFetch<TipoConceptoPublic[]>('/usuarios-accesos/catalogos/tipos-concepto'),

  createTipoConcepto: (payload: TipoConceptoCreatePayload) =>
    apiFetch<TipoConceptoPublic>('/usuarios-accesos/catalogos/tipos-concepto', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarTipoConcepto: (id_tipo_concepto: number) =>
    apiFetch<TipoConceptoPublic>(
      `/usuarios-accesos/catalogos/tipos-concepto/${id_tipo_concepto}/desactivar`,
      { method: 'PATCH' }
    ),

  // --- Tipos de Estimación ---
  getTiposEstimacion: () =>
    apiFetch<TipoEstimacionPublic[]>('/usuarios-accesos/catalogos/tipos-estimacion'),

  createTipoEstimacion: (payload: TipoEstimacionCreatePayload) =>
    apiFetch<TipoEstimacionPublic>('/usuarios-accesos/catalogos/tipos-estimacion', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarTipoEstimacion: (id_tipo_estimacion: number) =>
    apiFetch<TipoEstimacionPublic>(
      `/usuarios-accesos/catalogos/tipos-estimacion/${id_tipo_estimacion}/desactivar`,
      { method: 'PATCH' }
    ),

  // --- Tipos de Póliza ---
  getTiposPoliza: () =>
    apiFetch<TipoPolizaPublic[]>('/usuarios-accesos/catalogos/tipos-poliza'),

  createTipoPoliza: (payload: TipoPolizaCreatePayload) =>
    apiFetch<TipoPolizaPublic>('/usuarios-accesos/catalogos/tipos-poliza', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarTipoPoliza: (id_tipo_poliza: number) =>
    apiFetch<TipoPolizaPublic>(
      `/usuarios-accesos/catalogos/tipos-poliza/${id_tipo_poliza}/desactivar`,
      { method: 'PATCH' }
    ),

  // --- Estatus Institucionales ---
  getEstatus: (ambito?: string) => {
    const qs = ambito ? `?ambito=${encodeURIComponent(ambito)}` : '';
    return apiFetch<EstatusPublic[]>(`/usuarios-accesos/catalogos/estatus${qs}`);
  },

  createEstatus: (payload: EstatusCreatePayload) =>
    apiFetch<EstatusPublic>('/usuarios-accesos/catalogos/estatus', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarEstatus: (id_estatus: number) =>
    apiFetch<EstatusPublic>(`/usuarios-accesos/catalogos/estatus/${id_estatus}/desactivar`, {
      method: 'PATCH',
    }),

  // --- Empresas Contratistas ---
  getEmpresas: (skip = 0, limit = 100) =>
    apiFetch<ContratistaPublic[]>(`/obras-contratos/empresas?skip=${skip}&limit=${limit}`),

  createEmpresa: (payload: ContratistaCreatePayload) =>
    apiFetch<ContratistaPublic>('/obras-contratos/empresas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  desactivarEmpresa: (id_contratista: number) =>
    apiFetch<ContratistaPublic>(`/obras-contratos/empresas/${id_contratista}/desactivar`, {
      method: 'PATCH',
    }),

  // --- Auditoría ---
  getAuditoria: (skip = 0, limit = 50) =>
    apiFetch<AuditoriaLogPublic[]>(`/usuarios-accesos/auditoria?skip=${skip}&limit=${limit}`),
};
