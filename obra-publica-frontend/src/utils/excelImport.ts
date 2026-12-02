import {
  obrasService,
  type BackendConceptoMaestro,
  type BackendImportacionExcelObra,
} from '../services/obras.service';

/**
 * Envía un archivo Excel (.xlsx) a POST /obras-contratos/obras/{id_obra}/conceptos/importar-excel
 * mediante FormData + apiUpload y devuelve los conteos reales del servidor.
 */
export async function importarConceptosObraExcel(
  idObra: number,
  file: File,
  hoja?: string
): Promise<BackendImportacionExcelObra> {
  if (!Number.isInteger(idObra) || idObra <= 0) {
    throw new Error('Selecciona una obra válida antes de importar el catálogo desde Excel.');
  }
  return obrasService.importConceptosObraExcel(idObra, file, hoja);
}

/**
 * Envía un archivo Excel (.xlsx) a POST /obras-contratos/catalogo-maestro/importar-excel
 * mediante FormData + apiUpload para poblar el catálogo maestro institucional.
 */
export async function importarCatalogoMaestroExcel(
  file: File,
  hoja?: string
): Promise<BackendConceptoMaestro[]> {
  return obrasService.importCatalogoMaestroExcel(file, hoja);
}

export function downloadCatalogoTemplateCsv(): void {
  const headers = [
    'clave_concepto',
    'partida',
    'subpartida',
    'descripcion',
    'unidad',
    'cantidad_presupuestada',
    'precio_unitario',
    'fecha_inicio_programada',
    'fecha_fin_programada',
  ];
  const sampleRows = [
    [
      'E01-099',
      'CIMENTACION',
      'EXCAVACIONES',
      'Excavación y plantilla de concreto en cimentación',
      'M3',
      '250',
      '896.64',
      '2025-02-01',
      '2025-04-15',
    ],
    [
      'E02-105',
      'ESTRUCTURA',
      'COLUMNAS',
      "Armado y colado de columnas de concreto f'c=250 kg/cm²",
      'M3',
      '180',
      '3596.80',
      '2025-04-16',
      '2025-07-10',
    ],
  ];

  const csvContent =
    '\uFEFF' +
    [headers.join(','), ...sampleRows.map((r) => r.map((v) => `"${v}"`).join(','))].join(
      '\n'
    );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla_catalogo_conceptos.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
