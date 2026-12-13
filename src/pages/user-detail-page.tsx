import { usePermission } from '@konnectere/auth-web';
import { ProblemError } from '@konnectere/contracts';
import {
  Button,
  ConfirmDialog,
  ErrorState,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { UserDetail } from '../api/types';
import { useAction } from '../hooks/use-action';
import { useAdminT } from '../i18n/use-admin-t';
import { userLabel } from '../lib/format';
import { adminPaths } from '../lib/paths';
import { DataTab, userInvalidation } from './user-detail-data-tab';
import { ActivityTab, IdentitiesTab, RolesTab } from './user-detail-tabs';

interface ConfirmActionProps {
  label: string;
  title: string;
  description: string;
  run: () => Promise<unknown>;
  tone?: 'default' | 'destructive';
}

function ConfirmAction({ label, title, description, run, tone = 'default' }: ConfirmActionProps) {
  const t = useAdminT();
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">{label}</Button>}
      title={title}
      description={description}
      confirmLabel={label}
      cancelLabel={t('common.cancel')}
      tone={tone}
      onConfirm={async () => {
        await run().catch(() => undefined);
      }}
    />
  );
}

function UserActions({ user }: { user: UserDetail }) {
  const t = useAdminT();
  const invalidate = userInvalidation(user.id);
  const enable = useAction(() => getAdminClient().enableUser(user.id), {
    success: t('userDetail.enabledDone'),
    invalidate,
  });
  const disable = useAction(() => getAdminClient().disableUser(user.id), {
    success: t('userDetail.disabledDone'),
    invalidate,
  });
  const unlock = useAction(() => getAdminClient().unlockUser(user.id), {
    success: t('userDetail.unlockedDone'),
    invalidate,
  });
  const reset = useAction(() => getAdminClient().forceReset(user.id, true), {
    success: t('userDetail.resetDone'),
    invalidate,
  });
  const locked = user.lockedUntil !== null && new Date(user.lockedUntil) > new Date();

  return (
    <div className="flex flex-wrap gap-2">
      {user.status === 'DISABLED' ? (
        <ConfirmAction
          label={t('userDetail.enable')}
          title={t('userDetail.confirmEnableTitle')}
          description={t('userDetail.confirmEnable')}
          run={() => enable.mutateAsync()}
        />
      ) : (
        <ConfirmAction
          label={t('userDetail.disable')}
          title={t('userDetail.confirmDisableTitle')}
          description={t('userDetail.confirmDisable')}
          run={() => disable.mutateAsync()}
          tone="destructive"
        />
      )}
      {locked ? (
        <ConfirmAction
          label={t('userDetail.unlock')}
          title={t('userDetail.confirmUnlockTitle')}
          description={t('userDetail.confirmUnlock')}
          run={() => unlock.mutateAsync()}
        />
      ) : null}
      <ConfirmAction
        label={t('userDetail.forceReset')}
        title={t('userDetail.confirmResetTitle')}
        description={t('userDetail.confirmReset')}
        run={() => reset.mutateAsync()}
      />
    </div>
  );
}

function UserTabs({ user, canWrite }: { user: UserDetail; canWrite: boolean }) {
  const t = useAdminT();
  return (
    <Tabs defaultValue="data">
      <TabsList>
        <TabsTrigger value="data">{t('userDetail.tabs.data')}</TabsTrigger>
        <TabsTrigger value="identities">{t('userDetail.tabs.identities')}</TabsTrigger>
        <TabsTrigger value="roles">{t('userDetail.tabs.roles')}</TabsTrigger>
        <TabsTrigger value="activity">{t('userDetail.tabs.activity')}</TabsTrigger>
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
  );
}

export function UserDetailPage() {
  const t = useAdminT();
  const { id = '' } = useParams();
  const canWrite = usePermission('admin:users.write');
  const query = useQuery({
    queryKey: keys.user(id),
    queryFn: () => getAdminClient().getUser(id),
    enabled: id !== '',
  });

  if (query.isPending) return <Skeleton className="m-4 h-64" />;
  if (query.isError) {
    const notFound = query.error instanceof ProblemError && query.error.status === 404;
    return (
      <ErrorState
        title={notFound ? t('userDetail.notFound') : t('common.loadError')}
        onRetry={notFound ? undefined : () => void query.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  const user = query.data;

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title={userLabel(user)}
        description={user.email ?? undefined}
        breadcrumbs={[
          { label: t('userDetail.back'), href: adminPaths.users },
          { label: userLabel(user) },
        ]}
        actions={canWrite ? <UserActions user={user} /> : undefined}
      />
      <UserTabs user={user} canWrite={canWrite} />
    </div>
  );
}
