import React, { useState } from 'react';
import { Loader2, ShieldAlert, X } from 'lucide-react';
import { FileDropzone } from '../common/FileDropzone';
import {
  estimacionesService,
  type BackendEstimacion,
} from '../../services/estimaciones.service';
import { useToast } from '../../hooks/useToast';
import { validarMontoPositivo } from '../../utils/validators';

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

interface CfdiUploadModalProps {
  estimacion: BackendEstimacion | null;
  onClose: () => void;
  onUploaded: (message: string) => Promise<void> | void;
}

const CfdiUploadModalInner: React.FC<{
  estimacion: BackendEstimacion;
  onClose: () => void;
  onUploaded: (message: string) => Promise<void> | void;
}> = ({ estimacion, onClose, onUploaded }) => {
  const { notifySuccess, notifyError } = useToast();

  const [cfdiUuid, setCfdiUuid] = useState('');
  const [cfdiMonto, setCfdiMonto] = useState(String(estimacion.monto_neto));
  const [cfdiPdfFiles, setCfdiPdfFiles] = useState<File[]>([]);
  const [cfdiXmlFiles, setCfdiXmlFiles] = useState<File[]>([]);
  const [uploadingCfdi, setUploadingCfdi] = useState(false);
  const [cfdiError, setCfdiError] = useState<string | null>(null);
  const [cfdiFieldErrors, setCfdiFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfdiError(null);

    const monto = Number(cfdiMonto);
    const errs: Record<string, string> = {};
    if (!cfdiUuid.trim()) {
      errs.cfdiUuid = 'Captura el Folio Fiscal UUID del comprobante CFDI.';
    }
    const montoCheck = validarMontoPositivo(cfdiMonto, 'El monto de la factura');
    if (!montoCheck.valido) {
      errs.cfdiMonto = montoCheck.error ?? 'El monto de la factura debe ser mayor a $0.00 MXN.';
    }
    if (cfdiPdfFiles.length === 0) {
      errs.cfdiPdf = 'Adjunta el archivo PDF del CFDI.';
    }
    if (cfdiXmlFiles.length === 0) {
      errs.cfdiXml = 'Adjunta el archivo XML timbrado del CFDI.';
    }
    setCfdiFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setUploadingCfdi(true);
    try {
      await estimacionesService.uploadFacturacionCfdi({
        idEstimacion: estimacion.id_estimacion,
        folioFiscalUuid: cfdiUuid.trim(),
        montoFactura: monto,
        archivoPdf: cfdiPdfFiles[0],
        archivoXml: cfdiXmlFiles[0],
      });
      const msg = `Factura CFDI (${cfdiUuid.trim()}) registrada para Estimación #${estimacion.numero_estimacion}. Ya puede registrarse el pago manual.`;
      notifySuccess('Carga de factura CFDI', msg);
      await onUploaded(msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el comprobante fiscal CFDI en el servidor.';
      setCfdiError(msg);
      notifyError('Carga de factura CFDI', msg);
    } finally {
      setUploadingCfdi(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => !uploadingCfdi && onClose()}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs"
      >
        <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
          <div>
            <h3 className="text-sm font-semibold text-fg">
              Subir Factura CFDI · Estimación #{estimacion.numero_estimacion}
            </h3>
            <p className="text-[11px] text-fg-muted mt-0.5">
              Adjunta la representación impresa en PDF y el comprobante XML timbrado.
            </p>
          </div>
          <button
            type="button"
            disabled={uploadingCfdi}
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
              Folio Fiscal UUID *
            </label>
            <input
              type="text"
              disabled={uploadingCfdi}
              value={cfdiUuid}
              onChange={(e) => {
                setCfdiUuid(e.target.value);
                setCfdiFieldErrors((p) => ({ ...p, cfdiUuid: '' }));
              }}
              placeholder="Ej. 550E8400-E29B-41D4-A716-446655440000"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
            />
            {cfdiFieldErrors.cfdiUuid && (
              <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiUuid}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Monto factura MXN *
            </label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              disabled={uploadingCfdi}
              onKeyDown={blockNegativeKey}
              value={cfdiMonto}
              onChange={(e) => {
                setCfdiMonto(e.target.value);
                setCfdiFieldErrors((p) => ({ ...p, cfdiMonto: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {cfdiFieldErrors.cfdiMonto && (
              <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiMonto}</p>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Representación impresa PDF (.pdf) *
            </label>
            <FileDropzone
              files={cfdiPdfFiles}
              onChange={(f) => {
                setCfdiPdfFiles(f);
                setCfdiFieldErrors((p) => ({ ...p, cfdiPdf: '' }));
              }}
              maxFiles={1}
              accept=".pdf"
              helperText="Adjunta el archivo PDF de la factura CFDI"
            />
            {cfdiFieldErrors.cfdiPdf && (
              <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiPdf}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Comprobante fiscal XML (.xml) *
            </label>
            <FileDropzone
              files={cfdiXmlFiles}
              onChange={(f) => {
                setCfdiXmlFiles(f);
                setCfdiFieldErrors((p) => ({ ...p, cfdiXml: '' }));
              }}
              maxFiles={1}
              accept=".xml"
              helperText="Adjunta el archivo XML timbrado ante el SAT"
            />
            {cfdiFieldErrors.cfdiXml && (
              <p className="text-[11px] text-danger-fg mt-1">{cfdiFieldErrors.cfdiXml}</p>
            )}
          </div>
        </div>

        {cfdiError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cfdiError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            disabled={uploadingCfdi}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-line-strong cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={uploadingCfdi}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-semibold cursor-pointer"
          >
            {uploadingCfdi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{uploadingCfdi ? 'Subiendo CFDI...' : 'Registrar CFDI'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const CfdiUploadModal: React.FC<CfdiUploadModalProps> = ({
  estimacion,
  onClose,
  onUploaded,
}) => {
  if (!estimacion) return null;
  return (
    <CfdiUploadModalInner
      key={`cfdi-${estimacion.id_estimacion}`}
      estimacion={estimacion}
      onClose={onClose}
      onUploaded={onUploaded}
    />
  );
};
