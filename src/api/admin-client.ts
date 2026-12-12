import { createFetchHttpClient, type HttpClient } from '@konnectere/contracts';
import type {
  AuditEvent,
  AuditQuery,
  Capabilities,
  CreateUserInput,
  ModuleStatus,
  Page,
  Permission,
  Role,
  Setting,
  SettingHistoryEntry,
  SettingValue,
  UpdateUserInput,
  UserCreated,
  UserDetail,
  UserEvent,
  UserListQuery,
  UserSummary,
} from './types';

export const DEFAULT_ADMIN_BASE_URL = '/api/admin/v1';

export interface AdminClient {
  readonly baseUrl: string;
  capabilities(): Promise<Capabilities>;

  listUsers(query?: UserListQuery): Promise<Page<UserSummary>>;
  getUser(id: string): Promise<UserDetail>;
  createUser(input: CreateUserInput): Promise<UserCreated>;
  updateUser(id: string, patch: UpdateUserInput): Promise<UserDetail>;
  enableUser(id: string): Promise<void>;
  disableUser(id: string): Promise<{ sessionsRevoked: number | null }>;
  unlockUser(id: string): Promise<void>;
  forceReset(id: string, revokeSessions?: boolean): Promise<{ expiresAt: string | null }>;
  revokeSessions(id: string): Promise<{ revoked: number | null }>;
  deleteIdentity(userId: string, identityId: string): Promise<void>;
  assignRole(userId: string, roleId: string): Promise<void>;
  removeRole(userId: string, roleId: string): Promise<void>;
  userEvents(id: string, query?: { limit?: number; cursor?: string }): Promise<Page<UserEvent>>;

  listRoles(): Promise<Role[]>;
  createRole(input: {
    name: string;
    description?: string;
    permissionIds?: string[];
  }): Promise<Role>;
  updateRole(id: string, patch: { name?: string; description?: string | null }): Promise<Role>;
  deleteRole(id: string): Promise<void>;
  setRolePermissions(id: string, permissionIds: string[]): Promise<Role>;

  listPermissions(): Promise<Permission[]>;
  createPermission(input: { name: string; description?: string }): Promise<Permission>;
  updatePermission(
    id: string,
    patch: { name?: string; description?: string | null },
  ): Promise<Permission>;
  deletePermission(id: string): Promise<void>;

  listAuditEvents(query?: AuditQuery): Promise<Page<AuditEvent>>;
  /** URL de descarga del CSV (navegación directa: la cookie de sesión viaja sola). */
  auditExportUrl(query?: Omit<AuditQuery, 'limit' | 'cursor'>): string;

  listSettings(): Promise<Setting[]>;
  setSetting(key: string, value: SettingValue): Promise<Setting>;
  resetSetting(key: string): Promise<Setting>;
  settingHistory(
    key: string,
    query?: { limit?: number; cursor?: string },
  ): Promise<Page<SettingHistoryEntry>>;

  systemModules(): Promise<ModuleStatus[]>;
}

export interface CreateAdminClientOptions {
  /** Por defecto `/api/admin/v1`. Se ignora si se pasa `http`. */
  baseUrl?: string;
  /** Cliente HTTP (ej. `ctx.http` del `ModuleContext`). */
  http?: HttpClient;
}

const enc = encodeURIComponent;

/** Quita las barras finales sin regex (evita backtracking superlineal). */
function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end -= 1;
  return value.slice(0, end);
}

/** Cliente tipado del BFF de administración. */
export function createAdminClient(options: CreateAdminClientOptions = {}): AdminClient {
  const http =
    options.http ?? createFetchHttpClient({ baseUrl: options.baseUrl ?? DEFAULT_ADMIN_BASE_URL });

  return {
    baseUrl: http.baseUrl,
    capabilities: () => http.get('/capabilities'),

    listUsers: (query) => http.get('/users', { query: { ...query } }),
    getUser: (id) => http.get(`/users/${enc(id)}`),
    createUser: (input) => http.post('/users', input),
    updateUser: (id, patch) => http.patch(`/users/${enc(id)}`, patch),
    async enableUser(id) {
      await http.post(`/users/${enc(id)}/enable`);
    },
    disableUser: (id) => http.post(`/users/${enc(id)}/disable`),
    async unlockUser(id) {
      await http.post(`/users/${enc(id)}/unlock`);
    },
    forceReset: (id, revokeSessions = true) =>
      http.post(`/users/${enc(id)}/force-reset`, { revokeSessions }),
    revokeSessions: (id) => http.post(`/users/${enc(id)}/sessions/revoke`),
    async deleteIdentity(userId, identityId) {
      await http.delete(`/users/${enc(userId)}/identities/${enc(identityId)}`);
    },
    async assignRole(userId, roleId) {
      await http.put(`/users/${enc(userId)}/roles/${enc(roleId)}`);
    },
    async removeRole(userId, roleId) {
      await http.delete(`/users/${enc(userId)}/roles/${enc(roleId)}`);
    },
    userEvents: (id, query) => http.get(`/users/${enc(id)}/events`, { query: { ...query } }),

    async listRoles() {
      return (await http.get<{ items: Role[] }>('/roles')).items;
    },
    createRole: (input) => http.post('/roles', input),
    updateRole: (id, patch) => http.patch(`/roles/${enc(id)}`, patch),
    async deleteRole(id) {
      await http.delete(`/roles/${enc(id)}`);
    },
    setRolePermissions: (id, permissionIds) =>
      http.put(`/roles/${enc(id)}/permissions`, { permissionIds }),

    async listPermissions() {
      return (await http.get<{ items: Permission[] }>('/permissions')).items;
    },
    createPermission: (input) => http.post('/permissions', input),
    updatePermission: (id, patch) => http.patch(`/permissions/${enc(id)}`, patch),
    async deletePermission(id) {
      await http.delete(`/permissions/${enc(id)}`);
    },

    listAuditEvents: (query) => http.get('/audit-events', { query: { ...query } }),
    auditExportUrl(query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query ?? {})) {
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      const qs = params.toString();
      const base = trimTrailingSlashes(http.baseUrl);
      return qs ? `${base}/audit-events/export.csv?${qs}` : `${base}/audit-events/export.csv`;
    },

    async listSettings() {
      return (await http.get<{ items: Setting[] }>('/settings')).items;
    },
    setSetting: (key, value) => http.put(`/settings/${enc(key)}`, { value }),
    resetSetting: (key) => http.delete(`/settings/${enc(key)}`),
    settingHistory: (key, query) =>
      http.get(`/settings/${enc(key)}/history`, { query: { ...query } }),

    async systemModules() {
      return (await http.get<{ items: ModuleStatus[] }>('/system/modules')).items;
    },
  };
}
