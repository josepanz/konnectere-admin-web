import {
  Badge,
  Button,
  ErrorState,
  Input,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '@konnectere/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { DataChange, DataChangesQuery, DataOperation } from '../api/audit-types';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Page } from '../api/types';
import {
  ActorAvatar,
  AuditNav,
  RelativeDate,
  SourceBadge,
  SourcesDownNotice,
} from '../components/audit-bits';
import { ChangeSummary } from '../components/diff/change-summary';
import { OperationBadge } from '../components/diff/operation-badge';
import { LoadMore } from '../components/load-more';
import { useAuditSources } from '../hooks/use-audit-meta';
import { useAdminT } from '../i18n/use-admin-t';
import { auditErrorMessage } from '../lib/audit-error';
import { changeVersionLabel, groupChanges, versionRange, type ChangeGroup } from '../lib/diff';
import { localInputToIso } from '../lib/format';
import { adminPaths } from '../lib/paths';

const PAGE_SIZE = 50;

interface Draft {
  source: string;
  module: string;
  table: string;
  recordId: string;
  actor: string;
  operation: 'all' | DataOperation;
  traceId: string;
  from: string;
  to: string;
}
const EMPTY: Draft = {
  source: 'all',
  module: '',
  table: '',
  recordId: '',
  actor: '',
  operation: 'all',
  traceId: '',
  from: '',
  to: '',
};

type Filter = Omit<DataChangesQuery, 'limit' | 'cursor'>;

function toQuery(draft: Draft): Filter {
  const q: Filter = {};
  if (draft.source !== 'all') q.source = draft.source;
  if (draft.operation !== 'all') q.operation = draft.operation;
  for (const key of ['module', 'table', 'recordId', 'actor', 'traceId'] as const) {
    const v = draft[key].trim();
    if (v) q[key] = v;
  }
  const from = localInputToIso(draft.from);
  const to = localInputToIso(draft.to);
  if (from) q.from = from;
  if (to) q.to = to;
  return q;
}

function useChanges(filter: Filter) {
  return useInfiniteQuery<
    Page<DataChange>,
    Error,
    DataChange[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: [...keys.dataChanges, filter],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getAdminClient().listDataChanges({
        ...filter,
        limit: PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((p) => p.items),
  });
}

function Text({
  id,
  label,
  type = 'text',
  value,
  onChange,
}: {
  id: keyof Draft;
  label: string;
  type?: string;
  value: string;
  onChange: (patch: Partial<Draft>) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`changes-${id}`}>{label}</Label>
      <Input
        id={`changes-${id}`}
        type={type}
        value={value}
        onChange={(e) => onChange({ [id]: e.target.value })}
      />
    </div>
  );
}

function GroupCard({ group }: { group: ChangeGroup }) {
  const t = useAdminT();
  const historyPath = adminPaths.recordHistory(group.source, group.table, group.recordId);
  const headingId = `group-${group.key}`;
  return (
    <li>
      <article aria-labelledby={headingId} className="rounded-md border">
        <header className="flex flex-col gap-1 border-b bg-muted/40 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={headingId} className="m-0 text-sm font-medium">
              <Link className="underline" to={historyPath}>
                {group.table} / {group.recordId}
              </Link>
            </h3>
            <SourceBadge source={group.source} />
            <Badge variant="outline">{group.module}</Badge>
            <span className="font-mono text-xs">
              {versionRange(group.fromVersion, group.toVersion)}
            </span>
          </div>
          <ChangeSummary
            changes={group.changes.length}
            fields={group.fieldsTouched}
            additions={group.additions}
            deletions={group.deletions}
          />
        </header>
        <ul className="m-0 list-none divide-y p-0">
          {group.changes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <ActorAvatar name={c.actor} />
              <span className="font-medium">{c.actor}</span>
              <OperationBadge operation={c.operation} />
              <span className="font-mono text-xs">{changeVersionLabel(c)}</span>
              <span className="text-muted-foreground">
                {t('changes.fieldsList', { fields: c.changedColumns.join(', ') })}
              </span>
              {c.reason ? <span className="italic">“{c.reason}”</span> : null}
              <span className="ml-auto text-xs">
                <RelativeDate iso={c.at} />
              </span>
            </li>
          ))}
        </ul>
      </article>
    </li>
  );
}

interface ChangesFiltersProps {
  draft: Draft;
  dataSources: string[];
  onChange: (p: Partial<Draft>) => void;
  onSubmit: (e: FormEvent) => void;
  onClear: () => void;
}

function ChangesFilters({ draft, dataSources, onChange, onSubmit, onClear }: ChangesFiltersProps) {
  const t = useAdminT();
  const patch = onChange;
  return (
    <form
      className="grid gap-3 md:grid-cols-3 xl:grid-cols-5"
      onSubmit={onSubmit}
      aria-label={t('audit.filters')}
    >
      {dataSources.length > 1 ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="changes-source">{t('audit.source')}</Label>
          <Select value={draft.source} onValueChange={(v) => patch({ source: v })}>
            <SelectTrigger id="changes-source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('common.all')}</SelectItem>
              {dataSources.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <Text id="module" label={t('audit.module')} value={draft.module} onChange={patch} />
      <Text id="table" label={t('changes.table')} value={draft.table} onChange={patch} />
      <Text id="recordId" label={t('changes.recordId')} value={draft.recordId} onChange={patch} />
      <Text id="actor" label={t('audit.actor')} value={draft.actor} onChange={patch} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="changes-operation">{t('changes.operation')}</Label>
        <Select
          value={draft.operation}
          onValueChange={(v) => patch({ operation: v as Draft['operation'] })}
        >
          <SelectTrigger id="changes-operation">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('common.all')}</SelectItem>
            <SelectItem value="insert">{t('op.insert')}</SelectItem>
            <SelectItem value="update">{t('op.update')}</SelectItem>
            <SelectItem value="delete">{t('op.delete')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Text id="traceId" label={t('audit.traceId')} value={draft.traceId} onChange={patch} />
      <Text
        id="from"
        label={t('audit.from')}
        type="datetime-local"
        value={draft.from}
        onChange={patch}
      />
      <Text id="to" label={t('audit.to')} type="datetime-local" value={draft.to} onChange={patch} />
      <div className="flex gap-2 md:col-span-3 xl:col-span-5">
        <Button type="submit">{t('audit.filter')}</Button>
        <Button type="button" variant="outline" onClick={onClear}>
          {t('common.clear')}
        </Button>
      </div>
    </form>
  );
}

export function AuditChangesPage() {
  const t = useAdminT();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft>(EMPTY);
  const { sources, isError: sourcesError, refetch } = useAuditSources();
  const filter = useMemo(() => toQuery(applied), [applied]);
  const query = useChanges(filter);
  const groups = useMemo(() => groupChanges(query.data ?? []), [query.data]);
  const dataSources = sources.filter((s) => s.capabilities.includes('data')).map((s) => s.id);
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setApplied(draft);
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title={t('changes.title')} description={t('changes.description')} />
      <AuditNav />
      {sourcesError ? (
        <ErrorState description={t('audit.sourcesError')} onRetry={refetch} />
      ) : (
        <SourcesDownNotice sources={sources} />
      )}
      <ChangesFilters
        draft={draft}
        dataSources={dataSources}
        onChange={patch}
        onSubmit={onSubmit}
        onClear={() => {
          setDraft(EMPTY);
          setApplied(EMPTY);
        }}
      />
      {query.isPending ? (
        <div
          aria-busy="true"
          role="status"
          aria-label={t('common.loading')}
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState
          description={auditErrorMessage(query.error, t)}
          onRetry={() => void query.refetch()}
        />
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('changes.empty')}</p>
      ) : (
        <ul aria-label={t('changes.title')} className="m-0 flex list-none flex-col gap-3 p-0">
          {groups.map((g) => (
            <GroupCard key={g.key} group={g} />
          ))}
        </ul>
      )}
      <LoadMore
        visible={Boolean(query.hasNextPage)}
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
    </div>
  );
}
