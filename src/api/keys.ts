export const keys = {
  capabilities: ['admin', 'capabilities'] as const,
  users: ['admin', 'users'] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  userEvents: (id: string) => ['admin', 'user-events', id] as const,
  roles: ['admin', 'roles'] as const,
  permissions: ['admin', 'permissions'] as const,
  audit: ['admin', 'audit'] as const,
  settings: ['admin', 'settings'] as const,
  settingHistory: (key: string) => ['admin', 'setting-history', key] as const,
  modules: ['admin', 'modules'] as const,
};
