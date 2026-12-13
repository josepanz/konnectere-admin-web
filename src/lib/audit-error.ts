import { ProblemError } from '@konnectere/contracts';
import type { TFunction } from '@konnectere/ui';

/**
 * Mensaje para un error de `/audit/*` (§9.1): 503 = fuente no disponible (con el id de la fuente si viene en el
 * problem+json), 403 = sin permiso, 404 = no existe (`notFoundKey` da el texto propio de cada pantalla),
 * 400 = petición inválida. Cualquier otro caso: error de carga genérico.
 */
export function auditErrorMessage(
  error: unknown,
  t: TFunction,
  notFoundKey = 'audit.error.notFound',
): string {
  if (!(error instanceof ProblemError)) return t('common.loadError');
  switch (error.status) {
    case 503: {
      const source = (error.problem as { source?: unknown }).source;
      return typeof source === 'string'
        ? t('audit.error.unavailableSource', { source })
        : t('audit.error.unavailable');
    }
    case 403:
      return t('audit.error.forbidden');
    case 404:
      return t(notFoundKey);
    case 400:
      return t('audit.error.badRequest');
    default:
      return t('common.loadError');
  }
}
