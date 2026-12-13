/** Prefijo del módulo en el shell (coincide con `adminModule.basePath`). */
export const ADMIN_BASE_PATH = '/admin';

export const adminPaths = {
  dashboard: `${ADMIN_BASE_PATH}/dashboard`,
  users: `${ADMIN_BASE_PATH}/users`,
  user: (id: string) => `${ADMIN_BASE_PATH}/users/${encodeURIComponent(id)}`,
  roles: `${ADMIN_BASE_PATH}/roles`,
  permissions: `${ADMIN_BASE_PATH}/permissions`,
  audit: `${ADMIN_BASE_PATH}/audit`,
  auditChanges: `${ADMIN_BASE_PATH}/audit/changes`,
  auditIntegrity: `${ADMIN_BASE_PATH}/audit/integrity`,
  recordHistory: (source: string, table: string, recordId: string) =>
    `${ADMIN_BASE_PATH}/audit/records/${encodeURIComponent(source)}/${encodeURIComponent(table)}/${encodeURIComponent(recordId)}`,
  settings: `${ADMIN_BASE_PATH}/settings`,
} as const;
