export { adminModule, default } from './module';
export {
  createAdminClient,
  DEFAULT_ADMIN_BASE_URL,
  type AdminClient,
  type CreateAdminClientOptions,
} from './api/admin-client';
export type * from './api/types';
export { adminText } from './i18n/i18n';
export { adminMessages } from './i18n/messages';
export { useAdminT } from './i18n/use-admin-t';
export { ADMIN_BASE_PATH, adminPaths } from './lib/paths';
export { isPermissionName, PERMISSION_PATTERN } from './lib/permission-format';
export type * from './api/audit-types';
export {
  RecordHistoryButton,
  type RecordHistoryButtonProps,
} from './components/record-history-button';
export { ChangeDiff, FieldDiffView } from './components/diff/field-diff-view';
export { DiffModeToggle, type DiffMode } from './components/diff/diff-mode-toggle';
export { OperationBadge } from './components/diff/operation-badge';
export { ChangeSummary, type ChangeSummaryProps } from './components/diff/change-summary';
