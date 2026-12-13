import { useAdminT } from '../../i18n/use-admin-t';

export interface ChangeSummaryProps {
  changes: number;
  fields: number;
  additions: number;
  deletions: number;
}

/** Resumen "N cambios · M campos · +x −y" (verde para lo agregado, rojo para lo quitado). */
export function ChangeSummary({ changes, fields, additions, deletions }: ChangeSummaryProps) {
  const t = useAdminT();
  return (
    <p className="text-sm text-muted-foreground">
      {t(changes === 1 ? 'summary.changeOne' : 'summary.changeMany', { n: changes })}
      {' · '}
      {t(fields === 1 ? 'summary.fieldOne' : 'summary.fieldMany', { n: fields })}
      {' · '}
      <span className="font-medium text-green-700 dark:text-green-400">+{additions}</span>{' '}
      <span className="font-medium text-red-700 dark:text-red-400">−{deletions}</span>
    </p>
  );
}
