import type { TFunction } from '@konnectere/ui';
import { adminMessages } from './messages';

export const DEFAULT_LOCALE = 'es';

/**
 * Traductor del catálogo `admin` fuera de React (la navegación del manifest se arma antes del render).
 * Cae en el idioma base (`en-US` -> `en`) y luego en `es`. No aplica los overrides del operador.
 */
export function adminText(locale: string): TFunction {
  const base = locale.toLowerCase().split('-')[0] ?? DEFAULT_LOCALE;
  const { messages } = adminMessages;
  return (key, params) => {
    const raw =
      messages[locale]?.[key] ?? messages[base]?.[key] ?? messages[DEFAULT_LOCALE]?.[key] ?? key;
    return raw.replace(/\{(\w+)\}/g, (whole, name: string) =>
      params && name in params ? String(params[name]) : whole,
    );
  };
}
