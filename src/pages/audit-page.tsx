import {
  Badge,
  Button,
  createDataTableColumns,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { AuditEvent, AuditOutcome, AuditQuery, Page } from '../api/types';
import { ListTable } from '../components/list-table';
import { LoadMore } from '../components/load-more';
import { currentLocaleTag, useMessages } from '../i18n/i18n';
import { formatDateTime, localInputToIso } from '../lib/format';

const PAGE_SIZE = 50;
const columnHelper = createDataTableColumns<AuditEvent>();

interface Draft {
  actor: string;
  module: string;
  action: string;
  outcome: 'all' | AuditOutcome;
  from: string;
  to: string;
}
const EMPTY: Draft = { actor: '', module: '', action: '', outcome: 'all', from: '', to: '' };

function toQuery(draft: Draft): Omit<AuditQuery, 'limit' | 'cursor'> {
  const from = localInputToIso(draft.from);
  const to = localInputToIso(draft.to);
  return {
    ...(draft.actor.trim() ? { actor: draft.actor.trim() } : {}),
    ...(draft.module.trim() ? { module: draft.module.trim() } : {}),
    ...(draft.action.trim() ? { action: draft.action.trim() } : {}),
    ...(draft.outcome !== 'all' ? { outcome: draft.outcome } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function AuditPage() {
  const t = useMessages();
  const client = getAdminClient();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft>(EMPTY);
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const filter = useMemo(() => toQuery(applied), [applied]);

  const query = useInfiniteQuery<
    Page<AuditEvent>,
    Error,
    AuditEvent[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: [...keys.audit, filter],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      client.listAuditEvents({
        ...filter,
        limit: PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((r) => formatDateTime(r.occurredAt, currentLocaleTag()), {
          id: 'date',
          header: t.audit.date,
        }),
        columnHelper.accessor((r) => r.actor.userId, { id: 'actor', header: t.audit.actor }),
        columnHelper.accessor('module', { header: t.audit.module }),
        columnHelper.accessor('action', { header: t.audit.action }),
        columnHelper.accessor(
          (r) => (r.resource.id ? `${r.resource.type}:${r.resource.id}` : r.resource.type),
          {
            id: 'resource',
            header: t.audit.resource,
          },
        ),
        columnHelper.display({
          id: 'outcome',
          header: t.audit.outcome,
          cell: (info) => (
            <Badge variant={info.row.original.outcome === 'success' ? 'success' : 'destructive'}>
              {info.row.original.outcome === 'success' ? t.audit.success : t.audit.failure}
            </Badge>
          ),
        }),
        columnHelper.display({
          id: 'detail',
          header: t.audit.detail,
          cell: (info) => (
            <Button size="sm" variant="outline" onClick={() => setSelected(info.row.original)}>
              {t.common.view}
            </Button>
          ),
        }),
      ]),
    [t, setSelected],
  );

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setApplied(draft);
  };
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const field = (id: keyof Draft, label: string, type = 'text') => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`audit-${id}`}>{label}</Label>
      <Input
        id={`audit-${id}`}
        type={type}
        value={draft[id]}
        onChange={(e) => set({ [id]: e.target.value })}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={t.audit.title}
        description={t.audit.description}
        actions={
          <Button asChild variant="outline">
            <a href={client.auditExportUrl(filter)} download>
              {t.audit.exportCsv}
            </a>
          </Button>
        }
      />
      <form className="grid gap-3 md:grid-cols-3 xl:grid-cols-6" onSubmit={onSubmit}>
        {field('actor', t.audit.actor)}
        {field('module', t.audit.module)}
        {field('action', t.audit.action)}
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-outcome">{t.audit.outcome}</Label>
          <Select
            value={draft.outcome}
            onValueChange={(v) => set({ outcome: v as Draft['outcome'] })}
          >
            <SelectTrigger id="audit-outcome">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t.common.all}</SelectItem>
              <SelectItem value="success">{t.audit.success}</SelectItem>
              <SelectItem value="failure">{t.audit.failure}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {field('from', t.audit.from, 'datetime-local')}
        {field('to', t.audit.to, 'datetime-local')}
        <div className="flex gap-2 md:col-span-3 xl:col-span-6">
          <Button type="submit">{t.audit.filter}</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDraft(EMPTY);
              setApplied(EMPTY);
            }}
          >
            {t.common.clear}
          </Button>
        </div>
      </form>
      <ListTable
        aria-label={t.audit.title}
        columns={columns}
        data={query.data ?? []}
        getRowId={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? t.common.loadError : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t.audit.empty}
      />
      <LoadMore
        visible={Boolean(query.hasNextPage)}
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selected?.action}</DialogTitle>
          </DialogHeader>
          {selected ? (
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t.audit.source}</dt>
              <dd>{selected.source}</dd>
              <dt className="text-muted-foreground">{t.audit.actor}</dt>
              <dd>
                {selected.actor.userId} ({selected.actor.provider})
              </dd>
              <dt className="text-muted-foreground">{t.audit.requestId}</dt>
              <dd>{selected.requestId ?? '—'}</dd>
              <dt className="text-muted-foreground">{t.audit.metadata}</dt>
              <dd>
                <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">
                  {JSON.stringify(selected.metadata ?? {}, null, 2)}
                </pre>
              </dd>
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
