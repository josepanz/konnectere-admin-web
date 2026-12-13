import { Badge } from '@konnectere/ui';
import type { ReactNode } from 'react';
import type { FieldDiff } from '../../api/audit-types';
import { useAdminT } from '../../i18n/use-admin-t';
import { diffRows, formatDiffValue, type DiffRow } from '../../lib/diff';
import type { DiffMode } from './diff-mode-toggle';

const REMOVED = 'bg-red-500/10 text-red-800 dark:text-red-300';
const ADDED = 'bg-green-500/10 text-green-800 dark:text-green-300';
const KIND_VARIANT = {
  added: 'success',
  removed: 'destructive',
  changed: 'info',
  redacted: 'warning',
} as const;

function Mono({ children }: { children: ReactNode }) {
  return <code className="font-mono text-xs break-all whitespace-pre-wrap">{children}</code>;
}

function UnifiedRows({ rows }: { rows: DiffRow[] }) {
  const t = useAdminT();
  return (
    <ul className="m-0 list-none p-0">
      {rows.flatMap((row) => {
        const lines: ReactNode[] = [];
        if (row.hasBefore && row.kind !== 'added') {
          lines.push(
            <li key={`${row.path}-del`} className={`flex gap-2 px-3 py-0.5 ${REMOVED}`}>
              <span aria-hidden="true">−</span>
              <span className="sr-only">{t('diff.removed')}: </span>
              <Mono>
                {row.path}: {formatDiffValue(row.before)}
              </Mono>
            </li>,
          );
        }
        if (row.hasAfter && row.kind !== 'removed') {
          lines.push(
            <li key={`${row.path}-add`} className={`flex gap-2 px-3 py-0.5 ${ADDED}`}>
              <span aria-hidden="true">+</span>
              <span className="sr-only">{t('diff.added')}: </span>
              <Mono>
                {row.path}: {formatDiffValue(row.after)}
              </Mono>
            </li>,
          );
        }
        return lines;
      })}
    </ul>
  );
}

function SplitRows({ rows }: { rows: DiffRow[] }) {
  const t = useAdminT();
  return (
    <table className="w-full table-fixed border-collapse text-left">
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="w-1/4 px-3 py-1 font-medium">
            {t('diff.path')}
          </th>
          <th scope="col" className="px-3 py-1 font-medium">
            {t('diff.before')}
          </th>
          <th scope="col" className="px-3 py-1 font-medium">
            {t('diff.after')}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.path} className="align-top">
            <th scope="row" className="px-3 py-0.5 font-normal">
              <Mono>{row.path}</Mono>
            </th>
            <td className={`px-3 py-0.5 ${row.hasBefore ? REMOVED : ''}`}>
              {row.hasBefore ? <Mono>{formatDiffValue(row.before)}</Mono> : null}
            </td>
            <td className={`px-3 py-0.5 ${row.hasAfter ? ADDED : ''}`}>
              {row.hasAfter ? <Mono>{formatDiffValue(row.after)}</Mono> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RedactedBody({ mode }: { mode: DiffMode }) {
  const t = useAdminT();
  const hidden = <span className="font-mono text-xs">{t('diff.redacted')}</span>;
  if (mode === 'unified') {
    return <p className="m-0 px-3 py-1">{hidden}</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-px px-3 py-1">
      <div>{hidden}</div>
      <div>{hidden}</div>
    </div>
  );
}

/**
 * Diff de un campo: cabecera con el nombre y el tipo de cambio, y el detalle por hoja (objetos y arrays anidados
 * se recorren por ruta). Un campo redactado nunca muestra valores: sólo `••• (oculto)`.
 */
export function FieldDiffView({ diff, mode }: { diff: FieldDiff; mode: DiffMode }) {
  const t = useAdminT();
  const rows = diff.kind === 'redacted' ? [] : diffRows(diff);
  const changed = rows.filter((r) => r.kind !== 'unchanged');
  const unchangedCount = rows.length - changed.length;
  return (
    <section
      aria-label={`${t('diff.field')} ${diff.field}`}
      data-kind={diff.kind}
      className="overflow-hidden rounded-md border"
    >
      <header className="flex items-center justify-between gap-2 border-b bg-muted/50 px-3 py-1.5">
        <code className="font-mono text-sm font-medium">{diff.field}</code>
        <Badge variant={KIND_VARIANT[diff.kind]}>{t(`diff.kind.${diff.kind}`)}</Badge>
      </header>
      {diff.kind === 'redacted' ? (
        <RedactedBody mode={mode} />
      ) : mode === 'unified' ? (
        <UnifiedRows rows={changed} />
      ) : (
        <SplitRows rows={changed} />
      )}
      {unchangedCount > 0 ? (
        <p className="m-0 border-t px-3 py-1 text-xs text-muted-foreground">
          {t('diff.unchanged', { count: unchangedCount })}
        </p>
      ) : null}
    </section>
  );
}

/** Lista de diffs por campo de un cambio (o de una comparación de versiones). */
export function ChangeDiff({ fields, mode }: { fields: FieldDiff[]; mode: DiffMode }) {
  const t = useAdminT();
  if (fields.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('diff.noFields')}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {fields.map((f) => (
        <FieldDiffView key={f.field} diff={f} mode={mode} />
      ))}
    </div>
  );
}
