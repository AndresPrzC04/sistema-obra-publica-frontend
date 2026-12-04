import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { FileDropzone } from '../common/FileDropzone';
import { bitacoraService } from '../../services/bitacora.service';
import type { BackendTipoEnsayo } from '../../services/admin.service';
import type { BackendConceptoObra } from '../../services/obras.service';
import { useToast } from '../../hooks/useToast';
import { getTodayLocalISO } from '../../utils/formatters';

interface PruebaCalidadFormCardProps {
  conceptos: BackendConceptoObra[];
  tiposEnsayo: BackendTipoEnsayo[];
  onUploaded: () => Promise<void> | void;
  onError?: (message: string) => void;
}

export const PruebaCalidadFormCard: React.FC<PruebaCalidadFormCardProps> = ({
  conceptos,
  tiposEnsayo,
  onUploaded,
  onError,
}) => {
  const { notifySuccess, notifyError } = useToast();

  const [calConceptoId, setCalConceptoId] = useState('');
  const [calEnsayoId, setCalEnsayoId] = useState('');
  const [calDictamen, setCalDictamen] = useState<'APROBADO' | 'RECHAZADO'>('APROBADO');
  const [calFecha, setCalFecha] = useState(() => getTodayLocalISO());
  const [calValor, setCalValor] = useState('');
  const [calFiles, setCalFiles] = useState<File[]>([]);
  const [calFieldErrors, setCalFieldErrors] = useState<Record<string, string>>({});
  const [savingPrueba, setSavingPrueba] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!calConceptoId) errs.concepto = 'Selecciona un concepto de la obra.';
    if (!calEnsayoId) errs.ensayo = 'Selecciona el tipo de ensayo.';
    if (!calFecha) errs.fecha = 'Selecciona la fecha de muestreo.';
    if (!calValor.trim()) errs.valor = 'Captura el valor obtenido en laboratorio.';
    if (calFiles.length === 0) errs.archivo = 'Adjunta el reporte de laboratorio en PDF.';
    setCalFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingPrueba(true);
    try {
      const created = await bitacoraService.uploadPruebaCalidad({
        idObraConcepto: Number(calConceptoId),
        idTipoEnsayo: Number(calEnsayoId),
        claveDictamen: calDictamen,
        fechaMuestreo: calFecha,
        valorObtenido: calValor.trim(),
        archivo: calFiles[0],
      });
      notifySuccess(
        'Registrar prueba de laboratorio',
        `Prueba (${created.clave_dictamen ?? calDictamen}) registrada con reporte PDF.`
      );
      setCalValor('');
      setCalFiles([]);
      setCalFieldErrors({});
      await onUploaded();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo subir la prueba de laboratorio.';
      onError?.(msg);
      notifyError('Registrar prueba de laboratorio', msg);
    } finally {
      setSavingPrueba(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs"
    >
      <div>
        <h2 className="text-sm font-semibold text-fg">
          Registrar Prueba de Laboratorio
        </h2>
        <p className="text-[11px] text-fg-muted">
          Sube el dictamen PDF de laboratorio; pruebas RECHAZADAS generan advertencias
          automáticas en estimaciones y reportes.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Concepto de obra *
          </label>
          <select
            value={calConceptoId}
            disabled={savingPrueba}
            onChange={(e) => {
              setCalConceptoId(e.target.value);
              setCalFieldErrors((p) => ({ ...p, concepto: '' }));
            }}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
          >
            <option value="">Selecciona concepto</option>
            {conceptos.map((c) => (
              <option key={c.id_obra_concepto} value={String(c.id_obra_concepto)}>
                {c.clave_concepto} · {c.descripcion.slice(0, 50)}
              </option>
            ))}
          </select>
          {calFieldErrors.concepto && (
            <p className="text-[11px] text-danger-fg mt-1">{calFieldErrors.concepto}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Tipo de ensayo *
          </label>
          <select
            value={calEnsayoId}
            disabled={savingPrueba}
            onChange={(e) => {
              setCalEnsayoId(e.target.value);
              setCalFieldErrors((p) => ({ ...p, ensayo: '' }));
            }}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
          >
            <option value="">Selecciona ensayo</option>
            {tiposEnsayo.map((t) => (
              <option key={t.id_tipo_ensayo} value={String(t.id_tipo_ensayo)}>
                {t.clave} · {t.nombre}
              </option>
            ))}
          </select>
          {calFieldErrors.ensayo && (
            <p className="text-[11px] text-danger-fg mt-1">{calFieldErrors.ensayo}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Dictamen *
          </label>
          <select
            value={calDictamen}
            disabled={savingPrueba}
            onChange={(e) => setCalDictamen(e.target.value as 'APROBADO' | 'RECHAZADO')}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
          >
            <option value="APROBADO">APROBADO</option>
            <option value="RECHAZADO">RECHAZADO</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Fecha de muestreo *
          </label>
          <input
            type="date"
            disabled={savingPrueba}
            value={calFecha}
            onChange={(e) => {
              setCalFecha(e.target.value);
              setCalFieldErrors((p) => ({ ...p, fecha: '' }));
            }}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
          {calFieldErrors.fecha && (
            <p className="text-[11px] text-danger-fg mt-1">{calFieldErrors.fecha}</p>
          )}
        </div>
        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Valor obtenido *
          </label>
          <input
            type="text"
            disabled={savingPrueba}
            value={calValor}
            onChange={(e) => {
              setCalValor(e.target.value);
              setCalFieldErrors((p) => ({ ...p, valor: '' }));
            }}
            placeholder="Ej. f'c = 262 kg/cm² (98% Proctor)"
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
          {calFieldErrors.valor && (
            <p className="text-[11px] text-danger-fg mt-1">{calFieldErrors.valor}</p>
          )}
        </div>
      </div>

      <div>
        <FileDropzone
          files={calFiles}
          onChange={(f) => {
            setCalFiles(f);
            setCalFieldErrors((p) => ({ ...p, archivo: '' }));
          }}
          maxFiles={1}
          accept=".pdf"
          disabled={savingPrueba}
          helperText="Adjunta el reporte de laboratorio en PDF (máx. 25 MB) *"
        />
        {calFieldErrors.archivo && (
          <p className="text-[11px] text-danger-fg mt-1">{calFieldErrors.archivo}</p>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={savingPrueba}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
        >
          {savingPrueba && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{savingPrueba ? 'Subiendo prueba...' : 'Registrar prueba PDF'}</span>
        </button>
      </div>
    </form>
  );
};
