import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  HardHat,
  ListChecks,
  CalendarClock,
  BookOpen,
  Calculator,
  FolderOpen,
  BarChart3,
  Users,
  Accessibility,
  ChevronDown,
  ChevronUp,
  Bell,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  Clock,
  Sun,
  Moon,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';
import { useAuth, type Appearance } from '../../context/AuthContext';
import { useObra } from '../../context/ObraContext';
import {
  OPERATIONAL_SIGNER_ROLES,
  type OperationalRole,
  type SystemNotification,
} from '../../types/obra.types';
import { StatusBadge } from '../common/StatusBadge';
import { obrasService, type BackendAlertaInterna } from '../../services/obras.service';

interface AppLayoutProps {
  activeSection: string;
  onNavigate: (section: string) => void;
  children: React.ReactNode;
}

const APPEARANCE_OPTIONS: readonly { id: Appearance; name: string; icon: typeof Sun }[] = [
  { id: 'claro', name: 'Claro', icon: Sun },
  { id: 'oscuro', name: 'Oscuro', icon: Moon },
];

function mapBackendAlertSection(tipo: string, isAdmin: boolean): {
  seccionDestino: string;
  categoria: SystemNotification['categoria'];
  titulo: string;
} {
  const upper = tipo.toUpperCase();
  if (upper.includes('VACANTE')) {
    return {
      seccionDestino: isAdmin ? 'admin-obras' : 'mis-obras',
      categoria: 'obra',
      titulo: 'Vacante operativa detectada',
    };
  }
  if (upper.includes('ESTIMACION') || upper.includes('PLAZO')) {
    return {
      seccionDestino: 'estimaciones',
      categoria: 'estimaciones',
      titulo: upper.includes('RECHAZ')
        ? 'Estimación rechazada para subsanación'
        : 'Alerta de plazo en estimación',
    };
  }
  if (upper.includes('PRUEBA') || upper.includes('CALIDAD') || upper.includes('BITACORA')) {
    return {
      seccionDestino: 'bitacora',
      categoria: 'bitacora',
      titulo: upper.includes('PRUEBA')
        ? 'Prueba de laboratorio rechazada'
        : 'Pendiente en Bitácora',
    };
  }
  if (upper.includes('PROGRAMA') || upper.includes('ATRASO') || upper.includes('ACTIVIDAD')) {
    return {
      seccionDestino: 'programa',
      categoria: 'programa',
      titulo: 'Atraso en programa de ejecución',
    };
  }
  return {
    seccionDestino: isAdmin ? 'admin-obras' : 'inicio',
    categoria: 'obra',
    titulo: tipo.replace(/_/g, ' '),
  };
}

function getUserInitials(fullName: string): string {
  const clean = fullName.replace(/^(ing\.|arq\.|lic\.|dr\.)\s+/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeSection,
  onNavigate,
  children,
}) => {
  const {
    user,
    appearance,
    setAppearance,
    highContrast,
    setHighContrast,
    logout,
  } = useAuth();
  const {
    obras,
    selectedObra,
    selectedPolizas,
    pendingBitacoraByRole,
  } = useObra();
  const [accOpen, setAccOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [dismissedAlerts, setDismissedAlertsIds] = useState<string[]>([]);
  const [backendAlertas, setBackendAlertas] = useState<BackendAlertaInterna[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);

  const isAdmin = user?.rol === 'ADMINISTRADOR';
  const isDirectivo = user?.rol === 'DIRECTIVO';

  const fetchAlertasInternas = useCallback(async () => {
    if (!user) return;
    setLoadingAlerts(true);
    try {
      const list = await obrasService.listAlertasInternas();
      setBackendAlertas(list);
    } catch {
      // Si el servicio falla temporalmente, conserva el último listado conocido
    } finally {
      setLoadingAlerts(false);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      return;
    }

    obrasService
      .listAlertasInternas()
      .then((list) => {
        if (!cancelled) {
          setBackendAlertas(list);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackendAlertas([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeSection, selectedObra.id]);

  const missingPolizasTypes = useMemo(() => {
    if (!selectedObra.id) return [];
    const present = new Set(selectedPolizas.map((p) => p.tipo));
    return (['ANTICIPO', 'CUMPLIMIENTO', 'VICIOS_OCULTOS'] as const).filter(
      (t) => !present.has(t)
    );
  }, [selectedPolizas, selectedObra.id]);

  const pendingBitacoraCount = useMemo(() => {
    if (!user) return 0;
    if ((OPERATIONAL_SIGNER_ROLES as readonly string[]).includes(user.rol)) {
      return pendingBitacoraByRole[user.rol as OperationalRole] ?? 0;
    }
    return 0;
  }, [user, pendingBitacoraByRole]);

  const systemAlerts = useMemo<SystemNotification[]>(() => {
    const list: SystemNotification[] = backendAlertas.map((alerta, idx) => {
      const mapped = mapBackendAlertSection(alerta.tipo, isAdmin);
      return {
        id: `api-${alerta.tipo}-${alerta.id_obra}-${alerta.referencia_id ?? idx}`,
        urgente: alerta.severidad === 'ROJA',
        titulo: `${mapped.titulo} · Obra #${alerta.id_obra}`,
        detalle: `${alerta.nombre_obra}: ${alerta.mensaje}`,
        seccionDestino: mapped.seccionDestino,
        categoria: mapped.categoria,
        fecha: alerta.severidad === 'ROJA' ? 'Severidad ROJA' : 'Severidad AMARILLA',
      };
    });

    if (!isAdmin && pendingBitacoraCount > 0) {
      list.push({
        id: `bit-firmas-${user?.rol ?? 'op'}-${selectedObra.id}`,
        urgente: true,
        titulo: `${pendingBitacoraCount} nota(s) de Bitácora por firmar`,
        detalle: `Tienes firmas electrónicas pendientes como ${user?.rol} en Obra #${selectedObra.id} (Multifirma 3/3).`,
        seccionDestino: 'bitacora',
        categoria: 'bitacora',
        fecha: 'Pendiente',
      });
    }

    if (!isAdmin && missingPolizasTypes.length > 0) {
      list.push({
        id: `polizas-falt-${selectedObra.id}`,
        urgente: false,
        titulo: `Faltan ${missingPolizasTypes.length} póliza(s) de fianza`,
        detalle: `Pendiente registrar: ${missingPolizasTypes.join(', ')} en Documentos y Cierre.`,
        seccionDestino: 'cierre',
        categoria: 'cierre',
        fecha: 'Expediente',
      });
    }

    return list.filter((a) => !dismissedAlerts.includes(a.id));
  }, [
    backendAlertas,
    isAdmin,
    pendingBitacoraCount,
    user?.rol,
    selectedObra.id,
    missingPolizasTypes,
    dismissedAlerts,
  ]);

  const badgeBySection = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {
      bitacora: pendingBitacoraCount,
      estimaciones: 0,
      programa: 0,
      cierre: missingPolizasTypes.length,
      'admin-obras': obras.filter((o) => o.estado === 'ALERTA_VACANTE_OPERATIVA').length,
    };

    for (const alerta of backendAlertas) {
      const upper = alerta.tipo.toUpperCase();
      if (upper.includes('ESTIMACION') || upper.includes('PLAZO')) {
        counts.estimaciones += 1;
      } else if (upper.includes('PRUEBA') || upper.includes('CALIDAD') || upper.includes('BITACORA')) {
        counts.bitacora += 1;
      } else if (upper.includes('PROGRAMA') || upper.includes('ATRASO') || upper.includes('ACTIVIDAD')) {
        counts.programa += 1;
      } else if (upper.includes('VACANTE') && isAdmin) {
        counts['admin-obras'] = Math.max(counts['admin-obras'], 1);
      }
    }

    return counts;
  }, [backendAlertas, pendingBitacoraCount, missingPolizasTypes.length, obras, isAdmin]);

  if (!user) return null;

  const navItems = isAdmin
    ? [
        { id: 'admin-usuarios', label: 'Gestión de Usuarios', icon: Users },
        { id: 'admin-obras', label: 'Asignación de Obras', icon: HardHat },
        { id: 'mis-obras', label: 'Obras', icon: HardHat },
        { id: 'cierre', label: 'Contratos, Pólizas y Documentos', icon: FolderOpen },
        { id: 'admin-catalogos', label: 'Catálogos Maestros', icon: ListChecks },
        { id: 'admin-logs', label: 'Logs de Auditoría', icon: BookOpen },
      ]
    : [
        { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
        { id: 'mis-obras', label: 'Mis obras', icon: HardHat },
        { id: 'catalogo', label: 'Catálogo de conceptos', icon: ListChecks },
        { id: 'programa', label: 'Programa de ejecución', icon: CalendarClock },
        { id: 'bitacora', label: 'Bitácora', icon: BookOpen },
        { id: 'estimaciones', label: 'Estimaciones', icon: Calculator },
        { id: 'cierre', label: 'Documentos y Cierre', icon: FolderOpen },
        ...(isDirectivo ? [{ id: 'reportes', label: 'Reportes', icon: BarChart3 }] : []),
      ];

  const handleSelectNav = (id: string) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const handleOpenNotification = (alerta: SystemNotification) => {
    setDismissedAlertsIds((prev) => (prev.includes(alerta.id) ? prev : [...prev, alerta.id]));
    setAlertsOpen(false);
    onNavigate(alerta.seccionDestino);
  };

  return (
    <div className="h-screen w-full overflow-hidden flex bg-canvas text-fg">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 lg:static w-64 h-full bg-sidebar text-sidebar-fg flex flex-col shrink-0 select-none overflow-y-auto transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 flex items-center justify-between border-b border-sidebar-line">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-brand flex items-center justify-center text-white font-bold">
              OB
            </div>
            <div>
              <p className="text-white font-bold leading-tight">OBRA</p>
              <p className="text-xs text-sidebar-muted">Gestión de obra pública</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-sidebar-muted hover:text-white cursor-pointer"
            aria-label="Cerrar menú"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">
            {isAdmin ? 'Administración' : 'Principal'}
          </p>

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const badgeCount = badgeBySection[item.id] ?? 0;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-active-bg text-active-fg'
                    : 'text-sidebar-fg hover:bg-sidebar-hover hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    aria-label={`${badgeCount} pendiente(s)`}
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-warn-solid text-white'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}

          {/* Acordeón de Accesibilidad */}
          <div className="pt-3">
            <button
              type="button"
              onClick={() => setAccOpen(!accOpen)}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-fg hover:bg-sidebar-hover transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Accessibility className="w-4 h-4" />
                Accesibilidad
              </span>
              {accOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {accOpen && (
              <div className="mt-1 mx-1 p-3 rounded-lg bg-sidebar-panel border border-sidebar-line space-y-3 text-xs">
                <div>
                  <p
                    id="a11y-appearance"
                    className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-muted"
                  >
                    Apariencia
                  </p>
                  <div
                    role="group"
                    aria-labelledby="a11y-appearance"
                    className="grid grid-cols-2 gap-1 p-1 rounded-md border border-sidebar-line"
                  >
                    {APPEARANCE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = appearance === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setAppearance(opt.id)}
                          className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded font-medium cursor-pointer ${
                            selected
                              ? 'bg-active-bg text-active-fg'
                              : 'text-sidebar-fg hover:bg-sidebar-hover'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                          {opt.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={highContrast}
                  onClick={() => setHighContrast(!highContrast)}
                  className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-md border border-sidebar-line hover:bg-sidebar-hover text-left cursor-pointer"
                >
                  <span>
                    <span className="block font-semibold text-sidebar-fg">Alto contraste</span>
                    <span className="block text-[11px] text-sidebar-muted">
                      Exteriores · se combina con Claro u Oscuro
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
                      highContrast
                        ? 'bg-active-bg'
                        : 'bg-sidebar-hover border border-sidebar-muted'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${
                        highContrast ? 'left-4.5 bg-active-fg' : 'left-0.5 bg-sidebar-muted'
                      }`}
                    />
                  </span>
                </button>
              </div>
            )}
          </div>
        </nav>

        <div className="p-4 border-t border-sidebar-line text-xs text-sidebar-muted space-y-2">
          <div className="p-2.5 rounded-lg bg-sidebar-panel">
            <p className="text-sidebar-muted text-[10px] uppercase">Espacio de trabajo</p>
            <p className="text-sidebar-fg font-medium">Dirección de Obras</p>
            <p className="text-[11px] text-sidebar-muted">Administración 2024–2027</p>
          </div>
          <button
            type="button"
            onClick={() => logout(false)}
            className="w-full flex items-center gap-2 px-2 py-1.5 text-sidebar-muted hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="h-16 shrink-0 bg-surface border-b border-line px-4 sm:px-6 flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-3 text-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú lateral"
              className="lg:hidden p-1.5 rounded-lg border border-line-strong text-fg-soft cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            {isAdmin && activeSection.startsWith('admin-') ? (
              <span className="font-semibold text-fg-soft truncate">
                Panel de Administración
              </span>
            ) : (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-semibold text-fg-soft truncate">
                  {selectedObra.id
                    ? `${selectedObra.id} · ${selectedObra.nombre}`
                    : 'Portafolio de Obras'}
                </span>
                {selectedObra.id && (
                  <div className="hidden sm:block shrink-0">
                    <StatusBadge status={selectedObra.estado} />
                  </div>
                )}
              </div>
            )}

            {isDirectivo && (
              <span className="hidden xl:inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-subtle text-fg-soft border border-line-strong shrink-0">
                Modo de consulta (Solo lectura)
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            {/* Campana de notificaciones interactiva con contador numérico (RNF-USA-03) */}
            <div className="relative">
              <button
                type="button"
                aria-label={`Notificaciones pendientes (${systemAlerts.length})`}
                onClick={() => setAlertsOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line hover:border-brand text-fg-soft hover:text-fg relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {systemAlerts.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-danger-solid text-white text-[10px] font-bold">
                    {systemAlerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-88 max-w-[92vw] bg-surface border border-line-strong rounded-xl shadow-xl p-3 z-50 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-line">
                    <div>
                      <span className="font-semibold text-fg block">
                        Alertas del sistema ({systemAlerts.length})
                      </span>
                      <span className="text-[10px] text-fg-muted">
                        Haz clic en un aviso para abrir su sección
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={loadingAlerts}
                        onClick={() => void fetchAlertasInternas()}
                        aria-label="Actualizar alertas"
                        className="p-1 rounded text-fg-muted hover:text-accent cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingAlerts ? 'animate-spin' : ''}`} />
                      </button>
                      {systemAlerts.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDismissedAlertsIds((prev) => [
                              ...prev,
                              ...systemAlerts.map((a) => a.id),
                            ])
                          }
                          className="text-[11px] text-accent hover:underline cursor-pointer shrink-0"
                        >
                          Marcar leídas
                        </button>
                      ) : (
                        dismissedAlerts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setDismissedAlertsIds([])}
                            className="text-[11px] text-accent hover:underline cursor-pointer shrink-0"
                          >
                            Mostrar todas
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {systemAlerts.length === 0 ? (
                    <p className="py-5 text-center text-[11px] text-fg-muted">
                      Estás al día · sin notificaciones pendientes por revisar.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {systemAlerts.map((alerta) => (
                        <button
                          key={alerta.id}
                          type="button"
                          onClick={() => handleOpenNotification(alerta)}
                          className={`w-full text-left p-2.5 rounded-lg border transition-colors hover:border-brand cursor-pointer ${
                            alerta.urgente
                              ? 'bg-warn-bg/70 border-warn-line'
                              : 'bg-subtle border-line-strong'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-semibold text-fg">
                              {alerta.urgente ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-warn-fg shrink-0" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                              )}
                              <span>{alerta.titulo}</span>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-fg-muted shrink-0" />
                          </div>
                          <p className="text-[11px] text-fg-muted mt-1">{alerta.detalle}</p>
                          <div className="flex items-center justify-between mt-1.5 text-[10px]">
                            <span className="text-fg-muted">{alerta.fecha}</span>
                            <span className="text-accent font-semibold">Abrir módulo →</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pl-3 border-l border-line-strong">
              <div className="w-8 h-8 rounded-full bg-info-bg text-accent font-bold text-xs flex items-center justify-center">
                {getUserInitials(user.nombre)}
              </div>
              <div className="hidden md:block text-xs">
                <p className="font-semibold text-fg">{user.rol}</p>
                <p className="text-fg-muted">{user.nombre}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-y-auto overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
};
