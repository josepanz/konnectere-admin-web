import { zodResolver } from '@hookform/resolvers/zod';
import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  DialogContent,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Switch,
  Textarea,
} from '@konnectere/ui';
import {
  useInfiniteQuery,
  useQuery,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import type { Page, Setting, SettingHistoryEntry, SettingValue } from '../api/types';
import { LoadMore } from '../components/load-more';
import { useAction } from '../hooks/use-action';
import { useAdminT } from '../i18n/use-admin-t';
import type { TFunction } from '@konnectere/ui';
import { useFormatDateTime } from '../hooks/use-format-date-time';

/** Esquema zod del formulario a partir de los metadatos tipados que publica el BFF. */
export function settingSchema(setting: Setting, t: TFunction): z.ZodType<SettingValue> {
  switch (setting.type) {
    case 'boolean':
      return z.boolean();
    case 'number': {
      const min = setting.min ?? Number.MIN_SAFE_INTEGER;
      const max = setting.max ?? Number.MAX_SAFE_INTEGER;
      return z
        .number({ error: t('settings.notNumber') })
        .int(t('settings.notNumber'))
        .min(min, t('settings.numberRange', { min, max }))
        .max(max, t('settings.numberRange', { min, max }));
    }
    case 'enum':
      return z
        .string()
        .refine((v) => (setting.options ?? []).includes(v), t('settings.invalidOption'));
    default: {
      const max = setting.max ?? 1000;
      const base = z.string().max(max, t('settings.tooLong', { max }));
      return setting.format === 'email' ? z.email(t('common.invalidEmail')).max(max) : base;
    }
  }
}

const show = (value: unknown) => (value === null || value === undefined ? '—' : String(value));

function HistoryList({
  history,
}: {
  history: Pick<
    UseInfiniteQueryResult<SettingHistoryEntry[], Error>,
    'isError' | 'data' | 'refetch'
  >;
}) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  if (history.isError) {
    return (
      <ErrorState
        title={t('common.loadError')}
        onRetry={() => void history.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  if (history.data && history.data.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('settings.historyEmpty')}</p>;
  }
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {(history.data ?? []).map((h) => (
        <li key={h.id} className="rounded-md border border-border p-2">
          <div>
            {show(h.oldValue)} → <strong>{show(h.newValue)}</strong>
          </div>
          <div className="text-xs text-muted-foreground">
            {t('settings.changedBy')} {h.changedBy} · {formatDt(h.changedAt)}
          </div>
        </li>
      ))}
    </ul>
  );
}

function HistoryDialog({ setting, onClose }: { setting: Setting | null; onClose: () => void }) {
  const t = useAdminT();
  const key = setting?.key ?? '';
  const history = useInfiniteQuery<
    Page<SettingHistoryEntry>,
    Error,
    SettingHistoryEntry[],
    readonly unknown[],
    string | undefined
  >({
    queryKey: keys.settingHistory(key),
    enabled: setting !== null,
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getAdminClient().settingHistory(key, {
        limit: 10,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((p) => p.items),
  });
  return (
    <Dialog open={setting !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('settings.historyTitle', { key })}</DialogTitle>
        </DialogHeader>
        <HistoryList history={history} />
        <LoadMore
          visible={Boolean(history.hasNextPage)}
          loading={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        />
      </DialogContent>
    </Dialog>
  );
}

interface SettingControlProps {
  setting: Setting;
  value: SettingValue;
  onChange: (v: SettingValue) => void;
  canWrite: boolean;
}

function SettingControl({ setting, value, onChange, canWrite }: SettingControlProps) {
  if (setting.type === 'boolean') {
    return (
      <Switch
        checked={value === true}
        onCheckedChange={onChange}
        disabled={!canWrite}
        aria-label={setting.key}
      />
    );
  }
  if (setting.type === 'enum') {
    return (
      <Select value={String(value)} onValueChange={onChange} disabled={!canWrite}>
        <SelectTrigger aria-label={setting.key}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(setting.options ?? []).map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  if (setting.type === 'number') {
    return (
      <Input
        type="number"
        aria-label={setting.key}
        value={String(value)}
        disabled={!canWrite}
        onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
      />
    );
  }
  if (setting.format === 'textarea') {
    return (
      <Textarea
        aria-label={setting.key}
        value={String(value)}
        disabled={!canWrite}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <Input
      aria-label={setting.key}
      value={String(value)}
      disabled={!canWrite}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

interface SettingFooterProps {
  setting: Setting;
  canWrite: boolean;
  saving: boolean;
  onHistory: (s: Setting) => void;
  onReset: () => Promise<unknown>;
}

function SettingFooter({ setting, canWrite, saving, onHistory, onReset }: SettingFooterProps) {
  const t = useAdminT();
  return (
    <CardFooter className="gap-2">
      {canWrite ? (
        <Button type="submit" loading={saving}>
          {t('common.save')}
        </Button>
      ) : null}
      <Button type="button" variant="outline" onClick={() => onHistory(setting)}>
        {t('settings.history')}
      </Button>
      {canWrite && !setting.isDefault ? (
        <ConfirmDialog
          trigger={
            <Button type="button" variant="ghost">
              {t('settings.reset')}
            </Button>
          }
          title={t('settings.confirmResetTitle')}
          description={t('settings.confirmReset', { key: setting.key })}
          confirmLabel={t('settings.reset')}
          cancelLabel={t('common.cancel')}
          onConfirm={async () => {
            await onReset().catch(() => undefined);
          }}
        />
      ) : null}
    </CardFooter>
  );
}

function SettingCard({
  setting,
  canWrite,
  onHistory,
}: {
  setting: Setting;
  canWrite: boolean;
  onHistory: (s: Setting) => void;
}) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  const schema = useMemo(() => z.object({ value: settingSchema(setting, t) }), [setting, t]);
  type Values = { value: SettingValue };
  const form = useForm<Values>({
    resolver: zodResolver(schema) as never,
    defaultValues: { value: setting.value },
  });
  useEffect(() => form.reset({ value: setting.value }), [setting.value, setting.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useAction((v: Values) => getAdminClient().setSetting(setting.key, v.value), {
    success: t('common.saved'),
    invalidate: [keys.settings, keys.settingHistory(setting.key)],
  });
  const reset = useAction(() => getAdminClient().resetSetting(setting.key), {
    success: t('settings.resetDone'),
    invalidate: [keys.settings, keys.settingHistory(setting.key)],
  });

  return (
    <Card data-testid={`setting-${setting.key}`}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">{setting.key}</CardTitle>
              <CardDescription>{setting.description}</CardDescription>
            </div>
            <Badge variant={setting.isDefault ? 'outline' : 'info'}>
              {setting.isDefault ? t('settings.default') : t('settings.customized')}
            </Badge>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="sr-only">{setting.key}</FormLabel>
                  <FormControl>
                    <SettingControl
                      setting={setting}
                      value={field.value}
                      onChange={field.onChange}
                      canWrite={canWrite}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {setting.updatedBy ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t('settings.updatedBy', {
                  who: setting.updatedBy,
                  when: formatDt(setting.updatedAt),
                })}
              </p>
            ) : null}
          </CardContent>
          <SettingFooter
            setting={setting}
            canWrite={canWrite}
            saving={save.isPending}
            onHistory={onHistory}
            onReset={() => reset.mutateAsync()}
          />
        </form>
      </Form>
    </Card>
  );
}

interface SettingsBodyProps {
  query: Pick<UseQueryResult<Setting[]>, 'isPending' | 'isError' | 'refetch'>;
  groups: [string, Setting[]][];
  canWrite: boolean;
  onHistory: (s: Setting) => void;
}

function SettingsBody({ query, groups, canWrite, onHistory }: SettingsBodyProps) {
  const t = useAdminT();
  if (query.isPending) return <Skeleton className="h-48" />;
  if (query.isError) {
    return (
      <ErrorState
        title={t('common.loadError')}
        onRetry={() => void query.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  const groupLabel = (group: string) => {
    const key = `settings.groups.${group}`;
    const label = t(key);
    return label === key ? group : label;
  };
  if (groups.length === 0) return <EmptyState title={t('settings.empty')} />;
  return groups.map(([group, settings]) => (
    <section key={group} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{groupLabel(group)}</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {settings.map((s) => (
          <SettingCard key={s.key} setting={s} canWrite={canWrite} onHistory={onHistory} />
        ))}
      </div>
    </section>
  ));
}

export function SettingsPage() {
  const t = useAdminT();
  const canWrite = usePermission('admin:settings.write');
  const [history, setHistory] = useState<Setting | null>(null);
  const query = useQuery({
    queryKey: keys.settings,
    queryFn: () => getAdminClient().listSettings(),
  });

  const groups = useMemo(() => {
    const map = new Map<string, Setting[]>();
    for (const s of query.data ?? []) map.set(s.group, [...(map.get(s.group) ?? []), s]);
    return [...map.entries()];
  }, [query.data]);

  return (
    <div className="flex flex-col gap-6 p-4">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <SettingsBody query={query} groups={groups} canWrite={canWrite} onHistory={setHistory} />
      <HistoryDialog setting={history} onClose={() => setHistory(null)} />
    </div>
  );
}
