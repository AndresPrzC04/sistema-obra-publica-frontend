import React, { useMemo, useState } from 'react';
import { BookOpen, X, ShieldAlert, Loader2, Camera } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FileDropzone } from '../common/FileDropzone';
import { useToast } from '../common/ToastProvider';
import {
  bitacoraService,
  type BackendBitacoraNota,
} from '../../services/bitacora.service';
import type { BackendTipoNotaBitacora } from '../../services/admin.service';
import type { BackendConceptoObra } from '../../services/obras.service';

interface BitacoraNotaModalProps {
  open: boolean;
  idObra: number;
  tiposNota: BackendTipoNotaBitacora[];
  conceptos: BackendConceptoObra[];
  editingNota?: BackendBitacoraNota | null;
  onClose: () => void;
  onSaved: (nota: BackendBitacoraNota, mode: 'create' | 'edit') => void;
}

const SUPERVISOR_EXCLUDED_NOTE_CLAVES = new Set([
  'APERTURA',
  'CIERRE',
  'SUSPENSION',
  'SUSPENSION_TEMPORAL',
  'REANUDACION',
  'AVISO_TERMINACION',
]);

const ROLE_ALLOWED_NOTE_CLAVES: Record<string, Set<string>> = {
  RESIDENTE: new Set([
    'APERTURA',
    'ORDEN_TRABAJO',
    'AUTORIZACION_ADICIONALES',
    'AUTORIZACION_ADICIONAL',
    'SUSPENSION_TEMPORAL',
    'SUSPENSION',
    'REANUDACION',
    'CIERRE',
  ]),
  SUPERINTENDENTE: new Set([
    'SOLICITUD',
    'INCIDENTE_OPERATIVO',
    'RESPUESTA',
    'AVISO_TERMINACION',
  ]),
};

function resolveMinFotosNota(claveTipoNota: string): number {
  const upper = claveTipoNota.trim().toUpperCase();
  return upper.includes('TERMINACION') ? 6 : 0;
}

const FALLBACK_TIPOS: readonly { clave: string; nombre: string; min_imagenes: number }[] = [
  { clave: 'SEGUIMIENTO', nombre: 'Seguimiento de Obra', min_imagenes: 0 },
  { clave: 'APERTURA', nombre: 'Nota de Apertura de Bitácora', min_imagenes: 0 },
  { clave: 'ORDEN_TRABAJO', nombre: 'Orden de Trabajo', min_imagenes: 0 },
  { clave: 'SOLICITUD', nombre: 'Solicitud Técnica', min_imagenes: 0 },
  { clave: 'INCIDENTE_OPERATIVO', nombre: 'Incidente Operativo', min_imagenes: 0 },
  { clave: 'INCIDENCIA_CAMPO', nombre: 'Incidencia en Campo', min_imagenes: 0 },
  { clave: 'ACUERDO_JUNTA', nombre: 'Acuerdo de Junta', min_imagenes: 0 },
  { clave: 'DICTAMEN_CALIDAD', nombre: 'Dictamen de Calidad', min_imagenes: 0 },
  { clave: 'RESPUESTA', nombre: 'Respuesta Técnica', min_imagenes: 0 },
  { clave: 'AVISO_TERMINACION', nombre: 'Aviso de Terminación (6 fotos)', min_imagenes: 6 },
  { clave: 'SUSPENSION_TEMPORAL', nombre: 'Suspensión Temporal', min_imagenes: 0 },
  { clave: 'REANUDACION', nombre: 'Reanudación de Obra', min_imagenes: 0 },
  { clave: 'AUTORIZACION_ADICIONALES', nombre: 'Autorización de Volúmenes Adicionales', min_imagenes: 0 },
  { clave: 'CIERRE', nombre: 'Nota de Cierre de Bitácora', min_imagenes: 0 },
];

const BitacoraNotaModalInner: React.FC<Omit<BitacoraNotaModalProps, 'open'>> = ({
  idObra,
  tiposNota,
  conceptos,
  editingNota = null,
  onClose,
  onSaved,
}) => {
  const { user } = useAuth();
  const { notifySuccess, notifyError } = useToast();
  const isEditing = editingNota !== null;

  const availableTypes = useMemo(() => {
    const base =
      tiposNota.length > 0
        ? tiposNota.map((t) => ({
            clave: t.clave,
            nombre: t.nombre,
            min_imagenes: t.min_imagenes,
          }))
        : [...FALLBACK_TIPOS];

    if (isEditing || !user) return base;

    if (user.rol === 'SUPERVISOR') {
      const filtered = base.filter(
        (t) => !SUPERVISOR_EXCLUDED_NOTE_CLAVES.has(t.clave.trim().toUpperCase())
      );
      return filtered.length > 0 ? filtered : base;
    }

    const roleSet = ROLE_ALLOWED_NOTE_CLAVES[user.rol];
    if (roleSet) {
      const filtered = base.filter((t) => roleSet.has(t.clave.trim().toUpperCase()));
      return filtered.length > 0 ? filtered : base;
    }

    return base;
  }, [tiposNota, isEditing, user]);

  const [claveTipoNota, setClaveTipoNota] = useState(
    editingNota?.clave_tipo_nota ?? availableTypes[0]?.clave ?? 'SEGUIMIENTO'
  );
  const [asunto, setAsunto] = useState(editingNota?.asunto ?? '');
  const [descripcion, setDescripcion] = useState(editingNota?.descripcion ?? '');
  const [idConceptoAdicional, setIdConceptoAdicional] = useState('');
  const [cantidadAdicional, setCantidadAdicional] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [pieFoto, setPieFoto] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isAvisoTerminacion = claveTipoNota.toUpperCase().includes('TERMINACION');
  const isAdicional = claveTipoNota.toUpperCase().includes('ADICIONAL');
  const minFotosRequeridas = resolveMinFotosNota(claveTipoNota);
  const existingFotosCount = isEditing ? editingNota.evidencias.length : 0;
  const totalFotosCount = existingFotosCount + files.length;

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!asunto.trim()) {
      errs.asunto = 'El asunto de la nota es obligatorio.';
    }
    if (descripcion.trim().length < 10) {
      errs.descripcion = 'Captura una descripción técnica de al menos 10 caracteres.';
    }
    if (!isEditing && isAdicional) {
      if (!idConceptoAdicional) {
        errs.concepto = 'Selecciona el concepto al que se autoriza volumen adicional.';
      }
      const cant = Number(cantidadAdicional);
      if (Number.isNaN(cant) || cant <= 0) {
        errs.cantidad = 'La cantidad adicional debe ser mayor a 0.';
      }
    }
    if (minFotosRequeridas > 0 && totalFotosCount < minFotosRequeridas) {
      errs.files = `Esta nota requiere al menos ${minFotosRequeridas} fotografías adjuntas (${totalFotosCount} / ${minFotosRequeridas} fotos mínimas).`;
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    const opName = isEditing ? 'Editar nota de bitácora' : 'Crear nota de bitácora';
    try {
      let savedNota: BackendBitacoraNota;

      if (isEditing && editingNota) {
        savedNota = await bitacoraService.updateNota(editingNota.id_nota, {
          asunto: asunto.trim(),
          descripcion: descripcion.trim(),
        });
      } else {
        savedNota = await bitacoraService.createNota({
          id_obra: idObra,
          clave_tipo_nota: claveTipoNota,
          asunto: asunto.trim(),
          descripcion: descripcion.trim(),
          ...(isAdicional && idConceptoAdicional && Number(cantidadAdicional) > 0
            ? {
                id_obra_concepto_adicional: Number(idConceptoAdicional),
                cantidad_adicional_autorizada: Number(cantidadAdicional),
              }
            : {}),
        });
      }

      if (files.length > 0) {
        await bitacoraService.uploadEvidencias({
          archivos: files,
          idNota: savedNota.id_nota,
          descripcionPieFoto: pieFoto.trim() || undefined,
        });
      }

      notifySuccess(
        opName,
        isEditing
          ? `Nota #${savedNota.consecutivo_nota} actualizada correctamente.`
          : `Nota #${savedNota.consecutivo_nota} registrada (0/3 firmas).`
      );
      onSaved(savedNota, isEditing ? 'edit' : 'create');
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la nota de bitácora en el servidor.';
      setSubmitError(msg);
      notifyError(opName, msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => !isSubmitting && onClose()}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-2xl w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-accent shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-fg">
                {isEditing
                  ? `Editar Nota N.º ${editingNota.consecutivo_nota} (0 firmas)`
                  : 'Nueva Nota de Bitácora Electrónica'}
              </h3>
              <p className="text-[11px] text-fg-muted mt-0.5">
                {isEditing
                  ? 'Solo el autor puede editar la nota mientras no cuente con firmas estampadas.'
                  : 'Se creará sin firmas; los 3 perfiles operativos podrán estampar su firma SAT.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1 text-fg-muted hover:text-fg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Tipo de nota *
            </label>
            <select
              value={claveTipoNota}
              disabled={isEditing || isSubmitting}
              onChange={(e) => setClaveTipoNota(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer disabled:opacity-60"
            >
              {availableTypes.map((t) => (
                <option key={t.clave} value={t.clave}>
                  {t.clave} · {t.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Asunto *
            </label>
            <input
              type="text"
              disabled={isSubmitting}
              value={asunto}
              onChange={(e) => {
                setAsunto(e.target.value);
                if (fieldErrors.asunto) setFieldErrors((p) => ({ ...p, asunto: '' }));
              }}
              placeholder="Ej. Inicio de colado en zapata Z-04"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {fieldErrors.asunto && (
              <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.asunto}</p>
            )}
          </div>
        </div>

        {!isEditing && isAdicional && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-info-bg/30 border border-info-line">
            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Concepto de obra *
              </label>
              <select
                value={idConceptoAdicional}
                disabled={isSubmitting}
                onChange={(e) => setIdConceptoAdicional(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface cursor-pointer"
              >
                <option value="">Selecciona concepto</option>
                {conceptos.map((c) => (
                  <option key={c.id_obra_concepto} value={String(c.id_obra_concepto)}>
                    {c.clave_concepto} · {c.descripcion.slice(0, 60)}
                  </option>
                ))}
              </select>
              {fieldErrors.concepto && (
                <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.concepto}</p>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-fg-soft mb-1">
                Cantidad adicional autorizada *
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                disabled={isSubmitting}
                value={cantidadAdicional}
                onChange={(e) => setCantidadAdicional(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface"
              />
              {fieldErrors.cantidad && (
                <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.cantidad}</p>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Descripción técnica de la nota *
          </label>
          <textarea
            rows={4}
            disabled={isSubmitting}
            value={descripcion}
            onChange={(e) => {
              setDescripcion(e.target.value);
              if (fieldErrors.descripcion) {
                setFieldErrors((p) => ({ ...p, descripcion: '' }));
              }
            }}
            placeholder="Redacta hechos técnicos, frentes de trabajo, instrucciones u observaciones formales..."
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
          {fieldErrors.descripcion && (
            <p className="text-[11px] text-danger-fg mt-1">{fieldErrors.descripcion}</p>
          )}
        </div>

        {/* Evidencias físicas (6 fotos mínimas solo en AVISO_TERMINACION) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-medium text-fg-soft inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-accent" />
              <span>
                Evidencias adjuntas{' '}
                {isAvisoTerminacion
                  ? `(mín. ${minFotosRequeridas} fotos)`
                  : '(opcional)'}
              </span>
            </label>
            {isAvisoTerminacion && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  totalFotosCount >= minFotosRequeridas
                    ? 'bg-ok-bg text-ok-fg'
                    : 'bg-warn-bg text-warn-fg'
                }`}
              >
                <Camera className="w-3 h-3" />
                <span>
                  {totalFotosCount} / {minFotosRequeridas} fotos mínimas
                </span>
              </span>
            )}
          </div>

          <FileDropzone
            files={files}
            onChange={(next) => {
              setFiles(next);
              if (fieldErrors.files) setFieldErrors((p) => ({ ...p, files: '' }));
            }}
            maxFiles={6}
            minFiles={Math.max(0, minFotosRequeridas - existingFotosCount)}
            imagesOnly={isAvisoTerminacion}
            accept=".jpg,.jpeg,.png,.pdf"
            disabled={isSubmitting}
            helperText={
              isAvisoTerminacion
                ? 'Aviso de Terminación: adjunta al menos 6 fotografías JPG o PNG (máx. 25 MB c/u)'
                : 'JPG, PNG o PDF · Máx. 25 MB c/u · Hasta 6 archivos por carga (opcional)'
            }
          />
          {fieldErrors.files && (
            <p className="text-[11px] text-danger-fg">{fieldErrors.files}</p>
          )}

          {files.length > 0 && (
            <input
              type="text"
              disabled={isSubmitting}
              value={pieFoto}
              onChange={(e) => setPieFoto(e.target.value)}
              placeholder="Pie de foto o descripción de la evidencia (opcional)"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-line-strong cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isSubmitting
                ? 'Guardando...'
                : isEditing
                ? 'Guardar cambios'
                : 'Guardar nota'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const BitacoraNotaModal: React.FC<BitacoraNotaModalProps> = ({ open, ...rest }) => {
  if (!open) return null;
  return (
    <BitacoraNotaModalInner
      key={rest.editingNota ? `edit-${rest.editingNota.id_nota}` : 'create-nota'}
      {...rest}
    />
  );
};
