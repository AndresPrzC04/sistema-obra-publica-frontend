/**
 * Utilidades compartidas de formateo (moneda MXN, fechas locales sin desfase UTC y porcentajes).
 */

export interface FormatMXNOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/**
 * Formatea un valor numérico o cadena como moneda mexicana (MXN).
 */
export function formatMXN(
  amount: number | string | null | undefined,
  options?: FormatMXNOptions
): string {
  const num = Number(amount ?? 0);
  const safeNum = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: options?.minimumFractionDigits,
    maximumFractionDigits: options?.maximumFractionDigits ?? 2,
  }).format(safeNum);
}

/**
 * Formatea montos grandes de forma compacta para tarjetas resumen (ej. "$12.5 M").
 */
export function formatMontoCompacto(monto: number): string {
  const safeNum = Number.isFinite(monto) ? monto : 0;
  if (safeNum >= 1_000_000) {
    return `$${(safeNum / 1_000_000).toFixed(1)} M`;
  }
  return formatMXN(safeNum, { maximumFractionDigits: 0 });
}

/**
 * Formatea un valor porcentual con precisión controlada (por defecto 2 decimales).
 */
export function formatPercent(
  value: number | string | null | undefined,
  decimals = 2
): string {
  const num = Number(value ?? 0);
  const safeNum = Number.isFinite(num) ? num : 0;
  return `${safeNum.toFixed(decimals)}%`;
}

/**
 * Devuelve la fecha actual en zona horaria local en formato YYYY-MM-DD (sin desfase UTC).
 */
export function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parsea una fecha YYYY-MM-DD o ISO completo evitando el desfase de un día por UTC.
 */
function parseLocalDate(isoOrDate: string | Date): Date | null {
  if (isoOrDate instanceof Date) {
    return Number.isNaN(isoOrDate.getTime()) ? null : isoOrDate;
  }
  const trimmed = isoOrDate.trim();
  if (!trimmed) return null;

  // Fecha calendario pura YYYY-MM-DD: construir en hora local para evitar desfase UTC
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const localDate = new Date(year, month - 1, day);
    return Number.isNaN(localDate.getTime()) ? null : localDate;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formatea una fecha calendario (YYYY-MM-DD) o marca temporal en fecha legible local (es-MX)
 * sin desfase UTC.
 */
export function formatDateLocal(
  isoOrDate: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!isoOrDate) return '—';
  const parsed = parseLocalDate(isoOrDate);
  if (!parsed) return typeof isoOrDate === 'string' ? isoOrDate : '—';

  return parsed.toLocaleDateString(
    'es-MX',
    options ?? {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }
  );
}

/**
 * Formatea una marca temporal ISO a fecha y hora local legible (es-MX), evitando desfase UTC
 * en fechas calendario puras o medianoche (00:00:00).
 */
export function formatDateTimeLocal(
  isoOrDate: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!isoOrDate) return '—';
  if (isoOrDate instanceof Date) {
    if (Number.isNaN(isoOrDate.getTime())) return '—';
    return isoOrDate.toLocaleString(
      'es-MX',
      options ?? {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }
    );
  }

  const trimmed = isoOrDate.trim();
  if (!trimmed) return '—';

  const dateOnlyOrMidnight =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      trimmed
    );
  if (dateOnlyOrMidnight) {
    const localDate = new Date(
      Number(dateOnlyOrMidnight[1]),
      Number(dateOnlyOrMidnight[2]) - 1,
      Number(dateOnlyOrMidnight[3])
    );
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('es-MX', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      });
    }
  }

  const naiveDateTime = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const parsed =
    naiveDateTime && !hasExplicitTz
      ? new Date(
          Number(naiveDateTime[1]),
          Number(naiveDateTime[2]) - 1,
          Number(naiveDateTime[3]),
          Number(naiveDateTime[4]),
          Number(naiveDateTime[5]),
          Number(naiveDateTime[6] ?? 0)
        )
      : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleString(
    'es-MX',
    options ?? {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }
  );
}
