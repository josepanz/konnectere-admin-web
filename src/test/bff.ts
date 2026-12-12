import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type {
  AuditEvent,
  Capabilities,
  ModuleStatus,
  Permission,
  Role,
  Setting,
  SettingHistoryEntry,
  UserDetail,
  UserEvent,
} from '../api/types';

export const BASE = '/api/admin/v1';
export const AUTH_BASE = '/api/auth/v1';

export const ALL_PERMISSIONS = [
  'admin:users.read',
  'admin:users.write',
  'admin:roles.read',
  'admin:roles.write',
  'admin:permissions.read',
  'admin:permissions.write',
  'admin:audit.read',
  'admin:settings.read',
  'admin:settings.write',
  'admin:system.read',
];

export function sessionFor(permissions: string[]) {
  return {
    userId: 'admin-1',
    provider: 'local',
    authMethod: 'local',
    username: 'admin',
    email: 'admin@example.test',
    displayName: 'Admin',
    roles: [],
    permissions,
    expiresAt: Date.now() + 30 * 60_000,
  };
}

export function problem(status: number, title: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { type: 'about:blank', title, status, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

export const perm = (n: number, name: string): Permission => ({
  id: `p-${n}`,
  name,
  description: null,
  createdAt: null,
});

export function makeUser(n: number, over: Partial<UserDetail> = {}): UserDetail {
  return {
    id: `u-${n}`,
    email: `user${n}@example.test`,
    username: `user${n}`,
    displayName: `Usuario ${n}`,
    status: 'ACTIVE',
    lockedUntil: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    providers: ['local'],
    roles: [],
    avatarUrl: null,
    failedAttempts: 0,
    hasPassword: true,
    identities: [
      { id: `i-${n}`, provider: 'keycloak', subject: `kc-${n}`, email: null, createdAt: null },
    ],
    permissions: [],
    ...over,
  };
}

export const defaultSettings = (): Setting[] => [
  {
    key: 'general.appName',
    group: 'general',
    description: 'Nombre visible',
    type: 'string',
    default: 'Konnectere',
    value: 'Konnectere',
    isDefault: true,
    updatedAt: null,
    updatedBy: null,
    max: 80,
  },
  {
    key: 'general.supportEmail',
    group: 'general',
    description: 'Soporte',
    type: 'string',
    format: 'email',
    default: 'soporte@example.test',
    value: 'soporte@example.test',
    isDefault: true,
    updatedAt: null,
    updatedBy: null,
  },
  {
    key: 'general.defaultLocale',
    group: 'general',
    description: 'Idioma',
    type: 'enum',
    options: ['es', 'en'],
    default: 'es',
    value: 'es',
    isDefault: true,
    updatedAt: null,
    updatedBy: null,
  },
  {
    key: 'security.sessionIdleMinutes',
    group: 'security',
    description: 'Inactividad',
    type: 'number',
    min: 5,
    max: 1440,
    default: 30,
    value: 45,
    isDefault: false,
    updatedAt: '2026-12-02T10:00:00.000Z',
    updatedBy: 'admin-1',
  },
  {
    key: 'features.betaModules',
    group: 'features',
    description: 'Beta',
    type: 'boolean',
    default: false,
    value: false,
    isDefault: true,
    updatedAt: null,
    updatedBy: null,
  },
];

/** Estado mutable del BFF simulado. */
export const bff = {
  session: sessionFor(ALL_PERMISSIONS) as ReturnType<typeof sessionFor> | null,
  users: [] as UserDetail[],
  roles: [] as Role[],
  permissions: [] as Permission[],
  audit: [] as AuditEvent[],
  settings: [] as Setting[],
  history: [] as SettingHistoryEntry[],
  userEvents: [] as UserEvent[],
  modules: [] as ModuleStatus[],
  calls: [] as string[],
  capabilities: undefined as Capabilities | undefined,
};

export function resetBff(): void {
  bff.session = sessionFor(ALL_PERMISSIONS);
  bff.users = [1, 2, 3].map((n) => makeUser(n));
  bff.permissions = [
    perm(1, 'crm:contacts.read'),
    perm(2, 'crm:contacts.write'),
    perm(3, 'admin:users.read'),
  ];
  bff.roles = [
    {
      id: 'r-1',
      name: 'viewer',
      description: 'Sólo lectura',
      createdAt: null,
      userCount: 2,
      permissions: [bff.permissions[0] as Permission],
    },
    {
      id: 'r-2',
      name: 'editor',
      description: null,
      createdAt: null,
      userCount: null,
      permissions: [],
    },
  ];
  bff.audit = Array.from({ length: 3 }, (_, i) => ({
    id: `a-${i + 1}`,
    occurredAt: '2026-12-05T10:00:00.000Z',
    receivedAt: '2026-12-05T10:00:01.000Z',
    actor: { userId: `actor-${i + 1}`, provider: 'local' },
    action: i === 0 ? 'users.create' : 'roles.update',
    resource: { type: 'user', id: `u-${i + 1}` },
    module: 'admin',
    outcome: i === 2 ? 'failure' : 'success',
    metadata: { n: i },
    requestId: `req-${i}`,
    source: 'admin-bff',
  }));
  bff.settings = defaultSettings();
  bff.history = [
    {
      id: 'h-2',
      key: 'security.sessionIdleMinutes',
      oldValue: 30,
      newValue: 45,
      changedBy: 'admin-1',
      changedAt: '2026-12-02T10:00:00.000Z',
      requestId: null,
    },
    {
      id: 'h-1',
      key: 'security.sessionIdleMinutes',
      oldValue: null,
      newValue: 30,
      changedBy: 'admin-1',
      changedAt: '2026-12-01T10:00:00.000Z',
      requestId: null,
    },
  ];
  bff.userEvents = [1, 2, 3].map((n) => ({
    id: `e-${n}`,
    type: n === 1 ? 'LOGIN' : 'LOGOUT',
    provider: 'local',
    method: 'local',
    ip: `10.0.0.${n}`,
    userAgent: 'Agent',
    createdAt: '2026-12-03T10:00:00.000Z',
  }));
  bff.modules = [
    {
      id: 'auth',
      url: 'http://auth',
      status: 'up',
      detail: null,
      version: '1.1.0',
      latencyMs: 12,
      checkedAt: '2026-12-12T10:00:00.000Z',
    },
    {
      id: 'crm',
      url: 'http://crm',
      status: 'down',
      detail: 'postgres: sin db',
      version: null,
      latencyMs: null,
      checkedAt: '2026-12-12T10:00:00.000Z',
    },
  ];
  bff.calls = [];
  bff.capabilities = {
    adapter: 'konnectere-auth',
    operations: {} as Capabilities['operations'],
  };
}
resetBff();

function paginate<T>(items: T[], limit: number, cursor: string | null, idOf: (item: T) => string) {
  const start = cursor ? items.findIndex((i) => idOf(i) === cursor) + 1 : 0;
  const page = items.slice(start, start + limit);
  const hasMore = start + limit < items.length;
  return { items: page, nextCursor: hasMore ? idOf(page[page.length - 1] as T) : null };
}

const num = (url: URL, key: string, fallback: number) =>
  Number(url.searchParams.get(key) ?? fallback);

export const handlers = [
  http.get(`${AUTH_BASE}/session`, () =>
    bff.session ? HttpResponse.json(bff.session) : problem(401, 'Unauthorized'),
  ),
  http.get(`${BASE}/capabilities`, () => HttpResponse.json(bff.capabilities)),

  http.get(`${BASE}/users`, ({ request }) => {
    const url = new URL(request.url);
    bff.calls.push(`users?${url.searchParams.toString()}`);
    const q = url.searchParams.get('q')?.toLowerCase();
    const status = url.searchParams.get('status');
    const rows = bff.users
      .filter((u) => !status || u.status === status)
      .filter((u) => !q || `${u.displayName} ${u.email} ${u.username}`.toLowerCase().includes(q));
    return HttpResponse.json(
      paginate(rows, num(url, 'limit', 20), url.searchParams.get('cursor'), (u) => u.id),
    );
  }),
  http.get(`${BASE}/users/:id`, ({ params }) => {
    const user = bff.users.find((u) => u.id === params['id']);
    return user
      ? HttpResponse.json(user)
      : problem(404, 'Not Found', { detail: 'Usuario no encontrado' });
  }),
  http.get(`${BASE}/users/:id/events`, ({ request }) => {
    const url = new URL(request.url);
    return HttpResponse.json(
      paginate(bff.userEvents, num(url, 'limit', 20), url.searchParams.get('cursor'), (e) => e.id),
    );
  }),
  http.post(`${BASE}/users`, async ({ request }) => {
    const body = (await request.json()) as {
      email?: string;
      username?: string;
      displayName?: string;
      password?: string;
      invite: boolean;
    };
    bff.calls.push(`create-user:${JSON.stringify(body)}`);
    if (body.email === 'dup@example.test')
      return problem(409, 'Conflict', { detail: 'Ya existe un usuario con ese email' });
    const user = makeUser(bff.users.length + 1, {
      email: body.email ?? null,
      username: body.username ?? null,
      displayName: body.displayName ?? null,
    });
    bff.users.unshift(user);
    return HttpResponse.json(
      { user, invitation: body.invite ? { sent: true, expiresAt: null } : null },
      { status: 201 },
    );
  }),
  http.patch(`${BASE}/users/:id`, async ({ params, request }) => {
    const body = (await request.json()) as Partial<UserDetail>;
    bff.calls.push(`update-user:${JSON.stringify(body)}`);
    const user = bff.users.find((u) => u.id === params['id']);
    if (!user) return problem(404, 'Not Found');
    Object.assign(user, body);
    return HttpResponse.json(user);
  }),
  http.post(`${BASE}/users/:id/enable`, ({ params }) => {
    bff.calls.push(`enable:${String(params['id'])}`);
    const u = bff.users.find((x) => x.id === params['id']);
    if (u) u.status = 'ACTIVE';
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${BASE}/users/:id/disable`, ({ params }) => {
    bff.calls.push(`disable:${String(params['id'])}`);
    const u = bff.users.find((x) => x.id === params['id']);
    if (u) u.status = 'DISABLED';
    return HttpResponse.json({ sessionsRevoked: 2 });
  }),
  http.post(`${BASE}/users/:id/unlock`, ({ params }) => {
    bff.calls.push(`unlock:${String(params['id'])}`);
    const u = bff.users.find((x) => x.id === params['id']);
    if (u) u.lockedUntil = null;
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${BASE}/users/:id/force-reset`, ({ params }) => {
    bff.calls.push(`force-reset:${String(params['id'])}`);
    return HttpResponse.json({ expiresAt: '2026-12-13T00:00:00.000Z', sessionsRevoked: null });
  }),
  http.post(`${BASE}/users/:id/sessions/revoke`, ({ params }) => {
    bff.calls.push(`revoke:${String(params['id'])}`);
    return HttpResponse.json({ revoked: 3 });
  }),
  http.delete(`${BASE}/users/:id/identities/:identityId`, ({ params }) => {
    bff.calls.push(`unlink:${String(params['identityId'])}`);
    const u = bff.users.find((x) => x.id === params['id']);
    if (u) u.identities = u.identities.filter((i) => i.id !== params['identityId']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.put(`${BASE}/users/:id/roles/:roleId`, ({ params }) => {
    bff.calls.push(`assign:${String(params['roleId'])}`);
    const u = bff.users.find((x) => x.id === params['id']);
    const r = bff.roles.find((x) => x.id === params['roleId']);
    if (u && r) u.roles = [...u.roles, { id: r.id, name: r.name }];
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete(`${BASE}/users/:id/roles/:roleId`, ({ params }) => {
    bff.calls.push(`unassign:${String(params['roleId'])}`);
    const u = bff.users.find((x) => x.id === params['id']);
    if (u) u.roles = u.roles.filter((r) => r.id !== params['roleId']);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/roles`, () => HttpResponse.json({ items: bff.roles })),
  http.post(`${BASE}/roles`, async ({ request }) => {
    const body = (await request.json()) as { name: string; description?: string };
    bff.calls.push(`create-role:${body.name}`);
    if (body.name === 'viewer') return problem(409, 'Conflict', { detail: 'Rol: valor duplicado' });
    const role: Role = {
      id: `r-${bff.roles.length + 1}`,
      name: body.name,
      description: body.description ?? null,
      createdAt: null,
      userCount: 0,
      permissions: [],
    };
    bff.roles.push(role);
    return HttpResponse.json(role, { status: 201 });
  }),
  http.patch(`${BASE}/roles/:id`, async ({ params, request }) => {
    const body = (await request.json()) as Partial<Role>;
    bff.calls.push(`update-role:${JSON.stringify(body)}`);
    const role = bff.roles.find((r) => r.id === params['id']);
    if (!role) return problem(404, 'Not Found');
    Object.assign(role, body);
    return HttpResponse.json(role);
  }),
  http.delete(`${BASE}/roles/:id`, ({ params }) => {
    bff.calls.push(`delete-role:${String(params['id'])}`);
    bff.roles = bff.roles.filter((r) => r.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),
  http.put(`${BASE}/roles/:id/permissions`, async ({ params, request }) => {
    const body = (await request.json()) as { permissionIds: string[] };
    bff.calls.push(`set-perms:${String(params['id'])}:${body.permissionIds.join(',')}`);
    const role = bff.roles.find((r) => r.id === params['id']);
    if (!role) return problem(404, 'Not Found');
    role.permissions = bff.permissions.filter((p) => body.permissionIds.includes(p.id));
    return HttpResponse.json(role);
  }),

  http.get(`${BASE}/permissions`, () => HttpResponse.json({ items: bff.permissions })),
  http.post(`${BASE}/permissions`, async ({ request }) => {
    const body = (await request.json()) as { name: string; description?: string };
    bff.calls.push(`create-perm:${body.name}`);
    const p = perm(bff.permissions.length + 1, body.name);
    bff.permissions.push(p);
    return HttpResponse.json(p, { status: 201 });
  }),
  http.patch(`${BASE}/permissions/:id`, async ({ params, request }) => {
    const body = (await request.json()) as Partial<Permission>;
    bff.calls.push(`update-perm:${JSON.stringify(body)}`);
    const p = bff.permissions.find((x) => x.id === params['id']);
    if (!p) return problem(404, 'Not Found');
    Object.assign(p, body);
    return HttpResponse.json(p);
  }),
  http.delete(`${BASE}/permissions/:id`, ({ params }) => {
    bff.calls.push(`delete-perm:${String(params['id'])}`);
    bff.permissions = bff.permissions.filter((p) => p.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/audit-events`, ({ request }) => {
    const url = new URL(request.url);
    bff.calls.push(`audit?${url.searchParams.toString()}`);
    const outcome = url.searchParams.get('outcome');
    const module = url.searchParams.get('module');
    const rows = bff.audit.filter(
      (e) => (!outcome || e.outcome === outcome) && (!module || e.module === module),
    );
    return HttpResponse.json(
      paginate(rows, num(url, 'limit', 50), url.searchParams.get('cursor'), (e) => e.id),
    );
  }),

  http.get(`${BASE}/settings`, () => HttpResponse.json({ items: bff.settings })),
  http.put(`${BASE}/settings/:key`, async ({ params, request }) => {
    const body = (await request.json()) as { value: Setting['value'] };
    bff.calls.push(`set:${String(params['key'])}:${JSON.stringify(body.value)}`);
    const s = bff.settings.find((x) => x.key === params['key']);
    if (!s) return problem(404, 'Not Found');
    Object.assign(s, {
      value: body.value,
      isDefault: false,
      updatedBy: 'admin-1',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });
    return HttpResponse.json(s);
  }),
  http.delete(`${BASE}/settings/:key`, ({ params }) => {
    bff.calls.push(`reset:${String(params['key'])}`);
    const s = bff.settings.find((x) => x.key === params['key']);
    if (!s) return problem(404, 'Not Found');
    Object.assign(s, { value: s.default, isDefault: true, updatedBy: null, updatedAt: null });
    return HttpResponse.json(s);
  }),
  http.get(`${BASE}/settings/:key/history`, ({ params, request }) => {
    const url = new URL(request.url);
    const rows = bff.history.filter((h) => h.key === params['key']);
    return HttpResponse.json(
      paginate(rows, num(url, 'limit', 20), url.searchParams.get('cursor'), (h) => h.id),
    );
  }),

  http.get(`${BASE}/system/modules`, () => HttpResponse.json({ items: bff.modules })),
];

export const server = setupServer(...handlers);
