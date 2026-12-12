import { ProblemError } from '@konnectere/contracts';
import type { Messages } from '../i18n/messages';

/** Texto para el usuario a partir de un error del BFF (problem+json); 501 = operación no soportada. */
export function errorMessage(error: unknown, t: Messages): string {
  if (error instanceof ProblemError) {
    if (error.status === 501) return t.common.notSupported;
    if (error.status >= 400 && error.status < 500 && error.problem.detail) {
      return error.problem.detail;
    }
  }
  return t.common.unexpectedError;
}
