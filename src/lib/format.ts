import type { I18nContextValue } from '@konnectere/ui';

/** Fecha y hora local legible con el `formatDate` de `useI18n`; `—` si no hay valor o no es válida. */
export function formatDateTime(
  value: string | null | undefined,
  formatDate: I18nContextValue['formatDate'],
): string {
  if (!value) return '—';
  return formatDate(value, { dateStyle: 'medium', timeStyle: 'short' }) || '—';
}

/** `datetime-local` (hora local del navegador) -> ISO 8601 UTC; `undefined` si está vacío o inválido. */
export function localInputToIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Nombre visible de un usuario (nombre, usuario o correo). */
export function userLabel(user: {
  displayName: string | null;
  username: string | null;
  email: string | null;
  id: string;
}): string {
  return user.displayName ?? user.username ?? user.email ?? user.id;
}
