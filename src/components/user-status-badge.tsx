import { Badge } from '@konnectere/ui';
import type { UserSummary } from '../api/types';
import { useAdminT } from '../i18n/use-admin-t';

export function UserStatusBadge({ user }: { user: Pick<UserSummary, 'status' | 'lockedUntil'> }) {
  const t = useAdminT();
  const locked = user.lockedUntil !== null && new Date(user.lockedUntil) > new Date();
  if (user.status === 'DISABLED') return <Badge variant="destructive">{t('users.disabled')}</Badge>;
  if (locked) return <Badge variant="warning">{t('users.locked')}</Badge>;
  return <Badge variant="success">{t('users.active')}</Badge>;
}
