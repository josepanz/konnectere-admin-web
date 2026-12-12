export { adminModule, default } from './module';
export {
  createAdminClient,
  DEFAULT_ADMIN_BASE_URL,
  type AdminClient,
  type CreateAdminClientOptions,
} from './api/admin-client';
export type * from './api/types';
export { I18nProvider, messagesFor } from './i18n/i18n';
export { catalogs, en, es, type Messages } from './i18n/messages';
export { ADMIN_BASE_PATH, adminPaths } from './lib/paths';
export { isPermissionName, PERMISSION_PATTERN } from './lib/permission-format';
