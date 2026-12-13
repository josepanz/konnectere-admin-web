import { ProblemError } from '@konnectere/contracts';
import type { TFunction } from '@konnectere/ui';

function gatewayMessage(detail: string, t: TFunction): string | undefined {
  if (detail.includes('(403)')) return t('common.idpForbidden');
  if (detail.includes('(401)')) return t('common.idpUnauthorized');
  return undefined;
}

function problemMessage(error: ProblemError, t: TFunction): string | undefined {
  if (error.status === 501) return t('common.notSupported');
  if (error.status === 403) return t('common.forbiddenAction');
  if (error.status === 502) {
    const message = gatewayMessage(error.problem.detail ?? '', t);
    if (message) return message;
  }
  const clientError = error.status >= 400 && error.status < 500;
  return clientError && error.problem.detail ? error.problem.detail : undefined;
}

/**
 * Texto para el usuario a partir de un error del BFF (problem+json). 501 = operación no soportada; 403 = el
 * usuario no tiene permiso; 502 con `(403)`/`(401)` en el detalle = el proveedor de identidad (p. ej. Keycloak)
 * rechazó a la cuenta de servicio del BFF (el BFF traduce el 401/403 del upstream a 502).
 */
export function errorMessage(error: unknown, t: TFunction): string {
  const message = error instanceof ProblemError ? problemMessage(error, t) : undefined;
  return message ?? t('common.unexpectedError');
}
