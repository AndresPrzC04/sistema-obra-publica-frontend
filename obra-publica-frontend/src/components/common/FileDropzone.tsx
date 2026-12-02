import React, { useRef, useState } from 'react';
import { Upload, FileText, Image as ImageIcon, X, AlertTriangle } from 'lucide-react';
import { BUSINESS_CONSTANTS, validarArchivo } from '../../utils/businessRules';

interface FileDropzoneProps {
  files: File[];
  onChange: (files: File[]) => void;
  maxFiles?: number;
  minFiles?: number;
  accept?: string;
  imagesOnly?: boolean;
  disabled?: boolean;
  helperText?: string;
}

const MAX_FILES_HARD_CAP = 6; // RNF-REN-01 / RNF-USA-05: máximo 6 archivos por carga
const MAX_SINGLE_FILE_BYTES = BUSINESS_CONSTANTS.MAX_FILE_SIZE_BYTES; // 10 MB por archivo
const MAX_BATCH_BYTES = 60 * 1024 * 1024; // 60 MB máximo por carga múltiple

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.scr',
  '.pif',
  '.sh',
  '.bash',
  '.ps1',
  '.vbs',
  '.vbe',
  '.js',
  '.jse',
  '.mjs',
  '.cjs',
  '.jar',
  '.dll',
  '.sys',
  '.app',
  '.dmg',
  '.php',
  '.py',
  '.rb',
]);

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

function parseAcceptedExtensions(accept: string, imagesOnly: boolean): Set<string> {
  if (imagesOnly) {
    return new Set(['.jpg', '.jpeg', '.png']);
  }
  const exts = accept
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.startsWith('.'));
  return new Set(exts.length > 0 ? exts : ['.pdf', '.jpg', '.jpeg', '.png', '.xml', '.xlsx']);
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  files,
  onChange,
  maxFiles = MAX_FILES_HARD_CAP,
  minFiles = 0,
  accept = '.pdf,.jpg,.jpeg,.png,.xml',
  imagesOnly = false,
  disabled = false,
  helperText,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const effectiveMaxFiles = Math.max(1, Math.min(maxFiles, MAX_FILES_HARD_CAP));
  const acceptedExts = parseAcceptedExtensions(accept, imagesOnly);

  const processFiles = (incomingList: FileList | null) => {
    if (!incomingList || disabled) return;
    setError(null);

    const incoming = Array.from(incomingList);
    const nextFiles = [...files];

    for (const file of incoming) {
      if (nextFiles.length >= effectiveMaxFiles) {
        setError(
          `Límite alcanzado: máximo ${effectiveMaxFiles} archivo(s) permitido(s) por carga (RNF-REN-01).`
        );
        break;
      }

      const ext = getExtension(file.name);
      if (!ext || BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
        setError(
          `Archivo bloqueado por seguridad: "${file.name}" tiene una extensión ejecutable o no permitida (RNF-USA-05).`
        );
        continue;
      }

      if (!acceptedExts.has(ext)) {
        setError(
          `Extensión no permitida en "${file.name}". Formatos admitidos: ${Array.from(
            acceptedExts
          ).join(', ')}.`
        );
        continue;
      }

      if (file.size > MAX_SINGLE_FILE_BYTES) {
        setError(
          `"${file.name}" excede el tamaño máximo permitido de 10 MB por archivo (RNF-REN-01).`
        );
        continue;
      }

      const check = validarArchivo(file);
      if (!check.valido) {
        setError(check.error ?? 'Archivo no permitido.');
        continue;
      }

      const projectedBytes =
        nextFiles.reduce((acc, f) => acc + f.size, 0) + file.size;
      if (projectedBytes > MAX_BATCH_BYTES) {
        setError('La carga acumulada excede el límite máximo de 60 MB (RNF-REN-01).');
        break;
      }

      nextFiles.push(file);
    }

    onChange(nextFiles);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (index: number) => {
    setError(null);
    onChange(files.filter((_, i) => i !== index));
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const missingMinimum = minFiles > 0 && files.length < minFiles;

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          processFiles(e.dataTransfer.files);
        }}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          disabled
            ? 'opacity-60 cursor-not-allowed border-line bg-canvas'
            : dragging
            ? 'border-brand bg-info-bg/50 cursor-pointer'
            : 'border-line-strong hover:border-brand cursor-pointer bg-canvas/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={effectiveMaxFiles > 1}
          accept={imagesOnly ? '.jpg,.jpeg,.png' : accept}
          disabled={disabled}
          onChange={(e) => processFiles(e.target.files)}
          className="hidden"
        />

        <Upload className="w-6 h-6 text-accent mx-auto mb-2" />
        <p className="text-xs font-semibold text-fg">
          Arrastra archivos aquí o haz clic para seleccionar
        </p>
        <p className="text-[11px] text-fg-muted mt-1">
          {helperText ??
            `Formatos: ${Array.from(acceptedExts).join(', ')} · Máx. 10 MB c/u (hasta ${effectiveMaxFiles} archivos · sin ejecutables)`}
        </p>
      </div>

      {missingMinimum && (
        <p className="text-[11px] font-medium text-warn-fg">
          Faltan {minFiles - files.length} archivo(s) para cumplir el mínimo requerido (
          {files.length}/{minFiles}).
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((file, idx) => {
            const isImg = /\.(jpg|jpeg|png)$/i.test(file.name);
            return (
              <li
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface border border-line text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isImg ? (
                    <ImageIcon className="w-4 h-4 text-accent shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-accent shrink-0" />
                  )}
                  <span className="truncate font-medium text-fg">{file.name}</span>
                  <span className="text-[10px] text-fg-muted shrink-0">
                    {formatSize(file.size)}
                  </span>
                </div>
                {!disabled && (
                  <button
                    type="button"
                    aria-label={`Quitar ${file.name}`}
                    onClick={() => handleRemove(idx)}
                    className="p-1 text-fg-muted hover:text-danger-fg cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
