import { apiDownloadBlob } from '../services/api';

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Descarga la carátula de estimación en formato Excel (.xlsx) generada exclusivamente
 * por FastAPI en GET /estimaciones/{id_estimacion}/exportar-excel (RF-SUPT-03).
 */
export async function exportarEstimacionExcel(
  idEstimacion: number,
  fileName?: string
): Promise<{ endpoint: string; fileName: string }> {
  if (!Number.isInteger(idEstimacion) || idEstimacion <= 0) {
    throw new Error('Identificador de estimación inválido para exportar a Excel.');
  }

  const endpoint = `/estimaciones/${idEstimacion}/exportar-excel`;
  const { blob, fileName: serverFileName } = await apiDownloadBlob(endpoint, {
    headers: {
      Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  });

  const resolvedFileName =
    fileName?.trim() || serverFileName || `estimacion_${idEstimacion}.xlsx`;

  triggerBlobDownload(blob, resolvedFileName);
  return { endpoint, fileName: resolvedFileName };
}
