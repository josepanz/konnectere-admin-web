import {
  Button,
  ConfirmDialog,
  createDataTableColumns,
  EmptyState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import { usePermission } from '@konnectere/auth-web';
import { ProblemError } from '@konnectere/contracts';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Page, UserDetail, UserEvent, UserIdentity } from '../api/types';
import { ListTable } from '../components/list-table';
import { LoadMore } from '../components/load-more';
import { useAction } from '../hooks/use-action';
import { useAdminT } from '../i18n/use-admin-t';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { userInvalidation } from './user-detail-data-tab';

const identityColumns = createDataTableColumns<UserIdentity>();

export function IdentitiesTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useAdminT();
  const [target, setTarget] = useState<UserIdentity | null>(null);
  const capabilities = useQuery({
    queryKey: keys.capabilities,
    queryFn: () => getAdminClient().capabilities(),
    retry: false,
  });
  // La identidad nativa del adaptador (id = nombre del adaptador, p. ej. `keycloak`) puede no ser desvinculable.
  const nativeUnlinkable =
    capabilities.data?.operations['users.identities.unlink-native'] !== false;
  const nativeId = capabilities.data?.adapter;
  const unlink = useAction(
    (identityId: string) => getAdminClient().deleteIdentity(user.id, identityId),
    {
      success: t('userDetail.unlinkedDone'),
      invalidate: userInvalidation(user.id),
    },
  );
  const columns = useMemo(
    () =>
      identityColumns.columns([
        identityColumns.accessor('provider', { header: t('userDetail.provider') }),
        identityColumns.accessor('subject', { header: t('userDetail.subject') }),
        identityColumns.accessor((r) => r.email ?? '', { id: 'email', header: t('users.email') }),
        identityColumns.display({
          id: 'actions',
          header: t('common.actions'),
          cell: (info) =>
            canWrite && (nativeUnlinkable || info.row.original.id !== nativeId) ? (
              <Button size="sm" variant="outline" onClick={() => setTarget(info.row.original)}>
                {t('userDetail.unlink')}
              </Button>
            ) : null,
        }),
      ]),
    [t, canWrite, nativeUnlinkable, nativeId],
  );
  return (
    <>
      <ListTable
        aria-label={t('userDetail.tabs.identities')}
        columns={columns}
        data={user.identities}
        getRowId={(r) => r.id}
        emptyTitle={t('userDetail.identitiesEmpty')}
      />
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title={t('userDetail.confirmUnlinkTitle')}
        description={t('userDetail.confirmUnlink')}
        confirmLabel={t('userDetail.unlink')}
        cancelLabel={t('common.cancel')}
        tone="destructive"
        onConfirm={async () => {
          if (target) await unlink.mutateAsync(target.id).catch(() => undefined);
          setTarget(null);
        }}
      />
    </>
  );
}

function UserRolesList({
  roles,
  canWrite,
  onRemove,
}: {
  roles: UserDetail['roles'];
  canWrite: boolean;
  onRemove: (roleId: string) => void;
}) {
  const t = useAdminT();
  if (roles.length === 0) return <EmptyState title={t('userDetail.rolesEmpty')} />;
  return (
    <ul className="flex flex-col gap-2">
      {roles.map((r) => (
        <li
          key={r.id}
          className="flex items-center justify-between rounded-md border border-border p-3"
        >
          <span className="font-medium">{r.name}</span>
          {canWrite ? (
            <Button size="sm" variant="outline" onClick={() => onRemove(r.id)}>
              {t('userDetail.removeRole')}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function RolesTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useAdminT();
  const canReadRoles = usePermission('admin:roles.read');
  const [selected, setSelected] = useState('');
  const invalidate = userInvalidation(user.id);
  const roles = useQuery({
    queryKey: keys.roles,
    queryFn: () => getAdminClient().listRoles(),
    enabled: canReadRoles && canWrite,
  });
  const assign = useAction((roleId: string) => getAdminClient().assignRole(user.id, roleId), {
    success: t('userDetail.roleAdded'),
    invalidate,
    onSuccess: () => setSelected(''),
  });
  const remove = useAction((roleId: string) => getAdminClient().removeRole(user.id, roleId), {
    success: t('userDetail.roleRemoved'),
    invalidate,
  });
  const available = (roles.data ?? []).filter((r) => !user.roles.some((u) => u.id === r.id));

  return (
    <div className="flex flex-col gap-4">
      <UserRolesList roles={user.roles} canWrite={canWrite} onRemove={(id) => remove.mutate(id)} />
      {canWrite && canReadRoles ? (
        <div className="flex items-center gap-2">
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger aria-label={t('userDetail.addRole')} className="w-64">
              <SelectValue placeholder={t('userDetail.selectRole')} />
            </SelectTrigger>
            <SelectContent>
              {available.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={!selected}
            loading={assign.isPending}
            onClick={() => assign.mutate(selected)}
          >
            {t('userDetail.addRole')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const eventColumns = createDataTableColumns<UserEvent>();

function useEventColumns() {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return useMemo(
    () =>
      eventColumns.columns([
        eventColumns.accessor((r) => formatDt(r.createdAt), {
          id: 'date',
          header: t('userDetail.date'),
        }),
        eventColumns.accessor('type', { header: t('userDetail.event') }),
        eventColumns.accessor((r) => r.provider ?? '', {
          id: 'provider',
          header: t('userDetail.provider'),
        }),
        eventColumns.accessor((r) => r.method ?? '', {
          id: 'method',
          header: t('userDetail.method'),
        }),
        eventColumns.accessor((r) => r.ip ?? '', { id: 'ip', header: t('userDetail.ip') }),
      ]),
    [t, formatDt],
  );
}

export function ActivityTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useAdminT();
  const events = useInfiniteQuery<
    Page<UserEvent>,
    Error,
    UserEvent[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: keys.userEvents(user.id),
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getAdminClient().userEvents(user.id, {
        limit: 20,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((p) => p.items),
    retry: false,
  });
  const revoke = useAction(() => getAdminClient().revokeSessions(user.id), {
    success: (data) =>
      data.revoked === null
        ? t('userDetail.revokedDone')
        : t('userDetail.revokedCount', { count: data.revoked }),
    invalidate: userInvalidation(user.id),
  });
  const columns = useEventColumns();
  const unsupported = events.error instanceof ProblemError && events.error.status === 501;
  const loadError = unsupported ? t('common.notSupported') : t('common.loadError');

  return (
    <div className="flex flex-col gap-4">
      {canWrite ? (
        <div>
          <ConfirmDialog
            trigger={<Button variant="outline">{t('userDetail.revoke')}</Button>}
            title={t('userDetail.confirmRevokeTitle')}
            description={t('userDetail.confirmRevoke')}
            confirmLabel={t('userDetail.revoke')}
            cancelLabel={t('common.cancel')}
            tone="destructive"
            onConfirm={async () => {
              await revoke.mutateAsync().catch(() => undefined);
            }}
          />
        </div>
      ) : null}
      <h3 className="text-sm font-semibold">{t('userDetail.eventsTitle')}</h3>
      <ListTable
        aria-label={t('userDetail.eventsTitle')}
        columns={columns}
        data={events.data ?? []}
        getRowId={(r) => r.id}
        loading={events.isPending}
        error={events.isError ? loadError : undefined}
        onRetry={() => void events.refetch()}
        emptyTitle={t('userDetail.eventsEmpty')}
      />
      <LoadMore
        visible={Boolean(events.hasNextPage)}
        loading={events.isFetchingNextPage}
        onClick={() => void events.fetchNextPage()}
      />
    </div>
  );
}
