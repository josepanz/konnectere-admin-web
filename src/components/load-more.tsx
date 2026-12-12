import { Button } from '@konnectere/ui';
import { useMessages } from '../i18n/i18n';

export function LoadMore({
  visible,
  loading,
  onClick,
}: {
  visible: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  const t = useMessages();
  if (!visible) return null;
  return (
    <div className="flex justify-center">
      <Button variant="outline" loading={loading} onClick={onClick}>
        {t.common.loadMore}
      </Button>
    </div>
  );
}
