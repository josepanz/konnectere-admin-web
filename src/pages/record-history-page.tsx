import { Badge, Button, Checkbox, ErrorState, Label, PageHeader, Skeleton } from '@konnectere/ui';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { DataChange, RecordHistory, RecordRef } from '../api/audit-types';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import { ActorAvatar, AuditNav, RelativeDate, SourceBadge } from '../components/audit-bits';
import { ChangeSummary } from '../components/diff/change-summary';
import { ChangeDiff } from '../components/diff/field-diff-view';
import { DiffModeToggle, type DiffMode } from '../components/diff/diff-mode-toggle';
import { OperationBadge } from '../components/diff/operation-badge';
import { LoadMore } from '../components/load-more';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { useAdminT } from '../i18n/use-admin-t';
import { auditErrorMessage } from '../lib/audit-error';
import { changeVersionLabel } from '../lib/diff';
import { adminPaths } from '../lib/paths';

const PAGE_SIZE = 20;

function useHistory(ref: RecordRef) {
  return useInfiniteQuery<
    RecordHistory,
    Error,
    RecordHistory[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: keys.recordHistory(ref),
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getAdminClient().recordHistory(ref, {
        limit: PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages,
  });
}

function RecordHeader({ history }: { history: RecordHistory }) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  const { record, summary } = history;
  return (
    <section aria-label={t('history.record')} className="flex flex-col gap-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 text-base font-medium">
          {record.table} / {record.recordId}
        </h2>
        <SourceBadge source={record.source} />
        <Badge variant="outline">{record.module}</Badge>
        <span className="font-mono text-xs">v{record.currentVersion}</span>
        {record.deleted ? <Badge variant="destructive">{t('history.deleted')}</Badge> : null}
      </div>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{t('history.created')}</dt>
        <dd className="m-0">
          {record.createdBy} · {formatDt(record.createdAt)}
        </dd>
        <dt className="text-muted-foreground">{t('history.lastChange')}</dt>
        <dd className="m-0">
          {record.lastChangedBy} · {formatDt(record.lastChangedAt)}
        </dd>
      </dl>
      <ChangeSummary
        changes={summary.changes}
        fields={summary.fieldsTouched}
        additions={summary.additions}
        deletions={summary.deletions}
      />
      <div>
        <h3 className="m-0 mb-1 text-sm font-medium">{t('history.contributors')}</h3>
        <ul className="m-0 flex list-none flex-wrap gap-3 p-0 text-sm">
          {summary.contributors.map((c) => (
            <li key={c.actor} className="flex items-center gap-1">
              <ActorAvatar name={c.actor} />
              <span>{c.actor}</span>
              <Badge variant="secondary">{c.count}</Badge>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function TimelineItem({
  change,
  mode,
  selected,
  onToggle,
}: {
  change: DataChange;
  mode: DiffMode;
  selected: boolean;
  onToggle: (version: number) => void;
}) {
  const t = useAdminT();
  const version = changeVersionLabel(change);
  const checkId = `compare-${change.id}`;
  return (
    <li className="relative ml-4 border-l pb-6 pl-6" data-testid="timeline-item">
      <span
        aria-hidden="true"
        className="absolute -left-[7px] top-1 size-3 rounded-full border-2 border-background bg-primary"
      />
      <article aria-label={t('history.versionLabel', { version })} className="flex flex-col gap-2">
        <header className="flex flex-wrap items-center gap-2 text-sm">
          <OperationBadge operation={change.operation} />
          <span className="font-mono text-xs font-medium">{version}</span>
          <ActorAvatar name={change.actor} />
          <span className="font-medium">{change.actor}</span>
          <span className="text-xs">
            <RelativeDate iso={change.at} />
          </span>
          <span className="ml-auto flex items-center gap-2">
            <Checkbox
              id={checkId}
              checked={selected}
              onCheckedChange={() => onToggle(change.version)}
            />
            <Label htmlFor={checkId} className="text-xs">
              {t('history.selectCompare', { version: `v${change.version}` })}
            </Label>
          </span>
        </header>
        {change.reason ? (
          <p className="m-0 text-sm italic">
            {t('history.reason')}: {change.reason}
          </p>
        ) : null}
        {change.traceId ? (
          <p className="m-0 text-xs text-muted-foreground">
            <Link
              className="underline"
              to={`${adminPaths.audit}?traceId=${encodeURIComponent(change.traceId)}`}
            >
              {t('history.trace')}: {change.traceId}
            </Link>
          </p>
        ) : null}
        <ChangeDiff fields={change.fields} mode={mode} />
      </article>
    </li>
  );
}

function ComparePanel({
  reference: ref,
  versions,
  mode,
}: {
  reference: RecordRef;
  versions: [number, number];
  mode: DiffMode;
}) {
  const t = useAdminT();
  const [from, to] = versions;
  const query = useQuery({
    queryKey: keys.recordCompare(ref, from, to),
    queryFn: () => getAdminClient().compareRecord(ref, from, to),
  });
  return (
    <section
      aria-label={t('history.compareTitle', { from: `v${from}`, to: `v${to}` })}
      className="flex flex-col gap-2 rounded-md border p-3"
    >
      <h2 className="m-0 text-base font-medium">
        {t('history.compareTitle', { from: `v${from}`, to: `v${to}` })}
      </h2>
      {query.isPending ? (
        <p role="status">{t('common.loading')}</p>
      ) : query.isError ? (
        <ErrorState
          description={auditErrorMessage(query.error, t, 'history.compareNotFound')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ChangeDiff fields={query.data.fields} mode={mode} />
      )}
    </section>
  );
}

export function RecordHistoryPage() {
  const t = useAdminT();
  const params = useParams();
  const ref: RecordRef = {
    source: params['source'] ?? '',
    table: params['table'] ?? '',
    recordId: params['recordId'] ?? '',
  };
  const query = useHistory(ref);
  const [mode, setMode] = useState<DiffMode>('unified');
  const [selected, setSelected] = useState<number[]>([]);

  const toggle = (version: number) =>
    setSelected((cur) =>
      cur.includes(version) ? cur.filter((v) => v !== version) : [...cur.slice(-1), version],
    );
  const pages = query.data ?? [];
  const first = pages[0];
  const items = pages.flatMap((p) => p.items);
  const compare: [number, number] | undefined =
    selected.length === 2 ? [Math.min(...selected), Math.max(...selected)] : undefined;

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={t('history.title')}
        description={t('history.description')}
        actions={
          <Button asChild variant="outline">
            <Link to={adminPaths.auditChanges}>{t('history.back')}</Link>
          </Button>
        }
      />
      <AuditNav />
      {query.isPending ? (
        <div role="status" aria-busy="true" aria-label={t('common.loading')}>
          <Skeleton className="h-24 w-full" />
        </div>
      ) : query.isError || !first ? (
        <ErrorState
          description={auditErrorMessage(query.error, t, 'history.notFound')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <RecordHeader history={first} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DiffModeToggle value={mode} onChange={setMode} />
            <p className="m-0 text-xs text-muted-foreground" role="status">
              {t('history.compareHint', { count: selected.length })}
            </p>
          </div>
          {compare ? <ComparePanel reference={ref} versions={compare} mode={mode} /> : null}
          <ol aria-label={t('history.timeline')} className="m-0 list-none p-0">
            {items.map((c) => (
              <TimelineItem
                key={c.id}
                change={c}
                mode={mode}
                selected={selected.includes(c.version)}
                onToggle={toggle}
              />
            ))}
          </ol>
          <LoadMore
            visible={Boolean(query.hasNextPage)}
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          />
        </>
      )}
    </div>
  );
}
