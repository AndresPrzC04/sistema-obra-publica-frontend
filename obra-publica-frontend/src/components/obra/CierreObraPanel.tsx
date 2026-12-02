import React, { useState } from 'react';
import {
  FileCheck2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useObra } from '../../context/ObraContext';
import { SatFirmaModal, type SatFirmaPayload } from '../common/SatFirmaModal';
import { useToast } from '../common/ToastProvider';
import {
  obrasService,
  type BackendActaFiniquitoResumen,
} from '../../services/obras.service';

const formatMXN = (amount: number | string | null | undefined) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(Number(amount ?? 0));

export const CierreObraPanel: React.FC = () => {
  const { user } = useAuth();
  const { selectedObra, hasSelectedObra, selectedContrato, updateObraStatus } = useObra();
  const { notifySuccess, notifyError } = useToast();

  const [observaciones, setObservaciones] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actaResult, setActaResult] = useState<BackendActaFiniquitoResumen | null>(null);

  const isResidente = user?.rol === 'RESIDENTE';
  const idObraNum = selectedObra.idObra ?? Number(selectedObra.id);
  const validIdObra = Number.isInteger(idObraNum) && idObraNum > 0;
  const obraFiniquitada =
    selectedObra.estado === 'FINIQUITADA' || actaResult !== null;

  const handleConfirmFiniquito = async (payload: SatFirmaPayload) => {
    if (!validIdObra) {
      throw new Error('Selecciona una obra válida antes de emitir el finiquito.');
    }

    try {
      const resumen = await obrasService.emitirFiniquito(idObraNum, {
        correo_confirmacion: payload.correo_confirmacion,
        password_confirmacion: payload.password_confirmacion,
        observaciones_finiquito: observaciones.trim() || null,
      });

      setActaResult(resumen);
      updateObraStatus(selectedObra.id, 'FINIQUITADA');
      setConfirmOpen(false);
      notifySuccess(
        'Emitir Acta de Recepción Física y Finiquito',
        `Obra #${resumen.id_obra} cerrada correctamente (${resumen.estado_obra}).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo emitir el acta de recepción física y finiquito.';
      notifyError('Emitir Finiquito', msg);
      throw err;
    }
  };

  return (
    <div className="bg-surface border border-line rounded-xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-accent shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-fg">
              Acta de Recepción Física y Finiquito de Obra (RF-RES-05)
            </h2>
            <p className="text-[11px] text-fg-muted">
              Consolida el cierre financiero contractual en POST /obras-contratos/obras/{validIdObra ? idObraNum : '—'}/finiquito con firma SAT del Residente.
            </p>
          </div>
        </div>

        {obraFiniquitada && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-ok-bg text-ok-fg font-semibold text-[11px]">
            <Lock className="w-3.5 h-3.5" />
            <span>Obra Finiquitada</span>
          </span>
        )}
      </div>

      {!hasSelectedObra || !validIdObra ? (
        <p className="text-fg-muted">
          Selecciona una obra válida para consultar o emitir el finiquito.
        </p>
      ) : actaResult ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-ok-bg/50 border border-ok-line text-ok-fg flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-semibold">
                Acta de Recepción Física y Finiquito emitida oficialmente
              </p>
              <p className="text-[11px]">
                Contrato <strong>{actaResult.numero_contrato}</strong> · Estado Obra:{' '}
                <strong>{actaResult.estado_obra}</strong> · Estado Contrato:{' '}
                <strong>{actaResult.estado_contrato}</strong>
              </p>
              <p className="text-[10px] font-mono break-all">
                Sello digital Residente (SAT): {actaResult.sello_digital_residente}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[11px]">
            <div className="p-3 rounded-lg bg-canvas border border-line">
              <span className="text-fg-muted block">Monto original contratado</span>
              <strong className="text-sm text-fg">
                {formatMXN(actaResult.monto_original_contratado)}
              </strong>
            </div>
            <div className="p-3 rounded-lg bg-canvas border border-line">
              <span className="text-fg-muted block">Total ejercido</span>
              <strong className="text-sm text-accent">
                {formatMXN(actaResult.monto_total_ejercido)}
              </strong>
              <span className="text-[10px] text-fg-muted block mt-0.5">
                Ord: {formatMXN(actaResult.monto_ejercido_ordinario)} · Ext:{' '}
                {formatMXN(actaResult.monto_ejercido_extraordinarios)}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-canvas border border-line">
              <span className="text-fg-muted block">Total anticipo amortizado</span>
              <strong className="text-sm text-fg">
                {formatMXN(actaResult.total_anticipo_amortizado)}
              </strong>
            </div>
            <div className="p-3 rounded-lg bg-canvas border border-line">
              <span className="text-fg-muted block">Saldo final liquidado</span>
              <strong className="text-sm text-ok-fg">
                {formatMXN(actaResult.saldo_final_liquidado)}
              </strong>
            </div>
          </div>
        </div>
      ) : obraFiniquitada ? (
        <div className="p-3.5 rounded-lg bg-ok-bg/40 border border-ok-line text-ok-fg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Esta obra ya se encuentra en estado FINIQUITADA y bloqueada para cambios.</span>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-1.5 text-[11px] text-fg-soft">
            <p className="font-semibold text-fg inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-warn-fg" />
              <span>Requisitos validados en servidor antes del cierre (RN-RES-05.1):</span>
            </p>
            <ul className="list-disc pl-5 space-y-0.5 text-fg-muted">
              <li>Aviso de Terminación registrado en bitácora con 6 fotografías firmadas.</li>
              <li>Todas las estimaciones liquidadas (sin estimaciones pendientes de pago).</li>
              <li>Firma electrónica SAT exclusiva del Residente de Obra asignado.</li>
            </ul>
          </div>

          {isResidente ? (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-soft mb-1">
                  Observaciones finales del acta de finiquito (opcional)
                </label>
                <textarea
                  rows={2}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Ej. Recepción física a entera satisfacción sin pendientes técnicos ni financieros."
                  className="w-full px-3 py-2 rounded-lg border border-line-strong bg-canvas"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Emitir y firmar finiquito (SAT)</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-fg-muted">
              Solo el <strong>Residente de Obra</strong> asignado puede emitir y firmar el Acta de
              Recepción Física y Finiquito.
            </p>
          )}
        </div>
      )}

      <SatFirmaModal
        open={confirmOpen}
        title="Firmar Acta de Recepción Física y Finiquito"
        description="Esta acción es irreversible: consolidará el cierre financiero del contrato y cambiará el estado de la obra a FINIQUITADA (RN-RES-05.2)."
        summaryItems={[
          { label: 'Obra', value: `#${selectedObra.id} · ${selectedObra.nombre}` },
          {
            label: 'Contrato',
            value: selectedContrato?.numero_contrato ?? selectedObra.contrato,
          },
          {
            label: 'Monto contrato',
            value: formatMXN(selectedContrato?.monto_contrato ?? selectedObra.presupuestoTotal ?? 0),
          },
        ]}
        confirmLabel="Autorizar y firmar finiquito"
        tone="warning"
        onCancel={() => setConfirmOpen(false)}
        onSign={handleConfirmFiniquito}
      />
    </div>
  );
};
