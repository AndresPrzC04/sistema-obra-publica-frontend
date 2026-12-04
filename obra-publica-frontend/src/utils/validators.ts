/**
 * Utilidades compartidas de validación reutilizable en formularios y reglas de negocio.
 */

export interface ValidationResult {
  valido: boolean;
  error?: string;
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const RFC_REGEX = /^([A-ZÑ&]{3,4})(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z0-9]{3}$/;
export const MAX_TWO_DECIMALS_REGEX = /^\d+(\.\d{1,2})?$/;

/**
 * Valida formato básico de correo electrónico.
 */
export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim().toLowerCase());
}

export function validarCorreo(email: string): ValidationResult {
  const clean = email.trim().toLowerCase();
  if (!clean) {
    return { valido: false, error: 'Captura un correo electrónico.' };
  }
  if (!isValidEmail(clean)) {
    return { valido: false, error: 'Captura un correo electrónico válido.' };
  }
  return { valido: true };
}

/**
 * Valida RFC mexicano de 12 caracteres (Persona Moral) o 13 caracteres (Persona Física).
 */
export function validarRFC(rfc: string): ValidationResult {
  const clean = rfc.trim().toUpperCase();
  if (clean.length < 12 || clean.length > 13) {
    return {
      valido: false,
      error:
        'El RFC debe tener exactamente 12 caracteres (Persona Moral) o 13 caracteres (Persona Física).',
    };
  }

  if (!RFC_REGEX.test(clean)) {
    return {
      valido: false,
      error:
        'Formato de RFC inválido (ej. TORM850412AB3 o CNO9804128A3). Requerido para la firma electrónica.',
    };
  }

  return { valido: true };
}

/**
 * Valida que una cadena numérica contenga como máximo 2 decimales (sin notación científica ni negativos).
 */
export function hasMaxTwoDecimals(raw: string): boolean {
  return MAX_TWO_DECIMALS_REGEX.test(raw.trim());
}

/**
 * Valida un monto numérico mayor o igual a 0.
 */
export function validarMontoNoNegativo(
  value: number | string,
  label = 'El monto'
): ValidationResult {
  const raw = typeof value === 'string' ? value.trim() : String(value);
  const num = Number(raw);
  if (!raw || Number.isNaN(num) || !Number.isFinite(num) || num < 0) {
    return {
      valido: false,
      error: `${label} debe ser un número mayor o igual a $0.00 MXN.`,
    };
  }
  return { valido: true };
}

/**
 * Valida un monto numérico estrictamente mayor a 0.
 */
export function validarMontoPositivo(
  value: number | string,
  label = 'El monto'
): ValidationResult {
  const raw = typeof value === 'string' ? value.trim() : String(value);
  const num = Number(raw);
  if (!raw || Number.isNaN(num) || !Number.isFinite(num) || num <= 0) {
    return {
      valido: false,
      error: `${label} debe ser mayor a $0.00 MXN.`,
    };
  }
  return { valido: true };
}

/**
 * Valida un porcentaje de avance (0 a 100 con máximo 2 decimales).
 */
export function validarPorcentajeAvance(raw: string): ValidationResult {
  const clean = raw.trim();
  if (!clean) {
    return { valido: false, error: 'Captura el porcentaje de avance.' };
  }
  if (!hasMaxTwoDecimals(clean)) {
    return {
      valido: false,
      error: 'Captura un porcentaje válido con un máximo de 2 decimales (ej. 12.50).',
    };
  }
  const num = Number(clean);
  if (Number.isNaN(num) || num < 0 || num > 100) {
    return {
      valido: false,
      error: 'El porcentaje de avance debe estar entre 0 y 100.',
    };
  }
  return { valido: true };
}

/**
 * Valida que la fecha de fin no sea anterior a la fecha de inicio.
 */
export function validarRangoFechas(
  fechaInicio: string,
  fechaFin: string,
  options?: { inicioLabel?: string; finLabel?: string }
): ValidationResult {
  const inicioLabel = options?.inicioLabel ?? 'fecha de inicio';
  const finLabel = options?.finLabel ?? 'fecha de fin';

  if (!fechaInicio.trim()) {
    return { valido: false, error: `Selecciona la ${inicioLabel}.` };
  }
  if (!fechaFin.trim()) {
    return { valido: false, error: `Selecciona la ${finLabel}.` };
  }
  if (fechaFin < fechaInicio) {
    return {
      valido: false,
      error: `La ${finLabel} no puede ser anterior a la ${inicioLabel}.`,
    };
  }
  return { valido: true };
}
