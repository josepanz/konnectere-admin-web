import type { RecordRef } from './audit-types';

export const keys = {
  capabilities: ['admin', 'capabilities'] as const,
  users: ['admin', 'users'] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  userEvents: (id: string) => ['admin', 'user-events', id] as const,
  roles: ['admin', 'roles'] as const,
  permissions: ['admin', 'permissions'] as const,
  audit: ['admin', 'audit'] as const,
  auditSources: ['admin', 'audit', 'sources'] as const,
  auditConfig: ['admin', 'audit', 'config'] as const,
  auditEvent: (source: string, id: string) => ['admin', 'audit', 'event', source, id] as const,
  auditTrace: (traceId: string) => ['admin', 'audit', 'trace', traceId] as const,
  dataChanges: ['admin', 'audit', 'data-changes'] as const,
  recordHistory: (ref: RecordRef) =>
    ['admin', 'audit', 'history', ref.source, ref.table, ref.recordId] as const,
  recordCompare: (ref: RecordRef, from: number, to: number) =>
    ['admin', 'audit', 'compare', ref.source, ref.table, ref.recordId, from, to] as const,
  settings: ['admin', 'settings'] as const,
  settingHistory: (key: string) => ['admin', 'setting-history', key] as const,
  modules: ['admin', 'modules'] as const,
};
