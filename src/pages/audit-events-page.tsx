import { Badge, Button, createDataTableColumns, ErrorState, PageHeader } from '@konnectere/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { AuditEvent } from '../api/audit-types';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Page } from '../api/types';
import {
  AuditNav,
  OutcomeBadge,
  RelativeDate,
  SourceBadge,
  SourcesDownNotice,
} from '../components/audit-bits';
import { actorLabel, EventSheet } from '../components/audit-event-sheet';
import { ListTable } from '../components/list-table';
import { LoadMore } from '../components/load-more';
import { useAuditLang, useAuditSources } from '../hooks/use-audit-meta';
import { useAdminT } from '../i18n/use-admin-t';
import { auditErrorMessage } from '../lib/audit-error';
import { EMPTY, Filters, toQuery, type Draft, type EventsFilter } from './audit-events-filters';

const PAGE_SIZE = 50;
const columnHelper = createDataTableColumns<AuditEvent>();

function useEvents(filter: EventsFilter) {
  return useInfiniteQuery<
    Page<AuditEvent>,
    Error,
    AuditEvent[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: [...keys.audit, 'events', filter],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getAdminClient().listAuditEvents({
        ...filter,
        limit: PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((p) => p.items),
  });
}

function useColumns(onView: (event: AuditEvent) => void) {
  const t = useAdminT();
  return useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: 'code',
          header: t('audit.code'),
          cell: (i) => <Badge variant="secondary">{i.row.original.code}</Badge>,
        }),
        columnHelper.accessor('name', { header: t('audit.name') }),
        columnHelper.accessor((r) => actorLabel(r), { id: 'actor', header: t('audit.actor') }),
        columnHelper.accessor(
          (r) => (r.resource.id ? `${r.resource.type}:${r.resource.id}` : r.resource.type),
          { id: 'resource', header: t('audit.resource') },
        ),
        columnHelper.display({
          id: 'outcome',
          header: t('audit.outcome'),
          cell: (i) => <OutcomeBadge outcome={i.row.original.outcome} />,
        }),
        columnHelper.display({
          id: 'date',
          header: t('audit.date'),
          cell: (i) => <RelativeDate iso={i.row.original.at} />,
        }),
        columnHelper.display({
          id: 'source',
          header: t('audit.source'),
          cell: (i) => <SourceBadge source={i.row.original.source} />,
        }),
        columnHelper.display({
          id: 'detail',
          header: t('audit.detail'),
          cell: (i) => (
            <Button
              size="sm"
              variant="outline"
              aria-label={t('audit.viewEvent', { code: i.row.original.code })}
              onClick={() => onView(i.row.original)}
            >
              {t('common.view')}
            </Button>
          ),
        }),
      ]),
    [t, onView],
  );
}

export function AuditEventsPage() {
  const t = useAdminT();
  const client = getAdminClient();
  const lang = useAuditLang();
  const [params] = useSearchParams();
  const initial: Draft = { ...EMPTY, traceId: params.get('traceId') ?? '' };
  const [draft, setDraft] = useState<Draft>(initial);
  const [applied, setApplied] = useState<Draft>(initial);
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const { sources, isError: sourcesError, refetch: refetchSources } = useAuditSources();
  const filter = useMemo(() => toQuery(applied, lang), [applied, lang]);
  const query = useEvents(filter);
  const columns = useColumns(setSelected);
  const eventSources = sources.filter((s) => s.capabilities.includes('events')).map((s) => s.id);

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={t('audit.title')}
        description={t('audit.description')}
        actions={
          <Button asChild variant="outline">
            <a href={client.auditExportUrl(filter)} download>
              {t('audit.exportCsv')}
            </a>
          </Button>
        }
      />
      <AuditNav />
      {sourcesError ? (
        <ErrorState description={t('audit.sourcesError')} onRetry={refetchSources} />
      ) : (
        <SourcesDownNotice sources={sources} />
      )}
      <Filters
        draft={draft}
        sources={eventSources}
        showSource={eventSources.length > 1}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        onApply={() => setApplied(draft)}
        onClear={() => {
          setDraft(EMPTY);
          setApplied(EMPTY);
        }}
      />
      <ListTable
        aria-label={t('audit.title')}
        columns={columns}
        data={query.data ?? []}
        getRowId={(r) => `${r.source}/${r.id}`}
        loading={query.isPending}
        error={query.isError ? auditErrorMessage(query.error, t) : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('audit.empty')}
      />
      <LoadMore
        visible={Boolean(query.hasNextPage)}
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
      <EventSheet
        event={selected}
        onClose={() => setSelected(null)}
        onFilterTrace={(traceId) => {
          const next = { ...EMPTY, traceId };
          setDraft(next);
          setApplied(next);
          setSelected(null);
        }}
      />
    </div>
  );
}
