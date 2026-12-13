import { useI18n } from '@konnectere/ui';
import { useCallback } from 'react';
import { formatDateTime } from '../lib/format';

/** Formateador de fecha y hora según el idioma activo (`useI18n`); `—` si no hay valor o no es válido. */
export function useFormatDateTime(): (value: string | null | undefined) => string {
  const { formatDate } = useI18n();
  return useCallback((value) => formatDateTime(value, formatDate), [formatDate]);
}
