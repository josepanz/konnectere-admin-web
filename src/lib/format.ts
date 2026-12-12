/** Fecha y hora local legible; `—` si no hay valor o no es válida. */
export function formatDateTime(value: string | null | undefined, locale = 'es'): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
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
