import { usePermission } from '@konnectere/auth-web';
import { Button } from '@konnectere/ui';
import { Link } from 'react-router';
import { useAdminT } from '../i18n/use-admin-t';
import { adminPaths } from '../lib/paths';

export interface RecordHistoryButtonProps {
  /** Fuente de auditoría (`konnectere`, `guardian` o el id de un servicio). */
  source: string;
  table: string;
  recordId: string;
}

/**
 * Enlace "Ver historial" al historial de cambios de un registro, para pantallas de detalle de otros MFEs.
 * No se muestra si la sesión no tiene `admin:data-audit.read`.
 */
export function RecordHistoryButton({ source, table, recordId }: RecordHistoryButtonProps) {
  const t = useAdminT();
  const allowed = usePermission('admin:data-audit.read');
  if (!allowed) return null;
  return (
    <Button asChild variant="outline" size="sm">
      <Link to={adminPaths.recordHistory(source, table, recordId)}>{t('history.view')}</Link>
    </Button>
  );
}
