import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  ErrorState,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import type { AuditEvent, DataChange } from '../api/audit-types';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import { useAuditConfig, useAuditLang } from '../hooks/use-audit-meta';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { useAdminT } from '../i18n/use-admin-t';
import { auditErrorMessage } from '../lib/audit-error';
import { changeVersionLabel } from '../lib/diff';
import { adminPaths } from '../lib/paths';
import { buildLogsUrl } from '../lib/relative-time';
import { OutcomeBadge, SourceBadge } from './audit-bits';
import { OperationBadge } from './diff/operation-badge';

export function actorLabel(e: AuditEvent): string {
  return e.actor.display ?? e.actor.id;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 break-all">{children}</dd>
    </>
  );
}

function CopyButton({ value }: { value: string }) {
  const t = useAdminT();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(() => setCopied(true));
  };
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        {t('audit.copy')}
      </Button>
      <span role="status" className="text-xs text-muted-foreground">
        {copied ? t('audit.copied') : ''}
      </span>
    </>
  );
}

function TraceChanges({ changes, truncated }: { changes: DataChange[]; truncated: boolean }) {
  const t = useAdminT();
  return (
    <section aria-labelledby="trace-changes-title" className="flex flex-col gap-2">
      <h3 id="trace-changes-title" className="text-sm font-medium">
        {t('audit.traceChanges')}
      </h3>
      {changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('audit.traceChangesNone')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {changes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
              <OperationBadge operation={c.operation} />
              <Link
                className="underline"
                to={adminPaths.recordHistory(c.source, c.table, c.recordId)}
              >
                {c.table} / {c.recordId}
              </Link>
              <span className="font-mono text-xs">{changeVersionLabel(c)}</span>
            </li>
          ))}
        </ul>
      )}
      {truncated ? (
        <p role="note" className="text-xs text-muted-foreground">
          {t('audit.traceChangesTruncated', { count: changes.length })}
        </p>
      ) : null}
    </section>
  );
}

function EventFields({ event }: { event: AuditEvent }) {
  const t = useAdminT();
  const formatDt = useFormatDateTime();
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
      <Field label={t('audit.actor')}>
        {actorLabel(event)}
        {event.actor.provider ? ` (${event.actor.provider})` : ''}
      </Field>
      <Field label={t('audit.module')}>{event.module}</Field>
      <Field label={t('audit.resource')}>
        {event.resource.id ? `${event.resource.type}:${event.resource.id}` : event.resource.type}
      </Field>
      <Field label={t('audit.date')}>{formatDt(event.at)}</Field>
      <Field label={t('audit.ip')}>{event.ip ?? '—'}</Field>
      <Field label={t('audit.userAgent')}>{event.userAgent ?? '—'}</Field>
      <Field label={t('audit.seq')}>{event.seq}</Field>
      {event.hash ? <Field label={t('audit.hash')}>{event.hash}</Field> : null}
    </dl>
  );
}

function TraceActions({
  traceId,
  onFilterTrace,
}: {
  traceId: string;
  onFilterTrace: (traceId: string) => void;
}) {
  const t = useAdminT();
  const config = useAuditConfig();
  const logsUrl = buildLogsUrl(config?.logsUrlTemplate, traceId);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground">{t('audit.traceId')}</span>
      <code className="font-mono text-xs">{traceId}</code>
      <CopyButton value={traceId} />
      {logsUrl ? (
        <Button asChild size="sm" variant="outline">
          <a href={logsUrl} target="_blank" rel="noopener noreferrer">
            {t('audit.openLogs')}
          </a>
        </Button>
      ) : null}
      <Button type="button" size="sm" variant="outline" onClick={() => onFilterTrace(traceId)}>
        {t('audit.filterTrace')}
      </Button>
    </div>
  );
}

function RelatedEvents({ event }: { event: AuditEvent }) {
  const t = useAdminT();
  const lang = useAuditLang();
  const trace = useQuery({
    queryKey: keys.auditTrace(event.traceId ?? '', lang),
    queryFn: () => getAdminClient().auditTrace(event.traceId as string, lang),
    enabled: Boolean(event.traceId),
  });
  const related = (trace.data?.events ?? []).filter(
    (e) => !(e.source === event.source && e.id === event.id),
  );
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="trace-events-title" className="flex flex-col gap-1">
      <h3 id="trace-events-title" className="text-sm font-medium">
        {t('audit.traceEvents')}
      </h3>
      <ul className="m-0 list-none p-0">
        {related.map((e) => (
          <li key={`${e.source}/${e.id}`}>
            <Badge variant="secondary">{e.code}</Badge> {e.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventDataChanges({ event }: { event: AuditEvent }) {
  const t = useAdminT();
  const lang = useAuditLang();
  const canData = usePermission('admin:data-audit.read');
  const detail = useQuery({
    queryKey: keys.auditEvent(event.source, event.id, lang),
    queryFn: () => getAdminClient().getAuditEvent(event.source, event.id, lang),
    enabled: canData,
  });
  if (!canData) return null;
  if (detail.isPending) return <p role="status">{t('common.loading')}</p>;
  if (detail.isError) return <ErrorState description={auditErrorMessage(detail.error, t)} />;
  return (
    <TraceChanges
      changes={detail.data.dataChanges ?? []}
      truncated={detail.data.dataChangesTruncated === true}
    />
  );
}

export function EventSheetBody({
  event,
  onFilterTrace,
}: {
  event: AuditEvent;
  onFilterTrace: (traceId: string) => void;
}) {
  const t = useAdminT();
  return (
    <div className="flex flex-col gap-4 overflow-y-auto p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{event.code}</Badge>
        <OutcomeBadge outcome={event.outcome} />
        <SourceBadge source={event.source} />
      </div>
      <EventFields event={event} />
      {event.traceId ? (
        <TraceActions traceId={event.traceId} onFilterTrace={onFilterTrace} />
      ) : null}
      <section aria-labelledby="event-detail-title" className="flex flex-col gap-1">
        <h3 id="event-detail-title" className="text-sm font-medium">
          {t('audit.detail')}
        </h3>
        <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">
          {JSON.stringify(event.detail ?? {}, null, 2)}
        </pre>
      </section>
      <RelatedEvents event={event} />
      <EventDataChanges event={event} />
    </div>
  );
}

/** Panel lateral con el detalle de un evento. */
export function EventSheet({
  event,
  onClose,
  onFilterTrace,
}: {
  event: AuditEvent | null;
  onClose: () => void;
  onFilterTrace: (traceId: string) => void;
}) {
  return (
    <Sheet open={event !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{event?.name}</SheetTitle>
          <SheetDescription>{event?.description}</SheetDescription>
        </SheetHeader>
        {event ? <EventSheetBody event={event} onFilterTrace={onFilterTrace} /> : null}
      </SheetContent>
    </Sheet>
  );
}
