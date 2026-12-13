import { zodResolver } from '@hookform/resolvers/zod';
import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  ConfirmDialog,
  createDataTableColumns,
  DataTable,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  PageHeader,
} from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Permission } from '../api/types';
import { useAction } from '../hooks/use-action';
import { useAdminT } from '../i18n/use-admin-t';
import { isPermissionName } from '../lib/permission-format';

type Values = { name: string; description: string };

function usePermissionSave(editing: Permission | null, onDone: () => void) {
  const t = useAdminT();
  return useAction(
    (v: Values) =>
      editing
        ? getAdminClient().updatePermission(editing.id, {
            name: v.name,
            description: v.description || null,
          })
        : getAdminClient().createPermission({
            name: v.name,
            ...(v.description ? { description: v.description } : {}),
          }),
    {
      success: editing ? t('common.saved') : t('permissions.created'),
      invalidate: [keys.permissions, keys.roles],
      onSuccess: onDone,
    },
  );
}

function PermissionFields({ form }: { form: UseFormReturn<Values> }) {
  const t = useAdminT();
  return (
    <>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('permissions.name')}</FormLabel>
            <FormControl>
              <Input placeholder={t('permissions.namePlaceholder')} {...field} />
            </FormControl>
            <FormDescription>{t('permissions.nameHelp')}</FormDescription>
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

function PermissionDialog({
  permission,
  open,
  onOpenChange,
}: {
  permission: Permission | 'new' | null;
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
          .min(1, t('common.required'))
          .refine(isPermissionName, t('permissions.nameInvalid')),
        description: z.string().trim().max(256),
      }),
    [t],
  );
  const editing = permission !== null && permission !== 'new' ? permission : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '' },
  });
  useEffect(() => {
    if (open) form.reset({ name: editing?.name ?? '', description: editing?.description ?? '' });
  }, [open, editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = usePermissionSave(editing, () => onOpenChange(false));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? t('permissions.editTitle') : t('permissions.new')}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-3"
            onSubmit={form.handleSubmit((v) => save.mutate(v))}
            noValidate
          >
            <PermissionFields form={form} />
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

const columnHelper = createDataTableColumns<Permission>();

function usePermissionColumns(
  canWrite: boolean,
  onEdit: (permission: Permission) => void,
  onDelete: (permission: Permission) => void,
) {
  const t = useAdminT();
  return useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('name', {
          header: t('permissions.name'),
          cell: (i) => <code className="text-xs">{i.getValue()}</code>,
        }),
        columnHelper.accessor((r) => r.name.split(':')[0] ?? '', {
          id: 'module',
          header: t('permissions.module'),
        }),
        columnHelper.accessor((r) => r.description ?? '', {
          id: 'description',
          header: t('common.description'),
        }),
        columnHelper.display({
          id: 'actions',
          header: t('common.actions'),
          cell: (info) =>
            canWrite ? (
              <span className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => onEdit(info.row.original)}>
                  {t('common.edit')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => onDelete(info.row.original)}>
                  {t('common.delete')}
                </Button>
              </span>
            ) : null,
        }),
      ]),
    [t, canWrite, onEdit, onDelete],
  );
}

export function PermissionsPage() {
  const t = useAdminT();
  const canWrite = usePermission('admin:permissions.write');
  const [dialog, setDialog] = useState<Permission | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Permission | null>(null);
  const query = useQuery({
    queryKey: keys.permissions,
    queryFn: () => getAdminClient().listPermissions(),
  });
  const remove = useAction((id: string) => getAdminClient().deletePermission(id), {
    success: t('permissions.deleted'),
    invalidate: [keys.permissions, keys.roles],
  });
  const columns = usePermissionColumns(canWrite, setDialog, setToDelete);

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={t('permissions.title')}
        description={t('permissions.description')}
        actions={
          canWrite ? (
            <Button onClick={() => setDialog('new')}>{t('permissions.new')}</Button>
          ) : undefined
        }
      />
      <DataTable
        aria-label={t('permissions.title')}
        columns={columns}
        data={query.data ?? []}
        getRowId={(r) => r.id}
        loading={query.isPending}
        error={query.isError ? t('common.loadError') : undefined}
        onRetry={() => void query.refetch()}
        emptyTitle={t('permissions.empty')}
        searchable
        initialPageSize={20}
      />
      <PermissionDialog
        permission={dialog}
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t('permissions.confirmDeleteTitle')}
        description={toDelete ? t('permissions.confirmDelete', { name: toDelete.name }) : ''}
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
