import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import type { FormEvent } from 'react';
import type { AuditEventOutcome, AuditEventsQuery } from '../api/audit-types';
import { useAdminT } from '../i18n/use-admin-t';
import { localInputToIso } from '../lib/format';

export interface Draft {
  source: string;
  code: string;
  module: string;
  actor: string;
  outcome: 'all' | AuditEventOutcome;
  resourceType: string;
  traceId: string;
  q: string;
  from: string;
  to: string;
}
export const EMPTY: Draft = {
  source: 'all',
  code: '',
  module: '',
  actor: '',
  outcome: 'all',
  resourceType: '',
  traceId: '',
  q: '',
  from: '',
  to: '',
};

export type EventsFilter = Omit<AuditEventsQuery, 'limit' | 'cursor'>;

export function toQuery(draft: Draft, lang: string): EventsFilter {
  const from = localInputToIso(draft.from);
  const to = localInputToIso(draft.to);
  const text = (v: string) => (v.trim() ? v.trim() : undefined);
  const q: EventsFilter = { lang };
  if (draft.source !== 'all') q.source = draft.source;
  if (draft.outcome !== 'all') q.outcome = draft.outcome;
  const code = text(draft.code)?.toUpperCase();
  if (code) q.code = code;
  for (const key of ['module', 'actor', 'resourceType', 'traceId', 'q'] as const) {
    const v = text(draft[key]);
    if (v) q[key] = v;
  }
  if (from) q.from = from;
  if (to) q.to = to;
  return q;
}

export interface FiltersProps {
  draft: Draft;
  sources: string[];
  showSource: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onApply: () => void;
  onClear: () => void;
}

function TextField({
  id,
  label,
  type = 'text',
  value,
  onChange,
}: {
  id: keyof Draft;
  label: string;
  type?: string;
  value: string;
  onChange: (patch: Partial<Draft>) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`audit-${id}`}>{label}</Label>
      <Input
        id={`audit-${id}`}
        type={type}
        value={value}
        onChange={(e) => onChange({ [id]: e.target.value })}
      />
    </div>
  );
}

function OutcomeSelect({
  value,
  onChange,
}: {
  value: Draft['outcome'];
  onChange: (outcome: Draft['outcome']) => void;
}) {
  const t = useAdminT();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="audit-outcome">{t('audit.outcome')}</Label>
      <Select value={value} onValueChange={(v) => onChange(v as Draft['outcome'])}>
        <SelectTrigger id="audit-outcome">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('common.all')}</SelectItem>
          <SelectItem value="success">{t('audit.outcome.success')}</SelectItem>
          <SelectItem value="failure">{t('audit.outcome.failure')}</SelectItem>
          <SelectItem value="denied">{t('audit.outcome.denied')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function Filters({ draft, sources, showSource, onChange, onApply, onClear }: FiltersProps) {
  const t = useAdminT();
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    onApply();
  };
  return (
    <form
      className="grid gap-3 md:grid-cols-3 xl:grid-cols-5"
      onSubmit={onSubmit}
      aria-label={t('audit.filters')}
    >
      {showSource ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-source">{t('audit.source')}</Label>
          <Select value={draft.source} onValueChange={(v) => onChange({ source: v })}>
            <SelectTrigger id="audit-source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('common.all')}</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <TextField id="code" label={t('audit.code')} value={draft.code} onChange={onChange} />
      <TextField id="module" label={t('audit.module')} value={draft.module} onChange={onChange} />
      <TextField id="actor" label={t('audit.actor')} value={draft.actor} onChange={onChange} />
      <OutcomeSelect value={draft.outcome} onChange={(outcome) => onChange({ outcome })} />
      <TextField
        id="resourceType"
        label={t('audit.resourceType')}
        value={draft.resourceType}
        onChange={onChange}
      />
      <TextField
        id="traceId"
        label={t('audit.traceId')}
        value={draft.traceId}
        onChange={onChange}
      />
      <TextField id="q" label={t('audit.search')} value={draft.q} onChange={onChange} />
      <TextField
        id="from"
        label={t('audit.from')}
        type="datetime-local"
        value={draft.from}
        onChange={onChange}
      />
      <TextField
        id="to"
        label={t('audit.to')}
        type="datetime-local"
        value={draft.to}
        onChange={onChange}
      />
      <div className="flex gap-2 md:col-span-3 xl:col-span-5">
        <Button type="submit">{t('audit.filter')}</Button>
        <Button type="button" variant="outline" onClick={onClear}>
          {t('common.clear')}
        </Button>
      </div>
    </form>
  );
}
