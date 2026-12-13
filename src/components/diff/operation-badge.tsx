import { Badge } from '@konnectere/ui';
import type { DataOperation } from '../../api/audit-types';
import { useAdminT } from '../../i18n/use-admin-t';

const VARIANT = { insert: 'success', update: 'info', delete: 'destructive' } as const;

/** Badge `INSERT` / `UPDATE` / `DELETE` de una operación de datos. */
export function OperationBadge({ operation }: { operation: DataOperation }) {
  const t = useAdminT();
  return <Badge variant={VARIANT[operation]}>{t(`op.${operation}`)}</Badge>;
}
