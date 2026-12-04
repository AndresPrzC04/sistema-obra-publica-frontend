import React, { useState } from 'react';
import { Banknote, Loader2, ShieldAlert, X } from 'lucide-react';
import {
  estimacionesService,
  type BackendEstimacion,
} from '../../services/estimaciones.service';
import { useToast } from '../../hooks/useToast';
import { getTodayLocalISO } from '../../utils/formatters';
import { validarMontoPositivo } from '../../utils/validators';

function blockNegativeKey(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
  }
}

interface PagoManualModalProps {
  estimacion: BackendEstimacion | null;
  defaultMonto?: number | string | null;
  onClose: () => void;
  onRegistered: (message: string) => Promise<void> | void;
}

const PagoManualModalInner: React.FC<{
  estimacion: BackendEstimacion;
  defaultMonto?: number | string | null;
  onClose: () => void;
  onRegistered: (message: string) => Promise<void> | void;
}> = ({ estimacion, defaultMonto, onClose, onRegistered }) => {
  const { notifySuccess, notifyError } = useToast();

  const [pagoFecha, setPagoFecha] = useState(() => getTodayLocalISO());
  const [pagoMonto, setPagoMonto] = useState(
    String(defaultMonto ?? estimacion.monto_neto)
  );
  const [pagoReferencia, setPagoReferencia] = useState('');
  const [savingPago, setSavingPago] = useState(false);
  const [pagoError, setPagoError] = useState<string | null>(null);
  const [pagoFieldErrors, setPagoFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPagoError(null);

    const monto = Number(pagoMonto);
    const errs: Record<string, string> = {};
    if (!pagoFecha) {
      errs.pagoFecha = 'Selecciona la fecha de pago.';
    }
    const montoCheck = validarMontoPositivo(pagoMonto, 'El monto pagado');
    if (!montoCheck.valido) {
      errs.pagoMonto = montoCheck.error ?? 'El monto pagado debe ser mayor a $0.00 MXN.';
    }
    if (!pagoReferencia.trim()) {
      errs.pagoReferencia = 'Captura la referencia bancaria o folio de transferencia.';
    }
    setPagoFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingPago(true);
    try {
      await estimacionesService.registrarPago({
        id_estimacion: estimacion.id_estimacion,
        folio_estimacion: pagoReferencia.trim(),
        monto_pagado: monto,
        fecha_pago: pagoFecha,
      });
      const msg = `Pago manual registrado (${pagoReferencia.trim()}). La Estimación #${estimacion.numero_estimacion} pasó a LIQUIDADA.`;
      notifySuccess('Registrar pago manual', msg);
      await onRegistered(msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el pago manual en el servidor.';
      setPagoError(msg);
      notifyError('Registrar pago manual', msg);
    } finally {
      setSavingPago(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => !savingPago && onClose()}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs"
      >
        <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-ok-fg" />
            <div>
              <h3 className="text-sm font-semibold text-fg">
                Registrar Pago Manual · Estimación #{estimacion.numero_estimacion}
              </h3>
              <p className="text-[11px] text-fg-muted">
                Registra el pago efectuado para marcar la estimación como LIQUIDADA.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={savingPago}
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1 text-fg-muted hover:text-fg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Fecha de pago *
            </label>
            <input
              type="date"
              disabled={savingPago}
              value={pagoFecha}
              onChange={(e) => {
                setPagoFecha(e.target.value);
                setPagoFieldErrors((p) => ({ ...p, pagoFecha: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {pagoFieldErrors.pagoFecha && (
              <p className="text-[11px] text-danger-fg mt-1">{pagoFieldErrors.pagoFecha}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Monto pagado MXN *
            </label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              disabled={savingPago}
              onKeyDown={blockNegativeKey}
              value={pagoMonto}
              onChange={(e) => {
                setPagoMonto(e.target.value);
                setPagoFieldErrors((p) => ({ ...p, pagoMonto: '' }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
            />
            {pagoFieldErrors.pagoMonto && (
              <p className="text-[11px] text-danger-fg mt-1">{pagoFieldErrors.pagoMonto}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fg-soft mb-1">
              Referencia bancaria / Folio de transferencia *
            </label>
            <input
              type="text"
              disabled={savingPago}
              value={pagoReferencia}
              onChange={(e) => {
                setPagoReferencia(e.target.value);
                setPagoFieldErrors((p) => ({ ...p, pagoReferencia: '' }));
              }}
              placeholder="Ej. SPEI-20251130-004821"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas font-mono"
            />
            {pagoFieldErrors.pagoReferencia && (
              <p className="text-[11px] text-danger-fg mt-1">
                {pagoFieldErrors.pagoReferencia}
              </p>
            )}
          </div>
        </div>

        {pagoError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-bg border border-danger-line text-danger-fg"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{pagoError}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            disabled={savingPago}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-line-strong cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={savingPago}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ok-solid hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold cursor-pointer"
          >
            {savingPago && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{savingPago ? 'Registrando pago...' : 'Confirmar liquidación'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const PagoManualModal: React.FC<PagoManualModalProps> = ({
  estimacion,
  defaultMonto,
  onClose,
  onRegistered,
}) => {
  if (!estimacion) return null;
  return (
    <PagoManualModalInner
      key={`pago-${estimacion.id_estimacion}`}
      estimacion={estimacion}
      defaultMonto={defaultMonto}
      onClose={onClose}
      onRegistered={onRegistered}
    />
  );
};
