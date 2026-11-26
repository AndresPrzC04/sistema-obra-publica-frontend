import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserRole, UserSession } from '../types/obra.types';
import { BUSINESS_CONSTANTS } from '../utils/businessRules';
import { apiFetch, TOKEN_STORAGE_KEY } from '../services/api';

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

interface RolUsuarioResponse {
  id_rol_usuario: number;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
}

interface MiPerfilResponse {
  id_usuario: number;
  id_rol_usuario?: number;
  nombre_completo: string;
  correo: string;
  activo?: boolean;
  rol?: string | RolUsuarioResponse | null;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expira_en_minutos?: number;
  id_usuario: number;
  nombre_completo: string;
  correo: string;
  rol: string;
}

function normalizeUserRole(rol: string | RolUsuarioResponse | null | undefined): UserRole {
  const raw = typeof rol === 'string' ? rol : rol?.nombre ?? '';
  return raw.trim().toUpperCase() as UserRole;
}

interface AuthContextType {
  user: UserSession | null;
  sessionExpired: boolean;
  appearance: Appearance;
  setAppearance: (appearance: Appearance) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  login: (correo: string, password: string) => Promise<UserRole>;
  logout: (expired?: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSession | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [prefs, setPrefs] = useState<A11yPrefs>(readInitialPrefs);
  const { appearance, highContrast } = prefs;

  // Restaura la sesión si existe un token vigente en localStorage.
  useEffect(() => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return;

    let cancelled = false;

    const restoreSession = async () => {
      try {
        const data = await apiFetch<MiPerfilResponse>('/usuarios-accesos/mi-perfil', {
          method: 'GET',
        });
        if (cancelled) return;

        const rol = normalizeUserRole(data.rol);
        if (!rol) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setUser(null);
          return;
        }

        setUser({
          id: data.id_usuario,
          nombre: data.nombre_completo,
          correo: data.correo,
          rol,
          area: '',
          obrasAsignadas: [],
        });
      } catch {
        if (cancelled) return;
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setUser(null);
      }
    };

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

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

  const logout = (expired = false) => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setSessionExpired(expired);
    setUser(null);
  };

  useEffect(() => {
    if (!user) return;
    let timer = setTimeout(() => logout(true), BUSINESS_CONSTANTS.SESSION_TIMEOUT_MS);

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => logout(true), BUSINESS_CONSTANTS.SESSION_TIMEOUT_MS);
    };

    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    return () => {
      clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [user]);

  const login = async (correo: string, password: string): Promise<UserRole> => {
    const body = new URLSearchParams({
      username: correo.trim().toLowerCase(),
      password,
    });

    const data = await apiFetch<TokenResponse>('/usuarios-accesos/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    const rol = normalizeUserRole(data.rol);
    localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
    setSessionExpired(false);
    setUser({
      id: data.id_usuario,
      nombre: data.nombre_completo,
      correo: data.correo,
      rol,
      area: '',
      obrasAsignadas: [],
    });

    return rol;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionExpired,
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
