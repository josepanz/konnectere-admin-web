import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@konnectere/ui';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { ModuleStatus } from '../api/types';
import { useAdminT } from '../i18n/use-admin-t';
import { useFormatDateTime } from '../hooks/use-format-date-time';

type ModulesQuery = UseQueryResult<ModuleStatus[]>;

function ModuleCard({ module: m }: { module: ModuleStatus }) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return (
    <Card data-testid={`module-${m.id}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{m.id}</CardTitle>
        <Badge variant={m.status === 'up' ? 'success' : 'destructive'}>
          {m.status === 'up' ? t('dashboard.up') : t('dashboard.down')}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
        {m.detail ? <p className="text-destructive">{m.detail}</p> : null}
        <p>
          {t('dashboard.version')}: {m.version ?? '—'}
        </p>
        <p>
          {t('dashboard.latency')}: {m.latencyMs === null ? '—' : `${m.latencyMs} ms`}
        </p>
        <p>
          {t('dashboard.checkedAt')}: {formatDt(m.checkedAt)}
        </p>
      </CardContent>
    </Card>
  );
}

function ModulesBody({ modules }: { modules: ModulesQuery }) {
  const t = useAdminT();
  if (modules.isPending) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    );
  }
  if (modules.isError) {
    return (
      <ErrorState
        title={t('common.loadError')}
        onRetry={() => void modules.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  if (modules.data.length === 0) {
    return (
      <EmptyState title={t('dashboard.empty')} description={t('dashboard.emptyDescription')} />
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {modules.data.map((m) => (
        <ModuleCard key={m.id} module={m} />
      ))}
    </div>
  );
}

export function DashboardPage() {
  const t = useAdminT();
  const client = getAdminClient();
  const modules = useQuery({
    queryKey: keys.modules,
    queryFn: () => client.systemModules(),
    refetchInterval: 30_000,
  });
  const capabilities = useQuery({
    queryKey: keys.capabilities,
    queryFn: () => client.capabilities(),
    retry: false,
  });

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={t('dashboard.title')}
        description={
          capabilities.data
            ? t('dashboard.adapter', { name: capabilities.data.adapter })
            : t('dashboard.description')
        }
        actions={
          <Button
            variant="outline"
            onClick={() => void modules.refetch()}
            loading={modules.isFetching}
          >
            {t('dashboard.refresh')}
          </Button>
        }
      />
      <ModulesBody modules={modules} />
    </div>
  );
}
