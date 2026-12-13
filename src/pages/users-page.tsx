import {
  Badge,
  Button,
  createDataTableColumns,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useDebounce,
} from '@konnectere/ui';
import { usePermission } from '@konnectere/auth-web';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Page, UserStatus, UserSummary } from '../api/types';
import { ListTable } from '../components/list-table';
import { LoadMore } from '../components/load-more';
import { UserStatusBadge } from '../components/user-status-badge';
import { useAdminT } from '../i18n/use-admin-t';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { userLabel } from '../lib/format';
import { adminPaths } from '../lib/paths';
import { UserCreateDialog } from './user-create-dialog';

const PAGE_SIZE = 20;
const columnHelper = createDataTableColumns<UserSummary>();

function useUsersQuery(q: string, status: 'all' | UserStatus) {
  return useInfiniteQuery<
    Page<UserSummary>,
    Error,
    UserSummary[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: [...keys.users, { q, status }],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getAdminClient().listUsers({
        limit: PAGE_SIZE,
        ...(q ? { q } : {}),
        ...(status !== 'all' ? { status } : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((page) => page.items),
  });
}

function useUserColumns() {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => userLabel(row), {
          id: 'user',
          header: t('users.user'),
          cell: (info) => (
            <Link
              className="font-medium underline-offset-2 hover:underline"
              to={adminPaths.user(info.row.original.id)}
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((row) => row.email ?? '', { id: 'email', header: t('users.email') }),
        columnHelper.display({
          id: 'status',
          header: t('users.status'),
          cell: (info) => <UserStatusBadge user={info.row.original} />,
        }),
        columnHelper.display({
          id: 'providers',
          header: t('users.providers'),
          cell: (info) => (
            <span className="flex flex-wrap gap-1">
              {info.row.original.providers.map((p) => (
                <Badge key={p} variant="outline">
                  {p}
                </Badge>
              ))}
            </span>
          ),
        }),
        columnHelper.display({
          id: 'roles',
          header: t('users.roles'),
          cell: (info) => (
            <span className="flex flex-wrap gap-1">
              {info.row.original.roles.map((r) => (
                <Badge key={r.id} variant="secondary">
                  {r.name}
                </Badge>
              ))}
            </span>
          ),
        }),
        columnHelper.accessor((row) => formatDt(row.createdAt), {
          id: 'createdAt',
          header: t('users.createdAt'),
        }),
      ]),
    [t, formatDt],
  );
}

export function UsersPage() {
  const t = useAdminT();
  const canWrite = usePermission('admin:users.write');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | UserStatus>('all');
  const [creating, setCreating] = useState(false);
  const q = useDebounce(search.trim(), 300);

  const query = useUsersQuery(q, status);
  const columns = useUserColumns();

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={t('users.title')}
        description={t('users.description')}
        actions={
          canWrite ? <Button onClick={() => setCreating(true)}>{t('users.new')}</Button> : undefined
        }
      />
      <ListTable
        aria-label={t('users.title')}
        columns={columns}
        data={query.data ?? []}
        getRowId={(row) => row.id}
        loading={query.isPending}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('users.empty')}
        emptyDescription={t('users.emptyDescription')}
        searchable
        searchPlaceholder={t('users.searchPlaceholder')}
        searchValue={search}
        onSearchChange={setSearch}
        manualFiltering
        toolbar={
          <Select value={status} onValueChange={(v) => setStatus(v as 'all' | UserStatus)}>
            <SelectTrigger aria-label={t('users.statusFilter')} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('common.all')}</SelectItem>
              <SelectItem value="ACTIVE">{t('users.active')}</SelectItem>
              <SelectItem value="DISABLED">{t('users.disabled')}</SelectItem>
            </SelectContent>
          </Select>
        }
      />
      <LoadMore
        visible={Boolean(query.hasNextPage)}
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
      {canWrite ? <UserCreateDialog open={creating} onOpenChange={setCreating} /> : null}
    </div>
  );
}
