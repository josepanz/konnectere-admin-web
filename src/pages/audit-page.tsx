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
import { useAdminT } from '../i18n/use-admin-t';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { localInputToIso } from '../lib/format';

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

function useAuditEvents(filter: Omit<AuditQuery, 'limit' | 'cursor'>) {
  const client = getAdminClient();
  return useInfiniteQuery<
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
}

function useAuditColumns(onView: (event: AuditEvent) => void) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((r) => formatDt(r.occurredAt), {
          id: 'date',
          header: t('audit.date'),
        }),
        columnHelper.accessor((r) => r.actor.userId, { id: 'actor', header: t('audit.actor') }),
        columnHelper.accessor('module', { header: t('audit.module') }),
        columnHelper.accessor('action', { header: t('audit.action') }),
        columnHelper.accessor(
          (r) => (r.resource.id ? `${r.resource.type}:${r.resource.id}` : r.resource.type),
          {
            id: 'resource',
            header: t('audit.resource'),
          },
        ),
        columnHelper.display({
          id: 'outcome',
          header: t('audit.outcome'),
          cell: (info) => (
            <Badge variant={info.row.original.outcome === 'success' ? 'success' : 'destructive'}>
              {info.row.original.outcome === 'success' ? t('audit.success') : t('audit.failure')}
            </Badge>
          ),
        }),
        columnHelper.display({
          id: 'detail',
          header: t('audit.detail'),
          cell: (info) => (
            <Button size="sm" variant="outline" onClick={() => onView(info.row.original)}>
              {t('common.view')}
            </Button>
          ),
        }),
      ]),
    [t, formatDt, onView],
  );
}

interface TextFieldProps {
  id: keyof Draft;
  label: string;
  type?: string;
  value: string;
  onChange: (patch: Partial<Draft>) => void;
}

function TextField({ id, label, type = 'text', value, onChange }: TextFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`audit-${id}`}>{label}</Label>
      <Input
        id={`audit-${id}`}
        type={type}
        value={value}
        onChange={(e) => onChange({ [id]: e.target.value })}
      />
    </div>
  );
}

interface AuditFiltersProps {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onApply: () => void;
  onClear: () => void;
}

function AuditFilters({ draft, onChange, onApply, onClear }: AuditFiltersProps) {
  const t = useAdminT();
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    onApply();
  };
  return (
    <form className="grid gap-3 md:grid-cols-3 xl:grid-cols-6" onSubmit={onSubmit}>
      <TextField id="actor" label={t('audit.actor')} value={draft.actor} onChange={onChange} />
      <TextField id="module" label={t('audit.module')} value={draft.module} onChange={onChange} />
      <TextField id="action" label={t('audit.action')} value={draft.action} onChange={onChange} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="audit-outcome">{t('audit.outcome')}</Label>
        <Select
          value={draft.outcome}
          onValueChange={(v) => onChange({ outcome: v as Draft['outcome'] })}
        >
          <SelectTrigger id="audit-outcome">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('common.all')}</SelectItem>
            <SelectItem value="success">{t('audit.success')}</SelectItem>
            <SelectItem value="failure">{t('audit.failure')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <TextField
        id="from"
        label={t('audit.from')}
        type="datetime-local"
        value={draft.from}
        onChange={onChange}
      />
      <TextField
        id="to"
        label={t('audit.to')}
        type="datetime-local"
        value={draft.to}
        onChange={onChange}
      />
      <div className="flex gap-2 md:col-span-3 xl:col-span-6">
        <Button type="submit">{t('audit.filter')}</Button>
        <Button type="button" variant="outline" onClick={onClear}>
          {t('common.clear')}
        </Button>
      </div>
    </form>
  );
}

function AuditEventDialog({ event, onClose }: { event: AuditEvent | null; onClose: () => void }) {
  const t = useAdminT();
  return (
    <Dialog open={event !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{event?.action}</DialogTitle>
        </DialogHeader>
        {event ? (
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t('audit.source')}</dt>
            <dd>{event.source}</dd>
            <dt className="text-muted-foreground">{t('audit.actor')}</dt>
            <dd>
              {event.actor.userId} ({event.actor.provider})
            </dd>
            <dt className="text-muted-foreground">{t('audit.requestId')}</dt>
            <dd>{event.requestId ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('audit.metadata')}</dt>
            <dd>
              <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">
                {JSON.stringify(event.metadata ?? {}, null, 2)}
              </pre>
            </dd>
          </dl>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function AuditPage() {
  const t = useAdminT();
  const client = getAdminClient();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft>(EMPTY);
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const filter = useMemo(() => toQuery(applied), [applied]);
  const query = useAuditEvents(filter);
  const columns = useAuditColumns(setSelected);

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
      <AuditFilters
        draft={draft}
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
        getRowId={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('audit.empty')}
      />
      <LoadMore
        visible={Boolean(query.hasNextPage)}
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
      <AuditEventDialog event={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
