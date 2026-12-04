import { useContext } from 'react';
import { AuthContext, type Appearance, type AuthContextType } from '../context/authContextObject';

export type { Appearance, AuthContextType };

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
