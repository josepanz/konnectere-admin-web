import { describe, expect, it } from 'vitest';
import { catalogs } from './messages';

type Node = string | readonly string[] | ((...args: never[]) => unknown) | { [key: string]: Node };

/** Invoca cada mensaje parametrizado con argumentos de ejemplo y devuelve cuántos evaluó. */
function exercise(node: Node): number {
  if (typeof node === 'function') {
    const call = node as (...args: unknown[]) => unknown;
    expect(typeof call('a', 'b', 'c')).toBe('string');
    return 1;
  }
  if (typeof node === 'string' || Array.isArray(node)) return 0;
  return Object.values(node as { [key: string]: Node }).reduce(
    (sum, child) => sum + exercise(child),
    0,
  );
}

describe('catálogos de mensajes', () => {
  it.each(Object.keys(catalogs))(
    'el catálogo %s devuelve texto en todos los mensajes parametrizados',
    (locale) => {
      expect(exercise(catalogs[locale] as unknown as Node)).toBeGreaterThan(0);
    },
  );
});
