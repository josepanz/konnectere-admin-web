const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** Fecha relativa ("hace 3 horas") en el idioma dado; `—` si el valor no es una fecha válida. */
export function formatRelative(iso: string, locale: string, now: number = Date.now()): string {
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return '—';
  const diffSeconds = Math.round((at - now) / 1000);
  const abs = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, seconds] of UNITS) {
    if (abs >= seconds) return rtf.format(Math.round(diffSeconds / seconds), unit);
  }
  return rtf.format(diffSeconds, 'second');
}

/** Reemplaza `{traceId}` en la plantilla de logs; `undefined` si no hay plantilla o traza. */
export function buildLogsUrl(
  template: string | undefined,
  traceId: string | undefined,
): string | undefined {
  if (!template || !traceId) return undefined;
  return template.replaceAll('{traceId}', encodeURIComponent(traceId));
}
