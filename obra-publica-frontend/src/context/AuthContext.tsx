import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserRole, UserSession } from '../types/obra.types';
import { BUSINESS_CONSTANTS } from '../utils/businessRules';
import {
  apiGet,
  apiPost,
  clearAccessToken,
  getAccessToken,
  onSessionExpired,
  setAccessToken,
} from '../services/api';

interface BackendRolPublic {
  id_rol_usuario: number;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
}

interface BackendUsuarioPublic {
  id_usuario: number;
  id_rol_usuario: number;
  nombre_completo: string;
  correo: string;
  rfc?: string | null;
  activo: boolean;
  rol?: BackendRolPublic | string | null;
}

interface BackendTokenResponse {
  access_token: string;
  token_type: string;
  expira_en_minutos?: number;
  id_usuario: number;
  nombre_completo: string;
  correo: string;
  rol: string;
}

const VALID_ROLES: readonly UserRole[] = [
  'ADMINISTRADOR',
  'DIRECTIVO',
  'RESIDENTE',
  'SUPERVISOR',
  'SUPERINTENDENTE',
];

const ROLE_AREA_FALLBACK: Record<UserRole, string> = {
  ADMINISTRADOR: 'Administración',
  DIRECTIVO: 'Dirección de Obras',
  RESIDENTE: 'Residencia',
  SUPERVISOR: 'Supervisión',
  SUPERINTENDENTE: 'Superintendencia',
};

const INACTIVITY_EXPIRED_MESSAGE =
  'Tu sesión se cerró automáticamente tras 20 minutos de inactividad por seguridad (RNF-SEG-05).';

function normalizeUserRole(rawRole?: string | null): UserRole {
  const upper = (rawRole ?? '').trim().toUpperCase();
  if ((VALID_ROLES as readonly string[]).includes(upper)) {
    return upper as UserRole;
  }
  throw new Error(`Rol de usuario no reconocido por la plataforma: "${rawRole ?? 'SIN_ROL'}".`);
}

function buildUserSession(
  perfil: BackendUsuarioPublic,
  fallbackRole?: string
): UserSession {
  const rawRole =
    typeof perfil.rol === 'string'
      ? perfil.rol
      : perfil.rol?.nombre ?? fallbackRole;
  const rol = normalizeUserRole(rawRole);
  const area =
    typeof perfil.rol === 'object' && perfil.rol?.descripcion
      ? perfil.rol.descripcion
      : ROLE_AREA_FALLBACK[rol];

  return {
    id: perfil.id_usuario,
    nombre: perfil.nombre_completo,
    correo: perfil.correo,
    rol,
    area,
    rfc: perfil.rfc?.trim() || undefined,
    obrasAsignadas: [],
  };
}

/** Apariencia y contraste son ejes independientes: 2 x 2 = 4 modos. */
export type Appearance = 'claro' | 'oscuro';

interface A11yPrefs {
  appearance: Appearance;
  highContrast: boolean;
}

const A11Y_STORAGE_KEY = 'obra.a11y.v1';

const prefersMedia = (query: string): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;

/** Preferencia guardada; si no hay, respeta la del sistema operativo. */
function readInitialPrefs(): A11yPrefs {
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<A11yPrefs>;
      if ((p.appearance === 'claro' || p.appearance === 'oscuro') && typeof p.highContrast === 'boolean') {
        return { appearance: p.appearance, highContrast: p.highContrast };
      }
    }
  } catch {
    // localStorage no disponible o JSON inválido: se usan los valores por defecto
  }
  return {
    appearance: prefersMedia('(prefers-color-scheme: dark)') ? 'oscuro' : 'claro',
    highContrast: prefersMedia('(prefers-contrast: more)'),
  };
}

// Eventos que cuentan como actividad (RNF-SEG-05). Incluye táctil: en tablets
// de campo no se disparan mousemove/keydown al desplazarse o tocar.
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'] as const;

interface AuthContextType {
  user: UserSession | null;
  isInitializing: boolean;
  sessionExpired: boolean;
  sessionExpiredMessage: string | null;
  appearance: Appearance;
  setAppearance: (appearance: Appearance) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  login: (correo: string, password: string) => Promise<UserRole>;
  logout: (expired?: boolean, message?: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSession | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(() => Boolean(getAccessToken()));
  const [sessionExpired, setSessionExpired] = useState(false);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<A11yPrefs>(readInitialPrefs);
  const { appearance, highContrast } = prefs;

  // Aplica las clases al <html> y persiste la preferencia.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', appearance === 'oscuro');
    root.classList.toggle('high-contrast', highContrast);
    try {
      localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify({ appearance, highContrast }));
    } catch {
      // sin persistencia: el modo sigue funcionando en esta sesión
    }
  }, [appearance, highContrast]);

  const setAppearance = (next: Appearance) => setPrefs((p) => ({ ...p, appearance: next }));
  const setHighContrast = (next: boolean) => setPrefs((p) => ({ ...p, highContrast: next }));

  const logout = useCallback((expired = false, message?: string) => {
    clearAccessToken();
    setSessionExpired(expired);
    setSessionExpiredMessage(expired ? (message ?? INACTIVITY_EXPIRED_MESSAGE) : null);
    setUser(null);
  }, []);

  // Reconstruye la sesión al recargar si existe un JWT vigente.
  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      return;
    }

    let cancelled = false;

    const hydrateProfile = async () => {
      try {
        const perfil = await apiGet<BackendUsuarioPublic>('/usuarios-accesos/mi-perfil', {
          skipAuthRedirect: true,
        });
        if (!cancelled) {
          setUser(buildUserSession(perfil));
          setSessionExpired(false);
          setSessionExpiredMessage(null);
        }
      } catch {
        clearAccessToken();
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsInitializing(false);
        }
      }
    };

    void hydrateProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  // Escucha intercepciones HTTP 401 del cliente API y redirige a LoginPage.
  useEffect(() => {
    return onSessionExpired((message) => {
      logout(true, message);
    });
  }, [logout]);

  // Cierre automático por inactividad (RNF-SEG-05).
  useEffect(() => {
    if (!user) return;
    let timer = setTimeout(
      () => logout(true, INACTIVITY_EXPIRED_MESSAGE),
      BUSINESS_CONSTANTS.SESSION_TIMEOUT_MS
    );

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => logout(true, INACTIVITY_EXPIRED_MESSAGE),
        BUSINESS_CONSTANTS.SESSION_TIMEOUT_MS
      );
    };

    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    return () => {
      clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [user, logout]);

  const login = useCallback(async (correo: string, password: string): Promise<UserRole> => {
    const credentials = new URLSearchParams({
      username: correo.trim().toLowerCase(),
      password,
    });

    const tokenResp = await apiPost<BackendTokenResponse>(
      '/usuarios-accesos/login',
      credentials,
      {
        skipAuthRedirect: true,
        skipAuthHeader: true,
      }
    );

    setAccessToken(tokenResp.access_token);

    try {
      const perfil = await apiGet<BackendUsuarioPublic>('/usuarios-accesos/mi-perfil', {
        skipAuthRedirect: true,
      });
      const session = buildUserSession(perfil, tokenResp.rol);
      setSessionExpired(false);
      setSessionExpiredMessage(null);
      setUser(session);
      return session.rol;
    } catch (err) {
      clearAccessToken();
      setUser(null);
      throw err;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isInitializing,
        sessionExpired,
        sessionExpiredMessage,
        appearance,
        setAppearance,
        highContrast,
        setHighContrast,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
};
