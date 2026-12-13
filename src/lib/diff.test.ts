import { describe, expect, it } from 'vitest';
import type { DataChange, FieldDiff } from '../api/audit-types';
import {
  changeVersionLabel,
  diffRows,
  fieldStats,
  formatDiffValue,
  groupChanges,
  jsonEqual,
  versionRange,
} from './diff';
import { buildLogsUrl, formatRelative } from './relative-time';

const f = (field: string, kind: FieldDiff['kind'], before: unknown, after: unknown): FieldDiff => ({
  field,
  kind,
  before,
  after,
});

describe('diffRows', () => {
  it('campo agregado: sólo "después"', () => {
    const [row] = diffRows(f('phone', 'added', null, '+595'));
    expect(row).toMatchObject({ path: 'phone', kind: 'added', hasBefore: false, hasAfter: true });
  });

  it('campo removido: sólo "antes"', () => {
    const [row] = diffRows(f('nick', 'removed', 'Cuqui', null));
    expect(row).toMatchObject({ kind: 'removed', hasBefore: true, hasAfter: false });
  });

  it('campo cambiado escalar', () => {
    const [row] = diffRows(f('email', 'changed', 'a', 'b'));
    expect(row).toMatchObject({ kind: 'changed', before: 'a', after: 'b' });
  });

  it('JSON anidado: una fila por hoja con ruta y marca lo que no cambió', () => {
    const rows = diffRows(
      f(
        'address',
        'changed',
        { city: 'A', geo: { lat: 1, lng: 2 } },
        { city: 'B', geo: { lat: 1, lng: 3 } },
      ),
    );
    expect(rows.map((r) => [r.path, r.kind])).toEqual([
      ['address.city', 'changed'],
      ['address.geo.lat', 'unchanged'],
      ['address.geo.lng', 'changed'],
    ]);
  });

  it('claves agregadas y quitadas dentro de un objeto', () => {
    const rows = diffRows(f('meta', 'changed', { a: 1, b: 2 }, { a: 1, c: 3 }));
    expect(rows.map((r) => [r.path, r.kind])).toEqual([
      ['meta.a', 'unchanged'],
      ['meta.b', 'removed'],
      ['meta.c', 'added'],
    ]);
  });

  it('arrays: por índice, con elementos agregados y quitados', () => {
    const rows = diffRows(f('tags', 'changed', ['vip', 'nuevo'], ['vip', 'recurrente', 'b2b']));
    expect(rows.map((r) => [r.path, r.kind])).toEqual([
      ['tags[0]', 'unchanged'],
      ['tags[1]', 'changed'],
      ['tags[2]', 'added'],
    ]);
    const shrink = diffRows(f('tags', 'changed', ['a', 'b'], ['a']));
    expect(shrink.at(-1)).toMatchObject({ path: 'tags[1]', kind: 'removed' });
  });

  it('un campo agregado con objeto se despliega en hojas agregadas', () => {
    const rows = diffRows(f('geo', 'added', null, { lat: 1, tags: ['x'] }));
    expect(rows.map((r) => [r.path, r.kind])).toEqual([
      ['geo.lat', 'added'],
      ['geo.tags[0]', 'added'],
    ]);
  });

  it('contenedores vacíos y cambios de tipo son hojas', () => {
    expect(diffRows(f('o', 'changed', {}, {}))[0]).toMatchObject({ kind: 'unchanged' });
    expect(diffRows(f('a', 'changed', [], ['x']))[0]).toMatchObject({
      path: 'a[0]',
      kind: 'added',
    });
    expect(diffRows(f('t', 'changed', { a: 1 }, [1]))).toHaveLength(1);
    expect(diffRows(f('t', 'changed', null, 5))[0]).toMatchObject({ kind: 'changed' });
  });
});

describe('utilidades de diff', () => {
  it('jsonEqual compara estructuras', () => {
    expect(jsonEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(jsonEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(jsonEqual([1], [1, 2])).toBe(false);
    expect(jsonEqual(null, undefined)).toBe(false);
  });

  it('formatDiffValue', () => {
    expect(formatDiffValue('x')).toBe('"x"');
    expect(formatDiffValue(null)).toBe('null');
    expect(formatDiffValue(undefined)).toBe('');
    expect(formatDiffValue({ a: 1 })).toBe('{"a":1}');
  });

  it('fieldStats por tipo', () => {
    expect(fieldStats(f('a', 'added', null, 1))).toEqual({ additions: 1, deletions: 0 });
    expect(fieldStats(f('a', 'removed', 1, null))).toEqual({ additions: 0, deletions: 1 });
    expect(fieldStats(f('a', 'changed', 1, 2))).toEqual({ additions: 1, deletions: 1 });
    expect(fieldStats(f('a', 'redacted', null, null))).toEqual({ additions: 1, deletions: 1 });
  });

  it('versionRange y changeVersionLabel', () => {
    expect(versionRange(3, 4)).toBe('v3 → v4');
    expect(versionRange(0, 1)).toBe('v1');
    expect(changeVersionLabel({ version: 4 } as DataChange)).toBe('v3 → v4');
    expect(changeVersionLabel({ version: 1 } as DataChange)).toBe('v1');
  });
});

describe('groupChanges', () => {
  const change = (id: string, recordId: string, version: number, fields: FieldDiff[]) =>
    ({ id, source: 's', module: 'm', table: 't', recordId, version, fields }) as DataChange;

  it('agrupa por registro con resumen y rango de versiones', () => {
    const groups = groupChanges([
      change('1', 'a', 4, [f('x', 'changed', 1, 2), f('y', 'added', null, 1)]),
      change('2', 'b', 2, [f('z', 'removed', 1, null)]),
      change('3', 'a', 3, [f('x', 'changed', 0, 1)]),
    ]);
    expect(groups).toHaveLength(2);
    const [a, b] = groups;
    expect(a).toMatchObject({
      recordId: 'a',
      fieldsTouched: 2,
      additions: 3,
      deletions: 2,
      fromVersion: 2,
      toVersion: 4,
    });
    expect(a?.changes.map((c) => c.id)).toEqual(['1', '3']);
    expect(b).toMatchObject({ recordId: 'b', additions: 0, deletions: 1 });
  });
});

describe('relative-time', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  it('fecha relativa en es/en', () => {
    expect(formatRelative('2026-12-12T09:00:00Z', 'es', now)).toBe('hace 3 horas');
    expect(formatRelative('2026-12-10T12:00:00Z', 'en', now)).toBe('2 days ago');
    expect(formatRelative('2026-12-12T11:59:30Z', 'en', now)).toBe('30 seconds ago');
    expect(formatRelative('nope', 'es', now)).toBe('—');
  });
  it('arma el link a logs sólo con plantilla y traza', () => {
    expect(buildLogsUrl('https://l/?q={traceId}', 'a b')).toBe('https://l/?q=a%20b');
    expect(buildLogsUrl('', 'a')).toBeUndefined();
    expect(buildLogsUrl('https://l/{traceId}', undefined)).toBeUndefined();
  });
});
