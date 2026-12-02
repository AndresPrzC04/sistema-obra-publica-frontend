import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, Search, Loader2, RefreshCw } from 'lucide-react';
import {
  adminService,
  type BackendAuditoriaLog,
  type BackendUsuario,
} from '../../services/admin.service';
import { useObra } from '../../context/ObraContext';

const PAGE_SIZE = 20; // RNF-REN-03: paginación en servidor con limit=20

function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

export const AdminLogsTab: React.FC = () => {
  const { obras } = useObra();
  const [logs, setLogs] = useState<BackendAuditoriaLog[]>([]);
  const [usuariosById, setUsuariosById] = useState<Record<number, BackendUsuario>>({});
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Mapa auxiliar de usuarios para enriquecer id_usuario -> nombre y rol
  useEffect(() => {
    let cancelled = false;
    adminService
      .listUsuarios()
      .then((list) => {
        if (cancelled) return;
        const map: Record<number, BackendUsuario> = {};
        for (const u of list) {
          map[u.id_usuario] = u;
        }
        setUsuariosById(map);
      })
      .catch(() => {
        // Si es DIRECTIVO (sin permiso de listar usuarios), mostramos el ID de usuario
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchPage = useCallback(async (pageNum: number) => {
    setLoading(true);
    setError(null);
    try {
      const skip = (pageNum - 1) * PAGE_SIZE;
      const data = await adminService.listAuditoria(skip, PAGE_SIZE);
      setLogs(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar la bitácora de auditoría.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const skip = (page - 1) * PAGE_SIZE;

    adminService
      .listAuditoria(skip, PAGE_SIZE)
      .then((data) => {
        if (!cancelled) {
          setLogs(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar la bitácora de auditoría.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page]);

  const obrasById = useMemo(() => {
    const map: Record<number, string> = {};
    for (const o of obras) {
      const num = o.idObra ?? Number(o.id);
      if (Number.isInteger(num) && num > 0) {
        map[num] = `#${num} · ${o.nombre}`;
      }
    }
    return map;
  }, [obras]);

  const enrichedRows = useMemo(() => {
    return logs.map((log) => {
      const u = usuariosById[log.id_usuario];
      return {
        id: log.id_log,
        timestampUtc: formatUtcTimestamp(log.fecha_inicio),
        usuario: u ? u.nombre_completo : `Usuario #${log.id_usuario}`,
        rol: u?.rol?.nombre?.toUpperCase() ?? 'SISTEMA',
        obra: log.id_obra ? (obrasById[log.id_obra] ?? `Obra #${log.id_obra}`) : 'GLOBAL',
        accion: log.accion_nombre || `ACCIÓN #${log.id_accion}`,
        ipOrigen: log.ip_origen ?? '—',
      };
    });
  }, [logs, usuariosById, obrasById]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return enrichedRows;
    return enrichedRows.filter(
      (l) =>
        String(l.id).includes(q) ||
        l.usuario.toLowerCase().includes(q) ||
        l.accion.toLowerCase().includes(q) ||
        l.obra.toLowerCase().includes(q) ||
        l.rol.toLowerCase().includes(q) ||
        l.ipOrigen.toLowerCase().includes(q)
    );
  }, [enrichedRows, query]);

  const hasNextPage = logs.length === PAGE_SIZE;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar página actual por usuario, rol, obra, acción o IP"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line"
          />
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchPage(page)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong bg-surface hover:border-brand text-[11px] font-medium text-fg-soft cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted">
            <ShieldAlert className="w-3.5 h-3.5 text-accent" />
            Registros inmutables (retención ≥ 5 años · RNF-SEG-03)
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchPage(page)}
            className="underline font-medium cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Consultando bitácora de auditoría...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-fg-muted">
            No se encontraron registros de auditoría en la página {page}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-180 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line">
                  <th className="py-3 px-4">ID / Marca UTC</th>
                  <th className="py-3 px-3">Usuario / Rol</th>
                  <th className="py-3 px-3">Obra</th>
                  <th className="py-3 px-3">Acción</th>
                  <th className="py-3 px-4 text-right">IP Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono text-[11px] text-fg-muted whitespace-nowrap">
                      <span className="text-accent font-semibold mr-1.5">#{log.id}</span>
                      {log.timestampUtc}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-medium text-fg">{log.usuario}</span>{' '}
                      <span className="text-[10px] text-accent font-semibold">({log.rol})</span>
                    </td>
                    <td className="py-3 px-3 font-medium">{log.obra}</td>
                    <td className="py-3 px-3 font-mono text-[11px]">{log.accion}</td>
                    <td className="py-3 px-4 text-right font-mono text-[11px] text-fg-muted">
                      {log.ipOrigen}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-line flex items-center justify-between text-xs text-fg-muted">
          <span>
            Página {page} · Mostrando {filtered.length} registro(s) (lote de {PAGE_SIZE} por
            petición)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 1 || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
              className="px-3 py-1.5 rounded-md border border-line-strong text-fg-soft disabled:opacity-40 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={!hasNextPage || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => p + 1);
              }}
              className="px-3 py-1.5 rounded-md border border-line-strong text-fg-soft disabled:opacity-40 hover:bg-subtle cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
