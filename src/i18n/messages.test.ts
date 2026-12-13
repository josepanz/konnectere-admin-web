import { describe, expect, it } from 'vitest';
import { adminMessages } from './messages';

const { es, en } = adminMessages.messages;
const placeholders = (text: string): string[] =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

describe('catálogo admin', () => {
  it('es y en tienen exactamente las mismas claves', () => {
    expect(Object.keys(en!).sort()).toEqual(Object.keys(es!).sort());
  });

  it('es y en usan los mismos placeholders en cada clave', () => {
    for (const key of Object.keys(es!)) {
      expect(placeholders(en![key]!), key).toEqual(placeholders(es![key]!));
    }
  });

  it('no hay textos vacíos', () => {
    for (const locale of ['es', 'en']) {
      for (const [key, value] of Object.entries(adminMessages.messages[locale]!)) {
        expect(value.trim(), `${locale}:${key}`).not.toBe('');
      }
    }
  });
});
