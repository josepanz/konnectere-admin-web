/** Tipos del contrato de `konnectere-admin-bff` (`/api/admin/v1`). */

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface RoleRef {
  id: string;
  name: string;
}

export interface UserSummary {
  id: string;
  email: string | null;
  username: string | null;
  displayName: string | null;
  status: UserStatus;
  lockedUntil: string | null;
  createdAt: string | null;
  providers: string[];
  roles: RoleRef[];
}

export interface UserIdentity {
  id: string;
  provider: string;
  subject: string;
  email: string | null;
  createdAt: string | null;
}

export interface UserDetail extends UserSummary {
  avatarUrl: string | null;
  failedAttempts: number | null;
  hasPassword: boolean | null;
  identities: UserIdentity[];
  permissions: string[];
}

export interface Permission {
  id: string;
  name: string;
  description: string | null;
  createdAt: string | null;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  createdAt: string | null;
  userCount: number | null;
  permissions: Permission[];
}

export interface UserEvent {
  id: string;
  type: string;
  provider: string | null;
  method: string | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface UserListQuery {
  q?: string | undefined;
  status?: UserStatus | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
}

export interface CreateUserInput {
  email?: string | undefined;
  username?: string | undefined;
  displayName?: string | undefined;
  password?: string | undefined;
  invite: boolean;
}

export interface UserCreated {
  user: UserDetail;
  invitation: { sent: boolean; expiresAt: string | null } | null;
}

export interface UpdateUserInput {
  email?: string | null;
  username?: string | null;
  displayName?: string | null;
}

export type Operation =
  | 'users.list'
  | 'users.create'
  | 'users.update'
  | 'users.status'
  | 'users.unlock'
  | 'users.force-reset'
  | 'users.revoke-sessions'
  | 'users.identities'
  | 'users.identities.unlink-native'
  | 'users.roles'
  | 'users.events'
  | 'roles.crud'
  | 'roles.permissions'
  | 'permissions.crud';

export interface Capabilities {
  adapter: string;
  operations: Record<Operation, boolean>;
}

export type AuditOutcome = 'success' | 'failure';

export interface AuditEvent {
  id: string;
  occurredAt: string;
  receivedAt: string;
  actor: { userId: string; provider: string };
  action: string;
  resource: { type: string; id: string | null };
  module: string;
  outcome: AuditOutcome;
  metadata: Record<string, unknown> | null;
  requestId: string | null;
  source: string;
}

export interface AuditQuery {
  actor?: string | undefined;
  module?: string | undefined;
  action?: string | undefined;
  outcome?: AuditOutcome | undefined;
  from?: string | undefined;
  to?: string | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
}

export type SettingValue = string | number | boolean;

export interface Setting {
  key: string;
  group: string;
  description: string;
  type: 'string' | 'number' | 'boolean' | 'enum';
  format?: 'email' | 'url' | 'textarea';
  options?: string[];
  min?: number;
  max?: number;
  default: SettingValue;
  value: SettingValue;
  isDefault: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SettingHistoryEntry {
  id: string;
  key: string;
  oldValue: unknown;
  newValue: unknown;
  changedBy: string;
  changedAt: string;
  requestId: string | null;
}

export interface ModuleStatus {
  id: string;
  url: string;
  status: 'up' | 'down';
  detail: string | null;
  version: string | null;
  latencyMs: number | null;
  checkedAt: string;
}
