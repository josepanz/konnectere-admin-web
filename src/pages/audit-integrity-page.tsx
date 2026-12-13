import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  ErrorState,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { AuditSourceInfo, VerifyResult, VerifyScope } from '../api/audit-types';
import { getAdminClient } from '../api/default-client';
import { AuditNav, SourceBadge, SourcesDownNotice } from '../components/audit-bits';
import { useAuditSources } from '../hooks/use-audit-meta';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { auditErrorMessage } from '../lib/audit-error';
import { useAdminT } from '../i18n/use-admin-t';

function ResultBadge({ result }: { result: VerifyResult }) {
  const t = useAdminT();
  if (result.error === 'unavailable')
    return <Badge variant="warning">{t('integrity.unavailable')}</Badge>;
  return (
    <Badge variant={result.ok ? 'success' : 'destructive'}>
      {result.ok ? t('integrity.ok') : t('integrity.broken')}
    </Badge>
  );
}

function ResultDetail({ result }: { result: VerifyResult }) {
  const t = useAdminT();
  if (result.error === 'unavailable') {
    return (
      <p role="status" className="m-0 text-sm">
        {t('integrity.unavailableDetail')}
      </p>
    );
  }
  return (
    <p role={result.ok ? 'status' : 'alert'} className="m-0 text-sm">
      {result.ok
        ? t('integrity.okDetail', { checked: result.checked })
        : t('integrity.brokenDetail', {
            seq: result.brokenAt?.seq ?? '?',
            code: result.brokenAt?.code ?? '—',
          })}
    </p>
  );
}

function ResultCard({ result }: { result: VerifyResult }) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return (
    <li>
      <article
        aria-label={t('integrity.resultFor', {
          source: result.source,
          scope: t(`integrity.scope.${result.scope}`),
        })}
        className="flex flex-col gap-1 rounded-md border p-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <SourceBadge source={result.source} />
          <Badge variant="outline">{t(`integrity.scope.${result.scope}`)}</Badge>
          <ResultBadge result={result} />
        </div>
        <ResultDetail result={result} />
        <p className="m-0 text-xs text-muted-foreground">
          {t('integrity.verifiedAt', { at: formatDt(result.verifiedAt) })}
        </p>
      </article>
    </li>
  );
}

function SourceRow({
  source: s,
  canVerify,
  running,
  onVerify,
}: {
  source: AuditSourceInfo;
  canVerify: boolean;
  running: boolean;
  onVerify: () => void;
}) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm">
      <SourceBadge source={s.id} />
      <Badge variant={s.status === 'up' ? 'success' : 'warning'}>
        {t(`integrity.status.${s.status}`)}
      </Badge>
      {s.lastSeenAt ? (
        <span className="text-xs text-muted-foreground">
          {t('integrity.lastSeen', { at: formatDt(s.lastSeenAt) })}
        </span>
      ) : null}
      <Button
        type="button"
        size="sm"
        className="ml-auto"
        disabled={!canVerify || s.status !== 'up' || !s.capabilities.includes('verify')}
        loading={running}
        aria-label={t('integrity.verifySource', { source: s.id })}
        onClick={onVerify}
      >
        {t('integrity.verify')}
      </Button>
    </li>
  );
}

function ScopeSelect({
  value,
  onChange,
}: {
  value: VerifyScope;
  onChange: (scope: VerifyScope) => void;
}) {
  const t = useAdminT();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="integrity-scope">{t('integrity.scopeLabel')}</Label>
      <Select value={value} onValueChange={(v) => onChange(v as VerifyScope)}>
        <SelectTrigger id="integrity-scope">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('integrity.scope.all')}</SelectItem>
          <SelectItem value="events">{t('integrity.scope.events')}</SelectItem>
          <SelectItem value="data">{t('integrity.scope.data')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function AuditIntegrityPage() {
  const t = useAdminT();
  const canVerify = usePermission('admin:audit.verify');
  const { sources, isPending, isError, refetch } = useAuditSources();
  const [scope, setScope] = useState<VerifyScope>('all');
  const [results, setResults] = useState<VerifyResult[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const verify = useMutation({
    mutationFn: (source: string | undefined) =>
      getAdminClient().verifyAudit({ ...(source ? { source } : {}), scope }),
    onSuccess: (data) =>
      setResults((cur) => [
        ...data,
        ...cur.filter((r) => !data.some((d) => d.source === r.source && d.scope === r.scope)),
      ]),
    onSettled: () => setRunning(null),
  });
  const verifiable = sources.filter((s) => s.capabilities.includes('verify'));
  const run = (source: string | undefined) => {
    setRunning(source ?? '*');
    verify.mutate(source);
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title={t('integrity.title')} description={t('integrity.description')} />
      <AuditNav />
      <SourcesDownNotice sources={sources} />
      {isError ? (
        <ErrorState description={t('audit.sourcesError')} onRetry={refetch} />
      ) : isPending ? (
        <p role="status">{t('common.loading')}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <ScopeSelect value={scope} onChange={setScope} />
            <Button
              type="button"
              disabled={!canVerify || verifiable.length === 0}
              loading={running === '*'}
              onClick={() => run(undefined)}
            >
              {t('integrity.verifyAll')}
            </Button>
          </div>
          <ul aria-label={t('integrity.sources')} className="m-0 flex list-none flex-col gap-2 p-0">
            {sources.map((s) => (
              <SourceRow
                key={s.id}
                source={s}
                canVerify={canVerify}
                running={running === s.id}
                onVerify={() => run(s.id)}
              />
            ))}
          </ul>
          {verify.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {auditErrorMessage(verify.error, t, 'integrity.error')}
            </p>
          ) : null}
          {results.length > 0 ? (
            <ul
              aria-label={t('integrity.results')}
              className="m-0 flex list-none flex-col gap-2 p-0"
            >
              {results.map((r) => (
                <ResultCard key={`${r.source}/${r.scope}`} result={r} />
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  );
}
