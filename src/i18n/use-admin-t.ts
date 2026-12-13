import { useT, type TFunction } from '@konnectere/ui';
import { adminMessages } from './messages';

/** Traductor del namespace `admin` (referencia `adminMessages` para que el catálogo se registre siempre). */
export function useAdminT(): TFunction {
  return useT(adminMessages.ns);
}
