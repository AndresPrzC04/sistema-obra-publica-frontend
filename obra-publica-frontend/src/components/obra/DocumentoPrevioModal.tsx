import React, { useState } from 'react';
import { Loader2, ShieldAlert, Upload, X } from 'lucide-react';
import { FileDropzone } from '../common/FileDropzone';
import {
  obrasService,
  type BloqueDocumentoPrevio,
} from '../../services/obras.service';
import { useToast } from '../../hooks/useToast';

export interface ChecklistDocumentoPrevioOption {
  id_tipo_doc: number;
  clave: string;
  nombre: string;
  bloque: BloqueDocumentoPrevio | string;
}

export interface BloqueDocPrevioMeta {
  key: BloqueDocumentoPrevio;
  label: string;
  desc: string;
}

interface DocumentoPrevioModalProps {
  open: boolean;
  idObra: number | null;
  initialTipoId: string;
  bloques: readonly BloqueDocPrevioMeta[];
  checklistItems: ChecklistDocumentoPrevioOption[];
  onClose: () => void;
  onUploaded: () => Promise<void> | void;
}

const DocumentoPrevioModalInner: React.FC<Omit<DocumentoPrevioModalProps, 'open'>> = ({
  idObra,
  initialTipoId,
  bloques,
  checklistItems,
  onClose,
  onUploaded,
}) => {
  const { notifySuccess, notifyError } = useToast();

  const [previoTipoId, setPrevioTipoId] = useState(initialTipoId);
  const [previoObservaciones, setPrevioObservaciones] = useState('');
  const [previoFiles, setPrevioFiles] = useState<File[]>([]);
  const [previoFieldErrors, setPrevioFieldErrors] = useState<Record<string, string>>({});
  const [previoSubmitError, setPrevioSubmitError] = useState<string | null>(null);
  const [uploadingPrevio, setUploadingPrevio] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idObra) return;
    setPrevioSubmitError(null);

    const errs: Record<string, string> = {};
    const idTipoNum = Number(previoTipoId);
    if (!previoTipoId || !Number.isInteger(idTipoNum) || idTipoNum <= 0) {
      errs.tipo = 'Selecciona el tipo de documento previo.';
    }
    if (previoFiles.length === 0) {
      errs.archivo = 'Adjunta un archivo PDF, JPG o PNG (máx. 25 MB).';
    }
    setPrevioFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setUploadingPrevio(true);
    try {
      const formData = new FormData();
      formData.append('id_tipo_doc', String(idTipoNum));
      if (previoObservaciones.trim()) {
        formData.append('observaciones', previoObservaciones.trim());
      }
      formData.append('archivo', previoFiles[0]);

      const uploaded = await obrasService.uploadDocumentoPrevio(idObra, formData);
      notifySuccess(
        'Subir documento previo',
        `"${uploaded.nombre_original}" cargado en ${uploaded.nombre_tipo_doc}.`
      );
      await onUploaded();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el documento previo en el servidor.';
      setPrevioSubmitError(msg);
      notifyError('Subir documento previo', msg);
    } finally {
      setUploadingPrevio(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => !uploadingPrevio && onClose()}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 shadow-xl space-y-4 text-xs max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-accent" />
            <div>
              <h3 className="text-sm font-semibold text-fg">
                Subir documento previo al inicio de obra
              </h3>
              <p className="text-[11px] text-fg-muted">
                Adjunta un comprobante o documento referencial para el expediente de arranque.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={uploadingPrevio}
            onClick={onClose}
            aria-label="Cerrar"
            className="text-fg-muted hover:text-fg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Tipo de documento previo *
          </label>
          <select
            value={previoTipoId}
            disabled={uploadingPrevio}
            onChange={(e) => {
              setPrevioTipoId(e.target.value);
              setPrevioFieldErrors((p) => ({ ...p, tipo: '' }));
            }}
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas cursor-pointer"
          >
            <option value="">Selecciona un documento del checklist...</option>
            {bloques.map((bloque) => {
              const opts = checklistItems.filter(
                (i) => i.bloque.toUpperCase() === bloque.key
              );
              if (opts.length === 0) return null;
              return (
                <optgroup key={bloque.key} label={bloque.label}>
                  {opts.map((opt) => (
                    <option key={opt.id_tipo_doc} value={String(opt.id_tipo_doc)}>
                      {opt.nombre} ({opt.clave})
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
          {previoFieldErrors.tipo && (
            <p className="text-[11px] text-danger-fg mt-1">{previoFieldErrors.tipo}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Archivo físico (PDF, JPG o PNG · máx. 25 MB) *
          </label>
          <FileDropzone
            files={previoFiles}
            onChange={(f) => {
              setPrevioFiles(f);
              setPrevioFieldErrors((p) => ({ ...p, archivo: '' }));
            }}
            maxFiles={1}
            accept=".pdf,.jpg,.jpeg,.png"
            disabled={uploadingPrevio}
            helperText="Formatos permitidos: .pdf, .jpg, .jpeg, .png · Máx. 25 MB"
          />
          {previoFieldErrors.archivo && (
            <p className="text-[11px] text-danger-fg mt-1">{previoFieldErrors.archivo}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-fg-soft mb-1">
            Observaciones (opcional)
          </label>
          <textarea
            rows={2}
            disabled={uploadingPrevio}
            value={previoObservaciones}
            onChange={(e) => setPrevioObservaciones(e.target.value)}
            placeholder="Ej. Oficio de autorización de inversión folio 2025-SOP-014."
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
          />
        </div>

        {previoSubmitError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{previoSubmitError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-line">
          <button
            type="button"
            disabled={uploadingPrevio}
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-line-strong font-medium cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={uploadingPrevio}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
          >
            {uploadingPrevio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{uploadingPrevio ? 'Subiendo archivo...' : 'Subir documento'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const DocumentoPrevioModal: React.FC<DocumentoPrevioModalProps> = (props) => {
  if (!props.open) return null;
  return (
    <DocumentoPrevioModalInner
      key={`previo-${props.idObra ?? 'none'}-${props.initialTipoId}`}
      {...props}
    />
  );
};
