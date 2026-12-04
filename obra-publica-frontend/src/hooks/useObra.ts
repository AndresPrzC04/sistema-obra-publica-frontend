import { useContext } from 'react';
import {
  ObraContext,
  type CatalogoConcepto,
  type NewObraInput,
  type ObraContextValue,
} from '../context/obraContextObject';

export type { CatalogoConcepto, NewObraInput, ObraContextValue };

export function useObra(): ObraContextValue {
  const ctx = useContext(ObraContext);
  if (!ctx) {
    throw new Error('useObra debe utilizarse dentro de un ObraProvider');
  }
  return ctx;
}
