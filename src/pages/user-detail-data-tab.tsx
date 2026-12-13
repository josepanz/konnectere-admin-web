import { zodResolver } from '@hookform/resolvers/zod';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@konnectere/ui';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { UserDetail } from '../api/types';
import { UserStatusBadge } from '../components/user-status-badge';
import { useAction } from '../hooks/use-action';
import { useAdminT } from '../i18n/use-admin-t';
import type { TFunction } from '@konnectere/ui';
import { useFormatDateTime } from '../hooks/use-format-date-time';

export function userInvalidation(id: string) {
  return [keys.user(id), keys.users, keys.userEvents(id)] as const;
}

function hasPasswordLabel(value: boolean | null, t: TFunction): string {
  if (value === null) return '—';
  return value ? t('common.yes') : t('common.no');
}

function Facts({ user }: { user: UserDetail }) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  const rows: [string, ReactNode][] = [
    [t('users.status'), <UserStatusBadge key="s" user={user} />],
    [t('users.createdAt'), formatDt(user.createdAt)],
    [t('userDetail.failedAttempts'), user.failedAttempts ?? '—'],
    [t('userDetail.lockedUntil'), formatDt(user.lockedUntil)],
    [t('userDetail.hasPassword'), hasPasswordLabel(user.hasPassword, t)],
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

type Values = { displayName: string; email: string; username: string };

function useUserDataForm(user: UserDetail) {
  const t = useAdminT();
  const schema = useMemo(
    () =>
      z.object({
        displayName: z.string().trim(),
        email: z.union([z.literal(''), z.email(t('common.invalidEmail'))]),
        username: z.string().trim(),
      }),
    [t],
  );
  const defaults: Values = {
    displayName: user.displayName ?? '',
    email: user.email ?? '',
    username: user.username ?? '',
  };
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  useEffect(() => form.reset(defaults), [user.id, user.displayName, user.email, user.username]); // eslint-disable-line react-hooks/exhaustive-deps
  return form;
}

function UserDataForm({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useAdminT();
  const form: UseFormReturn<Values> = useUserDataForm(user);
  const save = useAction(
    (v: Values) =>
      getAdminClient().updateUser(user.id, {
        displayName: v.displayName || null,
        email: v.email || null,
        username: v.username || null,
      }),
    { success: t('common.saved'), invalidate: userInvalidation(user.id) },
  );
  return (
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
                <FormLabel>{t(`users.${name}`)}</FormLabel>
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
              {t('common.save')}
            </Button>
          </div>
        ) : null}
      </form>
    </Form>
  );
}

function PermissionBadges({ permissions }: { permissions: string[] }) {
  const t = useAdminT();
  if (permissions.length === 0) {
    return <span className="text-sm text-muted-foreground">{t('userDetail.noPermissions')}</span>;
  }
  return permissions.map((p) => (
    <Badge key={p} variant="outline">
      {p}
    </Badge>
  ));
}

export function DataTab({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useAdminT();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('userDetail.tabs.data')}</CardTitle>
        </CardHeader>
        <CardContent>
          <UserDataForm user={user} canWrite={canWrite} />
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
            <CardTitle className="text-base">{t('userDetail.permissions')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1">
            <PermissionBadges permissions={user.permissions} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
