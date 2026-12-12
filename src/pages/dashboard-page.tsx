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
import { useQuery } from '@tanstack/react-query';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import { currentLocaleTag, useMessages } from '../i18n/i18n';
import { formatDateTime } from '../lib/format';

export function DashboardPage() {
  const t = useMessages();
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
        title={t.dashboard.title}
        description={
          capabilities.data
            ? t.dashboard.adapter(capabilities.data.adapter)
            : t.dashboard.description
        }
        actions={
          <Button
            variant="outline"
            onClick={() => void modules.refetch()}
            loading={modules.isFetching}
          >
            {t.dashboard.refresh}
          </Button>
        }
      />
      {modules.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : modules.isError ? (
        <ErrorState
          title={t.common.loadError}
          onRetry={() => void modules.refetch()}
          retryLabel={t.common.retry}
        />
      ) : modules.data.length === 0 ? (
        <EmptyState title={t.dashboard.empty} description={t.dashboard.emptyDescription} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modules.data.map((m) => (
            <Card key={m.id} data-testid={`module-${m.id}`}>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">{m.id}</CardTitle>
                <Badge variant={m.status === 'up' ? 'success' : 'destructive'}>
                  {m.status === 'up' ? t.dashboard.up : t.dashboard.down}
                </Badge>
              </CardHeader>
              <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
                {m.detail ? <p className="text-destructive">{m.detail}</p> : null}
                <p>
                  {t.dashboard.version}: {m.version ?? '—'}
                </p>
                <p>
                  {t.dashboard.latency}: {m.latencyMs === null ? '—' : `${m.latencyMs} ms`}
                </p>
                <p>
                  {t.dashboard.checkedAt}: {formatDateTime(m.checkedAt, currentLocaleTag())}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
