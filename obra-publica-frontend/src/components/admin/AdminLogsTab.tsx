import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, Search, RefreshCw, Loader2 } from 'lucide-react';
import {
  adminService,
  type AuditoriaLogPublic,
  type ObraPublic,
  type RolUsuarioPublic,
  type UsuarioPublic,
} from '../../services/admin.service';

function formatTimestampUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export const AdminLogsTab: React.FC = () => {
  const [logs, setLogs] = useState<AuditoriaLogPublic[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioPublic[]>([]);
  const [roles, setRoles] = useState<RolUsuarioPublic[]>([]);
  const [obras, setObras] = useState<ObraPublic[]>([]);

  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pageSize = 20; // RNF-REN-03: tamaño de página por defecto de 20

  const loadLogs = useCallback(async (targetPage: number) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const skip = (targetPage - 1) * pageSize;
      const [logsData, usuariosData, rolesData, obrasData] = await Promise.all([
        adminService.getAuditoria(skip, pageSize),
        adminService.getUsuarios().catch(() => [] as UsuarioPublic[]),
        adminService.getRoles().catch(() => [] as RolUsuarioPublic[]),
        adminService.getObras(0, 100).catch(() => [] as ObraPublic[]),
      ]);

      setLogs(logsData);
      setUsuarios(usuariosData);
      setRoles(rolesData);
      setObras(obrasData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la bitácora de auditoría.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs(page);
  }, [page, loadLogs]);

  const roleNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of roles) {
      map.set(r.id_rol_usuario, r.nombre.toUpperCase());
    }
    return map;
  }, [roles]);

  const userInfoMap = useMemo(() => {
    const map = new Map<number, { nombre: string; rol: string }>();
    for (const u of usuarios) {
      const rol = (
        u.rol?.nombre ??
        roleNameMap.get(u.id_rol_usuario) ??
        `ROL_${u.id_rol_usuario}`
      ).toUpperCase();
      map.set(u.id_usuario, { nombre: u.nombre_completo, rol });
    }
    return map;
  }, [usuarios, roleNameMap]);

  const obraNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const o of obras) {
      map.set(o.id_obra, `#${o.id_obra} · ${o.nombre_obra}`);
    }
    return map;
  }, [obras]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) => {
      const uInfo = userInfoMap.get(l.id_usuario);
      const userLabel = uInfo ? `${uInfo.nombre} ${uInfo.rol}` : `usuario ${l.id_usuario}`;
      const obraLabel = l.id_obra
        ? obraNameMap.get(l.id_obra) ?? `obra ${l.id_obra}`
        : 'global';
      const accionLabel = `accion ${l.id_accion} #${l.id_accion}`;
      const ip = l.ip_origen ?? '';
      return (
        userLabel.toLowerCase().includes(q) ||
        obraLabel.toLowerCase().includes(q) ||
        accionLabel.toLowerCase().includes(q) ||
        ip.toLowerCase().includes(q) ||
        String(l.id_log).includes(q)
      );
    });
  }, [logs, query, userInfoMap, obraNameMap]);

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
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-surface border border-line "
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted">
            <ShieldAlert className="w-3.5 h-3.5 text-accent" />
            Registros inmutables (retención ≥ 5 años · RNF-SEG-03)
          </span>
          <button
            type="button"
            onClick={() => void loadLogs(page)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line-strong text-xs text-fg-soft hover:bg-subtle cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-accent ${loading ? 'animate-spin' : ''}`} />
            <span>Recargar</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 p-3 rounded-lg bg-danger-bg border border-danger-line text-danger-fg text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Cargando bitácora de auditoría...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-fg-muted">
            No se encontraron registros de auditoría en esta página.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-180 text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-semibold uppercase text-fg-muted border-b border-line ">
                  <th className="py-3 px-4">ID / Marca UTC</th>
                  <th className="py-3 px-3">Usuario / Rol</th>
                  <th className="py-3 px-3">Obra</th>
                  <th className="py-3 px-3">Acción</th>
                  <th className="py-3 px-4 text-right">IP Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line ">
                {filtered.map((log) => {
                  const uInfo = userInfoMap.get(log.id_usuario);
                  const obraLabel = log.id_obra
                    ? obraNameMap.get(log.id_obra) ?? `Obra #${log.id_obra}`
                    : 'GLOBAL';
                  return (
                    <tr key={log.id_log}>
                      <td className="py-3 px-4 font-mono text-[11px] text-fg-muted">
                        <span className="text-fg font-semibold mr-2">#{log.id_log}</span>
                        {formatTimestampUtc(log.fecha_inicio)}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-fg ">
                          {uInfo?.nombre ?? `Usuario #${log.id_usuario}`}
                        </span>{' '}
                        {uInfo && (
                          <span className="text-[10px] text-accent font-semibold">
                            ({uInfo.rol})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium">{obraLabel}</td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        Acción #{log.id_accion}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[11px] text-fg-muted">
                        {log.ip_origen ?? 'N/D'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-line flex items-center justify-between text-xs text-fg-muted">
          <span>
            Página {page} · {filtered.length} registro(s) mostrado(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-md border border-line-strong text-fg-muted disabled:opacity-50 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={logs.length < pageSize || loading}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-md border border-line-strong text-fg-soft hover:bg-subtle disabled:opacity-50 cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
