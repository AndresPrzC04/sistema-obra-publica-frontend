import { apiGet, apiPatch, apiPost } from './api';

export interface BackendRol {
  id_rol_usuario: number;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
}

export interface BackendUsuario {
  id_usuario: number;
  id_rol_usuario: number;
  nombre_completo: string;
  correo: string;
  rfc?: string | null;
  activo: boolean;
  rol?: BackendRol | null;
}

export interface BackendUsuarioCreate {
  id_rol_usuario: number;
  nombre_completo: string;
  correo: string;
  rfc?: string | null;
  password: string;
  firma_electronica?: string | null;
}

export interface BackendUsuarioUpdate {
  nombre_completo?: string;
  correo?: string;
  rfc?: string | null;
  password?: string;
  firma_electronica?: string | null;
  id_rol_usuario?: number;
}

export interface BackendCorreoAutorizado {
  id_correo_autorizado: number;
  id_contratista?: number | null;
  tipo_registro: 'DOMINIO' | 'CORREO' | string;
  valor: string;
  activo: boolean;
}

export interface BackendCorreoAutorizadoCreate {
  id_contratista?: number | null;
  tipo_registro: 'DOMINIO' | 'CORREO';
  valor: string;
}

export interface BackendObraAsignacion {
  id_asignacion: number;
  id_obra: number;
  id_usuario: number;
  fecha_inicio_asignacion: string;
  fecha_fin_asignacion?: string | null;
  activa?: boolean;
}

export interface BackendObraAsignacionCreate {
  id_obra: number;
  id_usuario: number;
  fecha_inicio_asignacion?: string;
  fecha_fin_asignacion?: string | null;
}

export interface BackendRelevoCreate {
  id_obra: number;
  id_usuario_saliente: number;
  id_usuario_entrante: number;
  fecha_relevo?: string;
}

export interface BackendUnidadMedida {
  id_unidad: number;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface BackendTipoConcepto {
  id_tipo_concepto: number;
  clave: string;
  nombre: string;
  requiere_apu: boolean;
  activo: boolean;
}

export interface BackendTipoEstimacion {
  id_tipo_estimacion: number;
  clave: string;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
}

export interface BackendTipoPoliza {
  id_tipo_poliza: number;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface BackendEstatus {
  id_estatus: number;
  ambito: string;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface BackendTipoNotaBitacora {
  id_tipo_nota: number;
  clave: string;
  nombre: string;
  id_rol_exclusivo?: number | null;
  min_imagenes: number;
  activo: boolean;
}

export interface BackendTipoEnsayo {
  id_tipo_ensayo: number;
  clave: string;
  nombre: string;
  norma_referencia?: string | null;
  activo: boolean;
}

export interface BackendAuditoriaLog {
  id_log: number;
  id_obra?: number | null;
  id_usuario: number;
  id_accion: number;
  accion_nombre?: string | null;
  ip_origen?: string | null;
  fecha_inicio: string;
  fecha_cierre: string;
}

export const adminService = {
  // --- Roles y Usuarios (RF-ADM-01, RF-ADM-02) ---
  listRoles(): Promise<BackendRol[]> {
    return apiGet<BackendRol[]>('/usuarios-accesos/roles');
  },

  listUsuarios(): Promise<BackendUsuario[]> {
    return apiGet<BackendUsuario[]>('/usuarios-accesos/usuarios');
  },

  createUsuario(payload: BackendUsuarioCreate): Promise<BackendUsuario> {
    return apiPost<BackendUsuario>('/usuarios-accesos/usuarios', payload);
  },

  updateUsuario(idUsuario: number, payload: BackendUsuarioUpdate): Promise<BackendUsuario> {
    return apiPatch<BackendUsuario>(`/usuarios-accesos/usuarios/${idUsuario}`, payload);
  },

  suspenderUsuario(idUsuario: number): Promise<unknown> {
    return apiPatch<unknown>(`/usuarios-accesos/usuarios/${idUsuario}/suspender`);
  },

  // --- Diccionario de Correos Autorizados (RNF-SEG-06) ---
  listCorreosAutorizados(options?: {
    id_contratista?: number;
    solo_activos?: boolean;
  }): Promise<BackendCorreoAutorizado[]> {
    const query = new URLSearchParams();
    if (options?.id_contratista !== undefined) {
      query.set('id_contratista', String(options.id_contratista));
    }
    if (options?.solo_activos !== undefined) {
      query.set('solo_activos', String(options.solo_activos));
    }
    const qs = query.toString();
    return apiGet<BackendCorreoAutorizado[]>(
      `/usuarios-accesos/catalogos/correos-autorizados${qs ? `?${qs}` : ''}`
    );
  },

  createCorreoAutorizado(
    payload: BackendCorreoAutorizadoCreate
  ): Promise<BackendCorreoAutorizado> {
    return apiPost<BackendCorreoAutorizado>(
      '/usuarios-accesos/catalogos/correos-autorizados',
      payload
    );
  },

  desactivarCorreoAutorizado(idCorreoAutorizado: number): Promise<BackendCorreoAutorizado> {
    return apiPatch<BackendCorreoAutorizado>(
      `/usuarios-accesos/catalogos/correos-autorizados/${idCorreoAutorizado}/desactivar`
    );
  },

  // --- Asignaciones y Relevos (RF-ADM-03) ---
  listAsignacionesByObra(idObra: number): Promise<BackendObraAsignacion[]> {
    return apiGet<BackendObraAsignacion[]>(`/usuarios-accesos/obras/${idObra}/asignaciones`);
  },

  createAsignacion(payload: BackendObraAsignacionCreate): Promise<BackendObraAsignacion> {
    return apiPost<BackendObraAsignacion>('/usuarios-accesos/asignaciones', payload);
  },

  desvincularAsignacion(idAsignacion: number): Promise<unknown> {
    return apiPatch<unknown>(`/usuarios-accesos/asignaciones/${idAsignacion}/desvincular`);
  },

  ejecutarRelevo(payload: BackendRelevoCreate): Promise<unknown> {
    return apiPost<unknown>('/usuarios-accesos/relevos', payload);
  },

  // --- Catálogos Maestros Institucionales (RF-ADM-05) ---
  listUnidadesMedida(): Promise<BackendUnidadMedida[]> {
    return apiGet<BackendUnidadMedida[]>('/usuarios-accesos/catalogos/unidades-medida');
  },
  createUnidadMedida(payload: { clave: string; nombre: string }): Promise<BackendUnidadMedida> {
    return apiPost<BackendUnidadMedida>('/usuarios-accesos/catalogos/unidades-medida', payload);
  },
  desactivarUnidadMedida(idUnidad: number): Promise<BackendUnidadMedida> {
    return apiPatch<BackendUnidadMedida>(
      `/usuarios-accesos/catalogos/unidades-medida/${idUnidad}/desactivar`
    );
  },

  listTiposConcepto(): Promise<BackendTipoConcepto[]> {
    return apiGet<BackendTipoConcepto[]>('/usuarios-accesos/catalogos/tipos-concepto');
  },
  createTipoConcepto(payload: {
    clave: string;
    nombre: string;
    requiere_apu: boolean;
  }): Promise<BackendTipoConcepto> {
    return apiPost<BackendTipoConcepto>('/usuarios-accesos/catalogos/tipos-concepto', payload);
  },
  desactivarTipoConcepto(idTipoConcepto: number): Promise<BackendTipoConcepto> {
    return apiPatch<BackendTipoConcepto>(
      `/usuarios-accesos/catalogos/tipos-concepto/${idTipoConcepto}/desactivar`
    );
  },

  listTiposEstimacion(): Promise<BackendTipoEstimacion[]> {
    return apiGet<BackendTipoEstimacion[]>('/usuarios-accesos/catalogos/tipos-estimacion');
  },
  createTipoEstimacion(payload: {
    clave: string;
    nombre: string;
    descripcion?: string;
  }): Promise<BackendTipoEstimacion> {
    return apiPost<BackendTipoEstimacion>('/usuarios-accesos/catalogos/tipos-estimacion', payload);
  },
  desactivarTipoEstimacion(idTipoEstimacion: number): Promise<BackendTipoEstimacion> {
    return apiPatch<BackendTipoEstimacion>(
      `/usuarios-accesos/catalogos/tipos-estimacion/${idTipoEstimacion}/desactivar`
    );
  },

  listTiposPoliza(): Promise<BackendTipoPoliza[]> {
    return apiGet<BackendTipoPoliza[]>('/usuarios-accesos/catalogos/tipos-poliza');
  },
  createTipoPoliza(payload: { clave: string; nombre: string }): Promise<BackendTipoPoliza> {
    return apiPost<BackendTipoPoliza>('/usuarios-accesos/catalogos/tipos-poliza', payload);
  },
  desactivarTipoPoliza(idTipoPoliza: number): Promise<BackendTipoPoliza> {
    return apiPatch<BackendTipoPoliza>(
      `/usuarios-accesos/catalogos/tipos-poliza/${idTipoPoliza}/desactivar`
    );
  },

  listEstatus(ambito?: string): Promise<BackendEstatus[]> {
    const qs = ambito ? `?ambito=${encodeURIComponent(ambito)}` : '';
    return apiGet<BackendEstatus[]>(`/usuarios-accesos/catalogos/estatus${qs}`);
  },
  createEstatus(payload: {
    ambito: string;
    clave: string;
    nombre: string;
  }): Promise<BackendEstatus> {
    return apiPost<BackendEstatus>('/usuarios-accesos/catalogos/estatus', payload);
  },
  desactivarEstatus(idEstatus: number): Promise<BackendEstatus> {
    return apiPatch<BackendEstatus>(
      `/usuarios-accesos/catalogos/estatus/${idEstatus}/desactivar`
    );
  },

  listTiposNotaBitacora(): Promise<BackendTipoNotaBitacora[]> {
    return apiGet<BackendTipoNotaBitacora[]>('/usuarios-accesos/catalogos/tipos-nota-bitacora');
  },

  listTiposEnsayo(): Promise<BackendTipoEnsayo[]> {
    return apiGet<BackendTipoEnsayo[]>('/usuarios-accesos/catalogos/tipos-ensayo');
  },

  // --- Auditoría (RNF-SEG-03 / RNF-REN-03) ---
  listAuditoria(skip = 0, limit = 20): Promise<BackendAuditoriaLog[]> {
    const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    return apiGet<BackendAuditoriaLog[]>(`/usuarios-accesos/auditoria?${params.toString()}`);
  },
};
