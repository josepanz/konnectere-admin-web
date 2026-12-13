import { zodResolver } from '@hookform/resolvers/zod';
import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  Checkbox,
  ConfirmDialog,
  createDataTableColumns,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@konnectere/ui';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Permission, Role } from '../api/types';
import { ListTable } from '../components/list-table';
import { useAction } from '../hooks/use-action';
import { useAdminT } from '../i18n/use-admin-t';
import { groupByModule } from '../lib/group-permissions';

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

type Values = { name: string; description: string };

function useRoleSave(editing: Role | null, onDone: () => void) {
  const t = useAdminT();
  return useAction(
    (v: Values) =>
      editing
        ? getAdminClient().updateRole(editing.id, {
            name: v.name,
            description: v.description || null,
          })
        : getAdminClient().createRole({
            name: v.name,
            ...(v.description ? { description: v.description } : {}),
          }),
    {
      success: editing ? t('common.saved') : t('roles.created'),
      invalidate: [keys.roles, keys.users],
      onSuccess: onDone,
    },
  );
}

function RoleFields({ form }: { form: UseFormReturn<Values> }) {
  const t = useAdminT();
  return (
    <>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('common.name')}</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('common.description')}</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

function RoleDialog({
  role,
  open,
  onOpenChange,
}: {
  role: Role | 'new' | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useAdminT();
  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .regex(NAME_PATTERN, t('roles.nameInvalid'))
          .min(2, t('roles.nameInvalid'))
          .max(64, t('roles.nameInvalid')),
        description: z.string().trim().max(256),
      }),
    [t],
  );
  const editing = role !== null && role !== 'new' ? role : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '' },
  });
  useEffect(() => {
    if (open) form.reset({ name: editing?.name ?? '', description: editing?.description ?? '' });
  }, [open, editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useRoleSave(editing, () => onOpenChange(false));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? t('roles.editTitle') : t('roles.new')}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-3"
            onSubmit={form.handleSubmit((v) => save.mutate(v))}
            noValidate
          >
            <RoleFields form={form} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={save.isPending}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const roleColumns = createDataTableColumns<Role>();

function RolesTable({ roles, canWrite }: { roles: Role[]; canWrite: boolean }) {
  const t = useAdminT();
  const [dialog, setDialog] = useState<Role | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Role | null>(null);
  const remove = useAction((id: string) => getAdminClient().deleteRole(id), {
    success: t('roles.deleted'),
    invalidate: [keys.roles, keys.users],
  });
  const columns = useMemo(
    () =>
      roleColumns.columns([
        roleColumns.accessor('name', { header: t('common.name') }),
        roleColumns.accessor((r) => r.description ?? '', {
          id: 'description',
          header: t('common.description'),
        }),
        roleColumns.accessor((r) => r.permissions.length, {
          id: 'permissions',
          header: t('roles.permissionsCount'),
        }),
        roleColumns.accessor((r) => r.userCount ?? '—', {
          id: 'users',
          header: t('roles.usersCount'),
        }),
        roleColumns.display({
          id: 'actions',
          header: t('common.actions'),
          cell: (info) =>
            canWrite ? (
              <span className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setDialog(info.row.original)}>
                  {t('common.edit')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setToDelete(info.row.original)}>
                  {t('common.delete')}
                </Button>
              </span>
            ) : null,
        }),
      ]),
    [t, canWrite],
  );
  return (
    <div className="flex flex-col gap-3">
      {canWrite ? (
        <div>
          <Button onClick={() => setDialog('new')}>{t('roles.new')}</Button>
        </div>
      ) : null}
      <ListTable
        aria-label={t('roles.title')}
        columns={columns}
        data={roles}
        getRowId={(r) => r.id}
        emptyTitle={t('roles.empty')}
      />
      <RoleDialog
        role={dialog}
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t('roles.confirmDeleteTitle')}
        description={toDelete ? t('roles.confirmDelete', { name: toDelete.name }) : ''}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        tone="destructive"
        onConfirm={async () => {
          if (toDelete) await remove.mutateAsync(toDelete.id).catch(() => undefined);
          setToDelete(null);
        }}
      />
    </div>
  );
}

function Matrix({
  roles,
  permissions,
  canWrite,
}: {
  roles: Role[];
  permissions: Permission[];
  canWrite: boolean;
}) {
  const t = useAdminT();
  const toggle = useAction(
    ({ role, permissionId, granted }: { role: Role; permissionId: string; granted: boolean }) => {
      const current = role.permissions.map((p) => p.id);
      const next = granted
        ? [...new Set([...current, permissionId])]
        : current.filter((id) => id !== permissionId);
      return getAdminClient().setRolePermissions(role.id, next);
    },
    { success: t('roles.matrixSaved'), invalidate: [keys.roles, keys.users] },
  );
  if (roles.length === 0 || permissions.length === 0)
    return <EmptyState title={t('roles.matrixEmpty')} />;
  const groups = groupByModule(permissions);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t('roles.matrixDescription')}</p>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="p-2 text-left font-medium">{t('roles.permissionColumn')}</th>
              {roles.map((r) => (
                <th key={r.id} className="p-2 text-center font-medium">
                  {r.name}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.module}>
              <tr className="bg-muted/50">
                <th
                  colSpan={roles.length + 1}
                  className="p-2 text-left text-xs uppercase tracking-wide text-muted-foreground"
                >
                  {group.module}
                </th>
              </tr>
              {group.permissions.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="p-2 font-mono text-xs">{p.name}</td>
                  {roles.map((r) => {
                    const checked = r.permissions.some((rp) => rp.id === p.id);
                    return (
                      <td key={r.id} className="p-2 text-center">
                        <Checkbox
                          aria-label={t('roles.toggle', { permission: p.name, role: r.name })}
                          checked={checked}
                          disabled={!canWrite || toggle.isPending}
                          onCheckedChange={(value) =>
                            toggle.mutate({ role: r, permissionId: p.id, granted: value === true })
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

interface RolesBodyProps {
  roles: ReturnType<typeof useRolesQuery>;
  permissions: UseQueryResult<Permission[]>;
  canWrite: boolean;
  canReadPermissions: boolean;
}

function useRolesQuery() {
  return useQuery({ queryKey: keys.roles, queryFn: () => getAdminClient().listRoles() });
}

function RolesBody({ roles, permissions, canWrite, canReadPermissions }: RolesBodyProps) {
  const t = useAdminT();
  if (roles.isPending) return <Skeleton className="h-48" />;
  if (roles.isError) {
    return (
      <ErrorState
        title={t('common.loadError')}
        onRetry={() => void roles.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  return (
    <Tabs defaultValue="list">
      <TabsList>
        <TabsTrigger value="list">{t('roles.tabs.list')}</TabsTrigger>
        {canReadPermissions ? (
          <TabsTrigger value="matrix">{t('roles.tabs.matrix')}</TabsTrigger>
        ) : null}
      </TabsList>
      <TabsContent value="list" className="pt-4">
        <RolesTable roles={roles.data} canWrite={canWrite} />
      </TabsContent>
      <TabsContent value="matrix" className="pt-4">
        {permissions.isError ? (
          <ErrorState
            title={t('common.loadError')}
            onRetry={() => void permissions.refetch()}
            retryLabel={t('common.retry')}
          />
        ) : permissions.data === undefined ? (
          <Skeleton className="h-48" />
        ) : (
          <Matrix roles={roles.data} permissions={permissions.data} canWrite={canWrite} />
        )}
      </TabsContent>
    </Tabs>
  );
}

export function RolesPage() {
  const t = useAdminT();
  const canWrite = usePermission('admin:roles.write');
  const canReadPermissions = usePermission('admin:permissions.read');
  const roles = useRolesQuery();
  const permissions = useQuery({
    queryKey: keys.permissions,
    queryFn: () => getAdminClient().listPermissions(),
    enabled: canReadPermissions,
  });

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title={t('roles.title')} description={t('roles.description')} />
      <RolesBody
        roles={roles}
        permissions={permissions}
        canWrite={canWrite}
        canReadPermissions={canReadPermissions}
      />
    </div>
  );
}
