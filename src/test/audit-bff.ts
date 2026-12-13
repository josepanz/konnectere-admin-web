import { http, HttpResponse } from 'msw';
import type {
  AuditConfig,
  AuditEvent,
  AuditSourceInfo,
  DataChange,
  FieldDiff,
  RecordHistory,
  VerifyResult,
} from '../api/audit-types';

const BASE = '/api/admin/v1/audit';

const diff = (
  field: string,
  kind: FieldDiff['kind'],
  before: unknown,
  after: unknown,
): FieldDiff => ({
  field,
  kind,
  // §9.1: `redacted` sin before/after; `added` sin before; `removed` sin after.
  ...(kind === 'redacted' || kind === 'added' ? {} : { before }),
  ...(kind === 'redacted' || kind === 'removed' ? {} : { after }),
});

/** Cambios de datos del contacto `c-1` (crm) y de otros registros, más reciente primero. */
export function makeChanges(): DataChange[] {
  const base = { source: 'crm', module: 'crm', table: 'contacts' };
  return [
    {
      ...base,
      id: 'dc-4',
      recordId: 'c-1',
      operation: 'update',
      version: 4,
      at: '2026-12-10T15:30:00.000Z',
      actor: 'ana',
      reason: 'Normalización de dirección',
      traceId: 'trace-1',
      changedColumns: ['address', 'tags', 'password_hash'],
      fields: [
        diff(
          'address',
          'changed',
          { city: 'Asunción', geo: { lat: -25.3, lng: -57.6 }, zip: '1209' },
          { city: 'Luque', geo: { lat: -25.27, lng: -57.6 }, zip: '1209' },
        ),
        diff('tags', 'changed', ['vip', 'nuevo'], ['vip', 'recurrente', 'b2b']),
        diff('password_hash', 'redacted', null, null),
      ],
    },
    {
      ...base,
      id: 'dc-3',
      recordId: 'c-1',
      operation: 'update',
      version: 3,
      at: '2026-12-08T09:00:00.000Z',
      actor: 'luis',
      traceId: 'trace-2',
      changedColumns: ['phone', 'nickname'],
      fields: [
        diff('phone', 'added', null, '+595981000111'),
        diff('nickname', 'removed', 'Cuqui', null),
      ],
    },
    {
      ...base,
      id: 'dc-2',
      recordId: 'c-1',
      operation: 'update',
      version: 2,
      at: '2026-12-06T12:00:00.000Z',
      actor: 'ana',
      reason: 'Corrección de correo',
      changedColumns: ['email'],
      fields: [diff('email', 'changed', 'maria@viejo.test', 'maria@example.test')],
    },
    {
      ...base,
      id: 'dc-1',
      recordId: 'c-1',
      operation: 'insert',
      version: 1,
      at: '2026-12-05T08:00:00.000Z',
      actor: 'system:import',
      changedColumns: ['id', 'email', 'nickname'],
      fields: [
        diff('id', 'added', null, 'c-1'),
        diff('email', 'added', null, 'maria@viejo.test'),
        diff('nickname', 'added', null, 'Cuqui'),
      ],
    },
    {
      source: 'konnectere',
      module: 'admin',
      table: 'roles',
      id: 'dc-r2',
      recordId: 'r-7',
      operation: 'update',
      version: 2,
      at: '2026-12-09T10:00:00.000Z',
      actor: 'admin-1',
      traceId: 'trace-3',
      changedColumns: ['name'],
      fields: [diff('name', 'changed', 'viewer', 'reader')],
    },
    {
      source: 'konnectere',
      module: 'admin',
      table: 'roles',
      id: 'dc-r3',
      recordId: 'r-8',
      operation: 'delete',
      version: 5,
      at: '2026-12-11T10:00:00.000Z',
      actor: 'admin-1',
      traceId: 'trace-3',
      changedColumns: ['name'],
      fields: [diff('name', 'removed', 'temporal', null)],
    },
  ];
}

export function makeEvents(): AuditEvent[] {
  const e = (n: number, over: Partial<AuditEvent>): AuditEvent => ({
    id: `ev-${n}`,
    source: 'konnectere',
    seq: n,
    at: '2026-12-10T15:30:00.000Z',
    code: 'USER_UPDATED',
    name: 'Usuario actualizado',
    description: 'Se modificó un usuario.',
    outcome: 'success',
    actor: { id: 'admin-1', provider: 'local', display: 'Admin' },
    module: 'admin',
    resource: { type: 'user', id: 'u-1' },
    dataChangesCount: 0,
    ...over,
  });
  return [
    e(5, {
      code: 'CONTACT_UPDATED',
      name: 'Contacto actualizado',
      description: 'Se editó un contacto del CRM.',
      module: 'crm',
      actor: { id: 'ana', provider: 'keycloak', display: 'Ana Gómez' },
      resource: { type: 'contact', id: 'c-1' },
      traceId: 'trace-1',
      ip: '10.0.*.*',
      userAgent: 'Firefox 140 / Windows',
      detail: { fields: ['address', 'tags'], nested: { a: { b: 1 } } },
      hash: 'abc123',
      dataChangesCount: 1,
    }),
    e(4, {
      code: 'PERMISSION_DENIED',
      name: 'Permiso denegado',
      description: 'Se rechazó el acceso por falta de permiso.',
      outcome: 'denied',
      actor: { id: 'user-9', provider: 'local' },
      at: '2026-12-10T14:00:00.000Z',
      resource: { type: 'route', id: '/admin/roles' },
      traceId: 'trace-9',
    }),
    e(3, {
      code: 'LOGIN_FAILED',
      name: 'Inicio de sesión fallido',
      description: 'Credenciales inválidas.',
      outcome: 'failure',
      actor: { id: 'user-7', provider: 'local' },
      at: '2026-12-10T13:00:00.000Z',
      resource: { type: 'session' },
      module: 'auth',
      ip: '190.0.*.*',
    }),
    e(2, {
      code: 'ROLE_UPDATED',
      name: 'Rol actualizado',
      description: 'Se modificó un rol.',
      at: '2026-12-09T10:00:00.000Z',
      resource: { type: 'role', id: 'r-7' },
      traceId: 'trace-3',
      dataChangesCount: 2,
    }),
    e(1, {
      id: 'g-1',
      source: 'guardian',
      code: 'LOGIN_SUCCEEDED',
      name: 'Inicio de sesión',
      description: 'Inicio de sesión correcto.',
      at: '2026-12-09T09:00:00.000Z',
      module: 'guardian',
      actor: { id: 'gu-1', provider: 'guardian' },
      resource: { type: 'session' },
    }),
  ];
}

export function makeSources(): AuditSourceInfo[] {
  return [
    {
      id: 'konnectere',
      kind: 'internal',
      status: 'up',
      lastSeenAt: '2026-12-12T10:00:00.000Z',
      capabilities: ['events', 'data', 'verify'],
    },
    { id: 'crm', kind: 'internal', status: 'up', capabilities: ['data', 'verify'] },
    {
      id: 'guardian',
      kind: 'external',
      status: 'up',
      lastSeenAt: '2026-12-12T09:59:00.000Z',
      capabilities: ['events', 'data', 'verify'],
    },
  ];
}

export const auditState = {
  sources: makeSources(),
  events: makeEvents(),
  changes: makeChanges(),
  config: {
    logsUrlTemplate: 'https://logs.example.test/?q={traceId}',
    guardian: { enabled: true },
  } as AuditConfig,
  /** Si se define, la verificación de esa fuente falla en ese `seq`. */
  brokenSource: undefined as string | undefined,
  /** Si se define, todos los GET de datos responden ese problem+json (403, 404, 503...). */
  failure: undefined as { status: number; source?: string } | undefined,
  /** Si es `true`, el detalle de evento marca `dataChangesTruncated`. */
  truncated: false,
  calls: [] as string[],
};

export function resetAudit(): void {
  auditState.sources = makeSources();
  auditState.events = makeEvents();
  auditState.changes = makeChanges();
  auditState.config = {
    logsUrlTemplate: 'https://logs.example.test/?q={traceId}',
    guardian: { enabled: true },
  };
  auditState.brokenSource = undefined;
  auditState.failure = undefined;
  auditState.truncated = false;
  auditState.calls = [];
}

function problem(status: number, title: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { type: 'about:blank', title, status, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Respuesta de error forzada por `auditState.failure` (§9.1.9). */
function forced() {
  const f = auditState.failure;
  if (!f) return null;
  return f.status === 503
    ? problem(503, 'Fuente de auditoría no disponible', {
        type: 'https://konnectere.dev/problems/audit-source-unavailable',
        ...(f.source ? { source: f.source } : {}),
      })
    : problem(f.status, 'Error');
}

function paginate<T>(items: T[], limit: number, cursor: string | null, idOf: (i: T) => string) {
  const start = cursor ? items.findIndex((i) => idOf(i) === cursor) + 1 : 0;
  const page = items.slice(start, start + limit);
  const hasMore = start + limit < items.length;
  return { items: page, nextCursor: hasMore ? idOf(page[page.length - 1] as T) : null };
}

const active = () =>
  new Set(auditState.sources.filter((s) => s.status !== 'disabled').map((s) => s.id));

function filterEvents(url: URL): AuditEvent[] {
  const p = url.searchParams;
  const q = p.get('q')?.toLowerCase();
  return auditState.events
    .filter((e) => active().has(e.source))
    .filter((e) => !p.get('source') || e.source === p.get('source'))
    .filter((e) => !p.get('code') || e.code === p.get('code'))
    .filter((e) => !p.get('module') || e.module === p.get('module'))
    .filter((e) => !p.get('actor') || e.actor.id === p.get('actor'))
    .filter((e) => !p.get('outcome') || e.outcome === p.get('outcome'))
    .filter((e) => !p.get('traceId') || e.traceId === p.get('traceId'))
    .filter((e) => !q || `${e.code} ${e.name}`.toLowerCase().includes(q));
}

function filterChanges(url: URL): DataChange[] {
  const p = url.searchParams;
  return auditState.changes
    .filter((c) => active().has(c.source))
    .filter((c) => !p.get('source') || c.source === p.get('source'))
    .filter((c) => !p.get('module') || c.module === p.get('module'))
    .filter((c) => !p.get('table') || c.table === p.get('table'))
    .filter((c) => !p.get('recordId') || c.recordId === p.get('recordId'))
    .filter((c) => !p.get('actor') || c.actor === p.get('actor'))
    .filter((c) => !p.get('operation') || c.operation === p.get('operation'))
    .filter((c) => !p.get('traceId') || c.traceId === p.get('traceId'));
}

function recordItems(source: string, table: string, id: string): DataChange[] {
  return auditState.changes
    .filter((c) => c.source === source && c.table === table && c.recordId === id)
    .sort((a, b) => b.version - a.version);
}

function historyFor(items: DataChange[]): Omit<RecordHistory, 'items' | 'nextCursor'> {
  const first = items[items.length - 1] as DataChange;
  const last = items[0] as DataChange;
  const touched = new Set<string>();
  let additions = 0;
  let deletions = 0;
  const contributors = new Map<string, number>();
  for (const c of items) {
    contributors.set(c.actor, (contributors.get(c.actor) ?? 0) + 1);
    for (const f of c.fields) {
      touched.add(f.field);
      if (f.kind === 'added') additions += 1;
      else if (f.kind === 'removed') deletions += 1;
      else {
        additions += 1;
        deletions += 1;
      }
    }
  }
  return {
    record: {
      source: first.source,
      module: first.module,
      table: first.table,
      recordId: first.recordId,
      currentVersion: last.version,
      createdAt: first.at,
      createdBy: first.actor,
      lastChangedAt: last.at,
      lastChangedBy: last.actor,
      deleted: last.operation === 'delete',
    },
    summary: {
      changes: items.length,
      fieldsTouched: touched.size,
      additions,
      deletions,
      contributors: [...contributors].map(([actor, count]) => ({ actor, count })),
    },
  };
}

export const auditHandlers = [
  http.get(`${BASE}/sources`, () => HttpResponse.json(auditState.sources)),
  http.get(`${BASE}/config`, () => HttpResponse.json(auditState.config)),

  http.get(`${BASE}/events/export`, ({ request }) => {
    auditState.calls.push(`export?${new URL(request.url).searchParams.toString()}`);
    return new HttpResponse('id,code\n', { headers: { 'Content-Type': 'text/csv' } });
  }),
  http.get(`${BASE}/events/:source/:id`, ({ params, request }) => {
    const failed = forced();
    if (failed) return failed;
    const ev = auditState.events.find(
      (e) => e.source === params['source'] && e.id === params['id'],
    );
    if (!ev) return problem(404, 'Not Found');
    auditState.calls.push(`event:${ev.id}:lang=${new URL(request.url).searchParams.get('lang')}`);
    const dataChanges = ev.traceId
      ? auditState.changes.filter((c) => c.traceId === ev.traceId)
      : [];
    return HttpResponse.json({ ...ev, dataChanges, dataChangesTruncated: auditState.truncated });
  }),
  http.get(`${BASE}/events`, ({ request }) => {
    const failed = forced();
    if (failed) return failed;
    const url = new URL(request.url);
    auditState.calls.push(`events?${url.searchParams.toString()}`);
    const rows = filterEvents(url);
    return HttpResponse.json(
      paginate(
        rows,
        Number(url.searchParams.get('limit') ?? 50),
        url.searchParams.get('cursor'),
        (e) => e.id,
      ),
    );
  }),
  http.get(`${BASE}/data-changes`, ({ request }) => {
    const failed = forced();
    if (failed) return failed;
    const url = new URL(request.url);
    auditState.calls.push(`changes?${url.searchParams.toString()}`);
    const rows = filterChanges(url);
    return HttpResponse.json(
      paginate(
        rows,
        Number(url.searchParams.get('limit') ?? 50),
        url.searchParams.get('cursor'),
        (c) => c.id,
      ),
    );
  }),
  http.get(`${BASE}/records/:source/:table/:recordId/history`, ({ params, request }) => {
    const failed = forced();
    if (failed) return failed;
    const items = recordItems(
      String(params['source']),
      String(params['table']),
      String(params['recordId']),
    );
    if (items.length === 0) return problem(404, 'Not Found');
    const url = new URL(request.url);
    const page = paginate(
      items,
      Number(url.searchParams.get('limit') ?? 20),
      url.searchParams.get('cursor'),
      (c) => c.id,
    );
    return HttpResponse.json({ ...historyFor(items), ...page });
  }),
  http.get(`${BASE}/records/:source/:table/:recordId/compare`, ({ params, request }) => {
    const url = new URL(request.url);
    const failed = forced();
    if (failed) return failed;
    const from = Number(url.searchParams.get('from'));
    const to = Number(url.searchParams.get('to'));
    if (from > to) return problem(400, 'from debe ser menor o igual que to');
    auditState.calls.push(`compare:${String(from)}-${String(to)}`);
    const items = recordItems(
      String(params['source']),
      String(params['table']),
      String(params['recordId']),
    )
      .filter((c) => c.version > from && c.version <= to)
      .sort((a, b) => a.version - b.version);
    const merged = new Map<string, FieldDiff>();
    for (const c of items) {
      for (const f of c.fields) {
        const prev = merged.get(f.field);
        merged.set(f.field, prev ? { ...f, before: prev.before } : f);
      }
    }
    return HttpResponse.json({ from, to, fields: [...merged.values()] });
  }),
  http.get(`${BASE}/traces/:traceId`, ({ params, request }) => {
    auditState.calls.push(`trace:lang=${new URL(request.url).searchParams.get('lang')}`);
    const traceId = String(params['traceId']);
    return HttpResponse.json({
      traceId,
      events: auditState.events.filter((e) => e.traceId === traceId),
      dataChanges: auditState.changes.filter((c) => c.traceId === traceId),
    });
  }),
  http.post(`${BASE}/verify`, async ({ request }) => {
    const body = (await request.json()) as { source?: string; scope: 'events' | 'data' | 'all' };
    auditState.calls.push(`verify:${body.source ?? '*'}:${body.scope}`);
    // §9.1.10: una entrada por fuente activa con `verify` y por alcance soportado; las caídas, `unavailable`.
    const targets = auditState.sources.filter(
      (s) =>
        s.status !== 'disabled' &&
        s.capabilities.includes('verify') &&
        (!body.source || s.id === body.source),
    );
    const scopes = body.scope === 'all' ? (['events', 'data'] as const) : ([body.scope] as const);
    const results: VerifyResult[] = targets.flatMap((s) =>
      scopes
        .filter((scope) => s.capabilities.includes(scope))
        .map((scope) => {
          const broken = s.id === auditState.brokenSource;
          return {
            source: s.id,
            scope,
            ok: s.status === 'up' && !broken,
            checked: s.status === 'up' ? 120 : 0,
            ...(broken ? { brokenAt: { seq: 42, code: 'ROLE_UPDATED' } } : {}),
            ...(s.status === 'down' ? { error: 'unavailable' as const } : {}),
            verifiedAt: '2026-12-12T11:00:00.000Z',
          };
        }),
    );
    return HttpResponse.json(results);
  }),
];
