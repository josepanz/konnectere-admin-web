import type { DataChange, FieldDiff } from '../api/audit-types';

/** Centinela de "no existe" (distinto de `null`, que es un valor válido). */
const ABSENT = Symbol('absent');

export type DiffRowKind = 'added' | 'removed' | 'changed' | 'unchanged';

/** Una hoja del diff (valor primitivo, o `{}`/`[]` vacío) con su ruta (`address.geo.lat`, `tags[1]`). */
export interface DiffRow {
  path: string;
  kind: DiffRowKind;
  before: unknown;
  after: unknown;
  hasBefore: boolean;
  hasAfter: boolean;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Igualdad estructural de valores JSON. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => jsonEqual(a[k], b[k]));
  }
  return false;
}

function leaf(path: string, before: unknown, after: unknown): DiffRow {
  const hasBefore = before !== ABSENT;
  const hasAfter = after !== ABSENT;
  let kind: DiffRowKind;
  if (!hasBefore) kind = 'added';
  else if (!hasAfter) kind = 'removed';
  else kind = jsonEqual(before, after) ? 'unchanged' : 'changed';
  return {
    path,
    kind,
    before: hasBefore ? before : undefined,
    after: hasAfter ? after : undefined,
    hasBefore,
    hasAfter,
  };
}

function walkObject(path: string, before: unknown, after: unknown, out: DiffRow[]): boolean {
  const b = isPlainObject(before) ? before : {};
  const a = isPlainObject(after) ? after : {};
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  for (const key of keys) {
    walk(`${path}.${key}`, key in b ? b[key] : ABSENT, key in a ? a[key] : ABSENT, out);
  }
  return keys.length > 0;
}

function walkArray(path: string, before: unknown, after: unknown, out: DiffRow[]): boolean {
  const b = Array.isArray(before) ? before : [];
  const a = Array.isArray(after) ? after : [];
  const length = Math.max(b.length, a.length);
  for (let i = 0; i < length; i += 1) {
    walk(`${path}[${i}]`, i < b.length ? b[i] : ABSENT, i < a.length ? a[i] : ABSENT, out);
  }
  return length > 0;
}

/** ¿Ambos lados son del tipo `pred` (o ausentes), y al menos uno existe? */
function sameShape(before: unknown, after: unknown, pred: (v: unknown) => boolean): boolean {
  if (before === ABSENT && after === ABSENT) return false;
  return (before === ABSENT || pred(before)) && (after === ABSENT || pred(after));
}

function walk(path: string, before: unknown, after: unknown, out: DiffRow[]): void {
  if (sameShape(before, after, isPlainObject) && walkObject(path, before, after, out)) return;
  if (sameShape(before, after, Array.isArray) && walkArray(path, before, after, out)) return;
  out.push(leaf(path, before, after));
}

/**
 * Aplana el diff de un campo en filas por hoja, recorriendo objetos y arrays anidados (por clave / por índice).
 * Un campo `added` no tiene "antes" y uno `removed` no tiene "después" (sus `null` no cuentan como valor).
 */
export function diffRows(diff: FieldDiff): DiffRow[] {
  const before: unknown = diff.kind === 'added' ? ABSENT : diff.before;
  const after: unknown = diff.kind === 'removed' ? ABSENT : diff.after;
  const out: DiffRow[] = [];
  walk(diff.field, before, after, out);
  return out;
}

/** Texto de un valor para mostrar en el diff (cadenas entre comillas, resto como JSON). */
export function formatDiffValue(value: unknown): string {
  if (value === undefined) return '';
  return JSON.stringify(value) ?? String(value);
}

export interface ChangeStats {
  additions: number;
  deletions: number;
}

/** `+x −y` de un campo: agregado suma, eliminado resta, cambiado/redactado suman y restan una línea. */
export function fieldStats(field: FieldDiff): ChangeStats {
  if (field.kind === 'added') return { additions: 1, deletions: 0 };
  if (field.kind === 'removed') return { additions: 0, deletions: 1 };
  return { additions: 1, deletions: 1 };
}

export interface ChangeGroup {
  key: string;
  source: string;
  module: string;
  table: string;
  recordId: string;
  /** Más reciente primero. */
  changes: DataChange[];
  fieldsTouched: number;
  additions: number;
  deletions: number;
  fromVersion: number;
  toVersion: number;
}

/** Agrupa cambios por registro (`source/table/recordId`) respetando el orden de aparición del primero de cada grupo. */
export function groupChanges(changes: readonly DataChange[]): ChangeGroup[] {
  const groups = new Map<string, ChangeGroup>();
  for (const change of changes) {
    const key = `${change.source}/${change.table}/${change.recordId}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        source: change.source,
        module: change.module,
        table: change.table,
        recordId: change.recordId,
        changes: [],
        fieldsTouched: 0,
        additions: 0,
        deletions: 0,
        fromVersion: change.version,
        toVersion: change.version,
      };
      groups.set(key, group);
    }
    group.changes.push(change);
  }
  for (const group of groups.values()) {
    group.changes.sort((a, b) => b.version - a.version);
    const touched = new Set<string>();
    for (const change of group.changes) {
      for (const field of change.fields) {
        touched.add(field.field);
        const s = fieldStats(field);
        group.additions += s.additions;
        group.deletions += s.deletions;
      }
    }
    group.fieldsTouched = touched.size;
    group.toVersion = Math.max(...group.changes.map((c) => c.version));
    group.fromVersion = Math.min(...group.changes.map((c) => c.version)) - 1;
  }
  return [...groups.values()];
}

/** Rango de versiones `v3 → v4`; con un alta (desde la v0) sólo `v1`. */
export function versionRange(from: number, to: number): string {
  return from < 1 ? `v${to}` : `v${from} → v${to}`;
}

/** Versión anterior -> versión de un cambio (`v3 → v4`; el alta se muestra `v1`). */
export function changeVersionLabel(change: DataChange): string {
  return versionRange(change.version - 1, change.version);
}
