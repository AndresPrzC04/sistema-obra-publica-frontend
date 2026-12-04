import type { ObraStatus, UserRole, UserSession } from '../types/obra.types';
import { validarRFC, type ValidationResult } from './validators';

export { validarRFC, type ValidationResult };

export const BUSINESS_CONSTANTS = {
  SESSION_TIMEOUT_MS: 20 * 60 * 1000, // 20 minutos de inactividad
  MAX_FILE_SIZE_BYTES: 25 * 1024 * 1024, // 25 MB por archivo
  MAX_TOTAL_BATCH_SIZE_BYTES: 150 * 1024 * 1024, // 150 MB en carga multiple (6 x 25 MB)
  MAX_BATCH_FILES: 6, // Hasta 6 documentos/evidencias simultáneas
  ALLOWED_EXTENSIONS: ['.pdf', '.jpg', '.jpeg', '.png', '.xml', '.xlsx'],
  BLOCKED_EXTENSIONS: ['.exe', '.js', '.bat', '.sh', '.cmd', '.ps1', '.php', '.py', '.dll', '.msi'],
  MIN_FOTOS_TERMINACION: 6,
  MIN_PASSWORD_LENGTH: 8,
  MIN_FIRMA_LENGTH: 6,
  PLAZO_REVISION_ESTIMACION_DIAS: 15,
  ALERTA_PREVENTIVA_DIA_INICIO: 10,
  AUTOSAVE_INTERVAL_MS: 30 * 1000,
};

export function validarArchivoExcel(file: File): ValidationResult {
  const fileName = file.name.toLowerCase();
  if (BUSINESS_CONSTANTS.BLOCKED_EXTENSIONS.some((ext) => fileName.endsWith(ext))) {
    return {
      valido: false,
      error: `Archivo bloqueado por seguridad (${file.name}).`,
    };
  }

  if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.csv')) {
    return {
      valido: false,
      error: 'Formato no válido. Solo se admiten archivos Excel (.xlsx) o CSV (.csv).',
    };
  }

  if (file.size > BUSINESS_CONSTANTS.MAX_FILE_SIZE_BYTES) {
    return {
      valido: false,
      error: 'El archivo supera el límite máximo permitido de 25 MB.',
    };
  }

  return { valido: true };
}

export function validarArchivo(file: File): { valido: boolean; error?: string } {
  const fileName = file.name.toLowerCase();

  if (BUSINESS_CONSTANTS.BLOCKED_EXTENSIONS.some((ext) => fileName.endsWith(ext))) {
    return {
      valido: false,
      error: `Archivo bloqueado por seguridad (${file.name}). No se permiten ejecutables ni scripts.`,
    };
  }

  if (!BUSINESS_CONSTANTS.ALLOWED_EXTENSIONS.some((ext) => fileName.endsWith(ext))) {
    return {
      valido: false,
      error: 'Formato no válido. Solo se admiten PDF, JPG, PNG, XML o XLSX.',
    };
  }

  if (file.size > BUSINESS_CONSTANTS.MAX_FILE_SIZE_BYTES) {
    return {
      valido: false,
      error: 'El archivo supera el límite máximo permitido de 25 MB.',
    };
  }

  return { valido: true };
}

// Validación de lote de archivos para carga múltiple
export function validarLoteArchivos(
  files: File[],
  options?: { minFotosAvisoTerminacion?: boolean }
): ValidationResult {
  if (files.length > BUSINESS_CONSTANTS.MAX_BATCH_FILES) {
    return {
      valido: false,
      error: `Se permite un máximo de ${BUSINESS_CONSTANTS.MAX_BATCH_FILES} archivos simultáneos por solicitud.`,
    };
  }

  if(
    options?.minFotosAvisoTerminacion &&
    files.length < BUSINESS_CONSTANTS.MIN_FOTOS_TERMINACION
  ) {
    return {
      valido: false,
      error: `Se requieren al menos ${BUSINESS_CONSTANTS.MIN_FOTOS_TERMINACION} fotos para el aviso de terminación.`,
    };
  }

  let totalBytes = 0;
  for (const file of files) {
    const singleCheck = validarArchivo(file);
    if (!singleCheck.valido) {
      return singleCheck;
    }
    totalBytes += file.size;

    if (options?.minFotosAvisoTerminacion) {
      const lower = file.name.toLowerCase();
      const esImagen =
        lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
      if (!esImagen) {
        return {
          valido: false,
          error: 'Para el aviso de terminación, todos los archivos deben ser imágenes (JPG o PNG).',
        };
      }
    }
  }

  if (totalBytes > BUSINESS_CONSTANTS.MAX_TOTAL_BATCH_SIZE_BYTES) {
    return {
      valido: false,
      error: `El tamaño total de los archivos supera el límite máximo permitido de 150 MB.`,
    };
  }
  return { valido: true };
}

// Candado Físico >= Financiero (RN-DIR-01.6 y RN-SUP-02.2)
export function validarControlPresupuestal(
  avanceFinancieroProyectado: number,
  avanceFisicoReal: number
): boolean {
  return avanceFinancieroProyectado <= avanceFisicoReal;
}

// Progresividad / No retroceso del avance físico
export function validarAvanceFisico(
  nuevoPorcentaje: number,
  avanceAnterior: number
): ValidationResult {
  if (Number.isNaN(nuevoPorcentaje) || nuevoPorcentaje < 0 || nuevoPorcentaje > 100) {
    return {
      valido: false,
      error: 'El porcentaje de avance físico debe ser un número entre 0.00% y 100.00%.',
    };
  }

  if (nuevoPorcentaje < avanceAnterior) {
    return {
      valido: false,
      error: `Inconsistencia de avance físico: el avance (${nuevoPorcentaje}%) no puede ser menor al registrado previamente (${avanceAnterior}%).`,
    };
  }
  return { valido: true };
}

// Validación de cantidad aprobada y observación obligatoria ante recorte
export function validarCantidadAprobada(
  cantidadAprobada: number,
  cantidadEjecutada: number,
  observaciones?: string
): ValidationResult {
  if (cantidadAprobada < 0) {
    return {
      valido: false,
      error: 'La cantidad aprobada no puede ser negativa.',
    };
  }

  if (cantidadAprobada > cantidadEjecutada) {
    return {
      valido: false,
      error: 'La cantidad aprobada no puede exceder la cantidad ejecutada.',
    };
  }

  if (cantidadAprobada < cantidadEjecutada && (!observaciones || !observaciones.trim())) {
    return {
      valido: false,
      error: 'Debe capturar observaciones técnicas obligatorias al aprobar un volumen menor al ejecutado.',
    };
  }

  return { valido: true };
}

// Prohibición de auto-suspensión
export function puedeCambiarEstatusUsuario(
  adminActual: UserSession,
  usuarioObjetivoId: number
): boolean {
  return adminActual.rol === 'ADMINISTRADOR' && adminActual.id !== usuarioObjetivoId;
}

// Estado de permisos operativos según rol y estado de la obra
export function puedeOperarEnObra(
  rol: UserRole,
  estadoObra: ObraStatus,
  accion: 'bitacora' | 'estimacion' | 'generadores' | 'cierre'
): ValidationResult {
  if (rol === 'DIRECTIVO') {
    return {
      valido: false,
      error: 'El rol Directivo opera en modo de consulta (solo lectura).',
    };
  }

  if (estadoObra === 'FINIQUITADA') {
    return {
      valido: false,
      error: 'La obra se encuentra finiquitada; la bitácora y operaciones están cerradas.',
    };
  }

  if (estadoObra === 'EN_CONFIGURACION' || estadoObra === 'ALERTA_VACANTE_OPERATIVA') {
    if (accion === 'bitacora' || accion === 'estimacion' || accion === 'generadores') {
      return {
        valido: false,
        error:
          'Operación bloqueada: la obra está en configuración o tiene una vacante operativa pendiente.',
      };
    }
  }

  if (estadoObra === 'SUSPENDIDA' && accion === 'generadores') {
    return {
      valido: false,
      error: 'El registro de generadores está bloqueado mientras la obra permanezca suspendida.',
    };
  }

  return { valido: true };
}

// Semáforo de plazos de revisión de estimaciones (RF-SUP-06 / RN-SUP-06.2)
export function evaluarPlazoRevisionEstimacion(diasTranscurridos: number): {
  nivel: 'NORMAL' | 'PREVENTIVA' | 'CRITICA';
  mensaje: string;
} {
  if (diasTranscurridos >= BUSINESS_CONSTANTS.PLAZO_REVISION_ESTIMACION_DIAS) {
    return {
      nivel: 'CRITICA',
      mensaje: `Plazo normativo vencido (${diasTranscurridos} días naturales · límite 15 días).`,
    };
  }

  if (diasTranscurridos >= BUSINESS_CONSTANTS.ALERTA_PREVENTIVA_DIA_INICIO) {
    const restantes = BUSINESS_CONSTANTS.PLAZO_REVISION_ESTIMACION_DIAS - diasTranscurridos;
    return {
      nivel: 'PREVENTIVA',
      mensaje: `Alerta preventiva (${diasTranscurridos} días transcurridos · quedan ${restantes} días).`,
    };
  }

  return {
    nivel: 'NORMAL',
    mensaje: `Dentro del plazo de revisión (${diasTranscurridos} de 15 días naturales).`,
  };
}