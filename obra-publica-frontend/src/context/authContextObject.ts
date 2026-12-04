import { createContext } from 'react';
import type { UserRole, UserSession } from '../types/obra.types';

/** Apariencia y contraste son ejes independientes: 2 x 2 = 4 modos. */
export type Appearance = 'claro' | 'oscuro';

export interface AuthContextType {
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

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
