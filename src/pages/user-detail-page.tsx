import { zodResolver } from '@hookform/resolvers/zod';
import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  createDataTableColumns,
  EmptyState,
  ErrorState,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@konnectere/ui';
import { ProblemError } from '@konnectere/contracts';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import { z } from 'zod';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Page, UserDetail, UserEvent, UserIdentity } from '../api/types';
import { ListTable } from '../components/list-table';
import { LoadMore } from '../components/load-more';
import { UserStatusBadge } from '../components/user-status-badge';
import { useAction } from '../hooks/use-action';
import { currentLocaleTag, useMessages } from '../i18n/i18n';
import { formatDateTime, userLabel } from '../lib/format';
import { adminPaths } from '../lib/paths';

function userInvalidation(id: string) {
  return [keys.user(id), keys.users, keys.userEvents(id)] as const;
}

function Facts({ user }: { user: UserDetail }) {
  const t = useMessages();
  const locale = currentLocaleTag();
  const rows: [string, React.ReactNode][] = [
    [t.users.status, <UserStatusBadge key="s" user={user} />],
    [t.users.createdAt, formatDateTime(user.createdAt, locale)],
    [t.userDetail.failedAttempts, user.failedAttempts ?? '—'],
    [t.userDetail.lockedUntil, formatDateTime(user.lockedUntil, locale)],
    [
      t.userDetail.hasPassword,
      user.hasPassword === null ? '—' : user.hasPassword ? t.common.yes : t.common.no,
    ],
  ];
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DataTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useMessages();
  const schema = useMemo(
    () =>
      z.object({
        displayName: z.string().trim(),
        email: z.union([z.literal(''), z.email(t.common.invalidEmail)]),
        username: z.string().trim(),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const defaults: Values = {
    displayName: user.displayName ?? '',
    email: user.email ?? '',
    username: user.username ?? '',
  };
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  useEffect(() => form.reset(defaults), [user.id, user.displayName, user.email, user.username]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useAction(
    (v: Values) =>
      getAdminClient().updateUser(user.id, {
        displayName: v.displayName || null,
        email: v.email || null,
        username: v.username || null,
      }),
    { success: t.common.saved, invalidate: userInvalidation(user.id) },
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.userDetail.tabs.data}</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form
              className="flex flex-col gap-3"
              onSubmit={form.handleSubmit((v) => save.mutate(v))}
              noValidate
            >
              {(['displayName', 'email', 'username'] as const).map((name) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t.users[name]}</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!canWrite} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
              {canWrite ? (
                <div>
                  <Button type="submit" loading={save.isPending}>
                    {t.common.save}
                  </Button>
                </div>
              ) : null}
            </form>
          </Form>
        </CardContent>
      </Card>
      <div className="flex flex-col gap-4">
        <Card>
          <CardContent className="pt-6">
            <Facts user={user} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t.userDetail.permissions}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1">
            {user.permissions.length === 0 ? (
              <span className="text-sm text-muted-foreground">{t.userDetail.noPermissions}</span>
            ) : (
              user.permissions.map((p) => (
                <Badge key={p} variant="outline">
                  {p}
                </Badge>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const identityColumns = createDataTableColumns<UserIdentity>();

function IdentitiesTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useMessages();
  const [target, setTarget] = useState<UserIdentity | null>(null);
  const unlink = useAction(
    (identityId: string) => getAdminClient().deleteIdentity(user.id, identityId),
    {
      success: t.userDetail.unlinkedDone,
      invalidate: userInvalidation(user.id),
    },
  );
  const columns = useMemo(
    () =>
      identityColumns.columns([
        identityColumns.accessor('provider', { header: t.userDetail.provider }),
        identityColumns.accessor('subject', { header: t.userDetail.subject }),
        identityColumns.accessor((r) => r.email ?? '', { id: 'email', header: t.users.email }),
        identityColumns.display({
          id: 'actions',
          header: t.common.actions,
          cell: (info) =>
            canWrite ? (
              <Button size="sm" variant="outline" onClick={() => setTarget(info.row.original)}>
                {t.userDetail.unlink}
              </Button>
            ) : null,
        }),
      ]),
    [t, canWrite],
  );
  return (
    <>
      <ListTable
        aria-label={t.userDetail.tabs.identities}
        columns={columns}
        data={user.identities}
        getRowId={(r) => r.id}
        emptyTitle={t.userDetail.identitiesEmpty}
      />
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title={t.userDetail.confirmUnlinkTitle}
        description={t.userDetail.confirmUnlink}
        confirmLabel={t.userDetail.unlink}
        cancelLabel={t.common.cancel}
        tone="destructive"
        onConfirm={async () => {
          if (target) await unlink.mutateAsync(target.id).catch(() => undefined);
          setTarget(null);
        }}
      />
    </>
  );
}

function RolesTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useMessages();
  const canReadRoles = usePermission('admin:roles.read');
  const [selected, setSelected] = useState('');
  const invalidate = userInvalidation(user.id);
  const roles = useQuery({
    queryKey: keys.roles,
    queryFn: () => getAdminClient().listRoles(),
    enabled: canReadRoles && canWrite,
  });
  const assign = useAction((roleId: string) => getAdminClient().assignRole(user.id, roleId), {
    success: t.userDetail.roleAdded,
    invalidate,
    onSuccess: () => setSelected(''),
  });
  const remove = useAction((roleId: string) => getAdminClient().removeRole(user.id, roleId), {
    success: t.userDetail.roleRemoved,
    invalidate,
  });
  const available = (roles.data ?? []).filter((r) => !user.roles.some((u) => u.id === r.id));

  return (
    <div className="flex flex-col gap-4">
      {user.roles.length === 0 ? (
        <EmptyState title={t.userDetail.rolesEmpty} />
      ) : (
        <ul className="flex flex-col gap-2">
          {user.roles.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between rounded-md border border-border p-3"
            >
              <span className="font-medium">{r.name}</span>
              {canWrite ? (
                <Button size="sm" variant="outline" onClick={() => remove.mutate(r.id)}>
                  {t.userDetail.removeRole}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canWrite && canReadRoles ? (
        <div className="flex items-center gap-2">
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger aria-label={t.userDetail.addRole} className="w-64">
              <SelectValue placeholder={t.userDetail.selectRole} />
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
            {t.userDetail.addRole}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const eventColumns = createDataTableColumns<UserEvent>();

function ActivityTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useMessages();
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
    success: (data) => t.userDetail.revokedDone(data.revoked),
    invalidate: userInvalidation(user.id),
  });
  const columns = useMemo(
    () =>
      eventColumns.columns([
        eventColumns.accessor((r) => formatDateTime(r.createdAt, currentLocaleTag()), {
          id: 'date',
          header: t.userDetail.date,
        }),
        eventColumns.accessor('type', { header: t.userDetail.event }),
        eventColumns.accessor((r) => r.provider ?? '', {
          id: 'provider',
          header: t.userDetail.provider,
        }),
        eventColumns.accessor((r) => r.method ?? '', { id: 'method', header: t.userDetail.method }),
        eventColumns.accessor((r) => r.ip ?? '', { id: 'ip', header: t.userDetail.ip }),
      ]),
    [t],
  );
  const unsupported = events.error instanceof ProblemError && events.error.status === 501;

  return (
    <div className="flex flex-col gap-4">
      {canWrite ? (
        <div>
          <ConfirmDialog
            trigger={<Button variant="outline">{t.userDetail.revoke}</Button>}
            title={t.userDetail.confirmRevokeTitle}
            description={t.userDetail.confirmRevoke}
            confirmLabel={t.userDetail.revoke}
            cancelLabel={t.common.cancel}
            tone="destructive"
            onConfirm={async () => {
              await revoke.mutateAsync().catch(() => undefined);
            }}
          />
        </div>
      ) : null}
      <h3 className="text-sm font-semibold">{t.userDetail.eventsTitle}</h3>
      <ListTable
        aria-label={t.userDetail.eventsTitle}
        columns={columns}
        data={events.data ?? []}
        getRowId={(r) => r.id}
        loading={events.isPending}
        error={
          events.isError ? (unsupported ? t.common.notSupported : t.common.loadError) : undefined
        }
        onRetry={() => void events.refetch()}
        emptyTitle={t.userDetail.eventsEmpty}
      />
      <LoadMore
        visible={Boolean(events.hasNextPage)}
        loading={events.isFetchingNextPage}
        onClick={() => void events.fetchNextPage()}
      />
    </div>
  );
}

export function UserDetailPage() {
  const t = useMessages();
  const { id = '' } = useParams();
  const canWrite = usePermission('admin:users.write');
  const query = useQuery({
    queryKey: keys.user(id),
    queryFn: () => getAdminClient().getUser(id),
    enabled: id !== '',
  });
  const invalidate = userInvalidation(id);
  const enable = useAction(() => getAdminClient().enableUser(id), {
    success: t.userDetail.enabledDone,
    invalidate,
  });
  const disable = useAction(() => getAdminClient().disableUser(id), {
    success: t.userDetail.disabledDone,
    invalidate,
  });
  const unlock = useAction(() => getAdminClient().unlockUser(id), {
    success: t.userDetail.unlockedDone,
    invalidate,
  });
  const reset = useAction(() => getAdminClient().forceReset(id, true), {
    success: t.userDetail.resetDone,
    invalidate,
  });

  if (query.isPending) return <Skeleton className="m-4 h-64" />;
  if (query.isError) {
    const notFound = query.error instanceof ProblemError && query.error.status === 404;
    return (
      <ErrorState
        title={notFound ? t.userDetail.notFound : t.common.loadError}
        onRetry={notFound ? undefined : () => void query.refetch()}
        retryLabel={t.common.retry}
      />
    );
  }
  const user = query.data;
  const disabled = user.status === 'DISABLED';
  const locked = user.lockedUntil !== null && new Date(user.lockedUntil) > new Date();

  const confirm = (
    label: string,
    title: string,
    description: string,
    run: () => Promise<unknown>,
    tone: 'default' | 'destructive' = 'default',
  ) => (
    <ConfirmDialog
      trigger={<Button variant="outline">{label}</Button>}
      title={title}
      description={description}
      confirmLabel={label}
      cancelLabel={t.common.cancel}
      tone={tone}
      onConfirm={async () => {
        await run().catch(() => undefined);
      }}
    />
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={userLabel(user)}
        description={user.email ?? undefined}
        breadcrumbs={[
          { label: t.userDetail.back, href: adminPaths.users },
          { label: userLabel(user) },
        ]}
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              {disabled
                ? confirm(
                    t.userDetail.enable,
                    t.userDetail.confirmEnableTitle,
                    t.userDetail.confirmEnable,
                    () => enable.mutateAsync(),
                  )
                : confirm(
                    t.userDetail.disable,
                    t.userDetail.confirmDisableTitle,
                    t.userDetail.confirmDisable,
                    () => disable.mutateAsync(),
                    'destructive',
                  )}
              {locked
                ? confirm(
                    t.userDetail.unlock,
                    t.userDetail.confirmUnlockTitle,
                    t.userDetail.confirmUnlock,
                    () => unlock.mutateAsync(),
                  )
                : null}
              {confirm(
                t.userDetail.forceReset,
                t.userDetail.confirmResetTitle,
                t.userDetail.confirmReset,
                () => reset.mutateAsync(),
              )}
            </div>
          ) : undefined
        }
      />
      <Tabs defaultValue="data">
        <TabsList>
          <TabsTrigger value="data">{t.userDetail.tabs.data}</TabsTrigger>
          <TabsTrigger value="identities">{t.userDetail.tabs.identities}</TabsTrigger>
          <TabsTrigger value="roles">{t.userDetail.tabs.roles}</TabsTrigger>
          <TabsTrigger value="activity">{t.userDetail.tabs.activity}</TabsTrigger>
        </TabsList>
        <TabsContent value="data" className="pt-4">
          <DataTab user={user} canWrite={canWrite} />
        </TabsContent>
        <TabsContent value="identities" className="pt-4">
          <IdentitiesTab user={user} canWrite={canWrite} />
        </TabsContent>
        <TabsContent value="roles" className="pt-4">
          <RolesTab user={user} canWrite={canWrite} />
        </TabsContent>
        <TabsContent value="activity" className="pt-4">
          <ActivityTab user={user} canWrite={canWrite} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
