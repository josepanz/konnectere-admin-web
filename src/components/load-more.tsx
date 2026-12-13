import { Button } from '@konnectere/ui';
import { useAdminT } from '../i18n/use-admin-t';

export function LoadMore({
  visible,
  loading,
  onClick,
}: {
  visible: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  const t = useAdminT();
  if (!visible) return null;
  return (
    <div className="flex justify-center">
      <Button variant="outline" loading={loading} onClick={onClick}>
        {t('common.loadMore')}
      </Button>
    </div>
  );
}
