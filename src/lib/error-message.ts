import { ProblemError } from '@konnectere/contracts';
import type { Messages } from '../i18n/messages';

/**
 * Texto para el usuario a partir de un error del BFF (problem+json). 501 = operación no soportada; 403 = el
 * usuario no tiene permiso; 502 con `(403)`/`(401)` en el detalle = el proveedor de identidad (p. ej. Keycloak)
 * rechazó a la cuenta de servicio del BFF (el BFF traduce el 401/403 del upstream a 502).
 */
export function errorMessage(error: unknown, t: Messages): string {
  if (error instanceof ProblemError) {
    if (error.status === 501) return t.common.notSupported;
    if (error.status === 403) return t.common.forbiddenAction;
    if (error.status === 502) {
      const detail = error.problem.detail ?? '';
      if (/\(403\)/.test(detail)) return t.common.idpForbidden;
      if (/\(401\)/.test(detail)) return t.common.idpUnauthorized;
    }
    if (error.status >= 400 && error.status < 500 && error.problem.detail) {
      return error.problem.detail;
    }
  }
  return t.common.unexpectedError;
}
