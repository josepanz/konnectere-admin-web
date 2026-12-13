import { defineModule, type KonnectereModule, type NavItem } from '@konnectere/contracts';
import { RequireAuth, RequirePermission } from '@konnectere/auth-web';
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { setModuleHttp } from './api/default-client';
import { DEFAULT_LOCALE, adminText } from './i18n/i18n';
import type { TFunction } from '@konnectere/ui';
import { useAdminT } from './i18n/use-admin-t';
import { ADMIN_BASE_PATH, adminPaths } from './lib/paths';
import { DashboardPage } from './pages/dashboard-page';
import { PermissionsPage } from './pages/permissions-page';
import { RolesPage } from './pages/roles-page';
import { SettingsPage } from './pages/settings-page';
import { UserDetailPage } from './pages/user-detail-page';
import { UsersPage } from './pages/users-page';

// Pantallas de auditoría (y su diff) en chunks aparte: no engordan el arranque del módulo.
const AuditEventsPage = lazy(() =>
  import('./pages/audit-events-page').then((m) => ({ default: m.AuditEventsPage })),
);
const AuditChangesPage = lazy(() =>
  import('./pages/audit-changes-page').then((m) => ({ default: m.AuditChangesPage })),
);
const RecordHistoryPage = lazy(() =>
  import('./pages/record-history-page').then((m) => ({ default: m.RecordHistoryPage })),
);
const AuditIntegrityPage = lazy(() =>
  import('./pages/audit-integrity-page').then((m) => ({ default: m.AuditIntegrityPage })),
);

function RouteLoading() {
  const t = useAdminT();
  return (
    <p role="status" className="p-4">
      {t('common.loading')}
    </p>
  );
}

function guarded(permission: `admin:${string}.${string}`, page: ReactNode): ReactNode {
  return (
    <RequireAuth>
      <RequirePermission permission={permission}>
        <Suspense fallback={<RouteLoading />}>{page}</Suspense>
      </RequirePermission>
    </RequireAuth>
  );
}

/** Árbol de navegación con las etiquetas del catálogo `t` (los ids, rutas y permisos no cambian). */
function buildNavigation(t: TFunction): NavItem[] {
  return [
    {
      id: 'admin',
      label: t('nav.admin'),
      path: adminPaths.dashboard,
      icon: 'settings',
      order: 800,
      children: [
        {
          id: 'admin-dashboard',
          label: t('nav.dashboard'),
          path: adminPaths.dashboard,
          icon: 'dashboard',
          order: 1,
          permission: 'admin:system.read',
        },
        {
          id: 'admin-users',
          label: t('nav.users'),
          path: adminPaths.users,
          icon: 'users',
          order: 2,
          permission: 'admin:users.read',
        },
        {
          id: 'admin-roles',
          label: t('nav.roles'),
          path: adminPaths.roles,
          icon: 'shield',
          order: 3,
          permission: 'admin:roles.read',
        },
        {
          id: 'admin-permissions',
          label: t('nav.permissions'),
          path: adminPaths.permissions,
          icon: 'key',
          order: 4,
          permission: 'admin:permissions.read',
        },
        {
          id: 'admin-audit',
          label: t('nav.audit'),
          path: adminPaths.audit,
          icon: 'file-text',
          order: 5,
          permission: 'admin:audit.read',
        },
        {
          id: 'admin-audit-changes',
          label: t('nav.auditChanges'),
          path: adminPaths.auditChanges,
          icon: 'file-text',
          order: 6,
          permission: 'admin:data-audit.read',
        },
        {
          id: 'admin-audit-integrity',
          label: t('nav.auditIntegrity'),
          path: adminPaths.auditIntegrity,
          icon: 'shield',
          order: 7,
          permission: 'admin:audit.verify',
        },
        {
          id: 'admin-settings',
          label: t('nav.settings'),
          path: adminPaths.settings,
          icon: 'settings',
          order: 8,
          permission: 'admin:settings.read',
        },
      ],
    },
  ];
}

/**
 * Manifest `KonnectereModule` del MFE de administración.
 * Rutas relativas a `basePath` (`/admin`): `dashboard`, `users`, `users/:id`, `roles`, `permissions`, `audit`,
 * `audit/changes`, `audit/records/:source/:table/:recordId`, `audit/integrity`, `settings` (todas privadas, cada una con su `RequirePermission`). Requiere `SessionProvider` de
 * `@konnectere/auth-web` y `QueryClientProvider` en el host.
 */
export const adminModule: KonnectereModule = defineModule({
  id: 'admin',
  displayName: 'Administración',
  version: __ADMIN_WEB_VERSION__,
  basePath: ADMIN_BASE_PATH,
  navigation: buildNavigation(adminText(DEFAULT_LOCALE)),
  routes: {
    private: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', element: guarded('admin:system.read', <DashboardPage />) },
      { path: 'users', element: guarded('admin:users.read', <UsersPage />) },
      { path: 'users/:id', element: guarded('admin:users.read', <UserDetailPage />) },
      { path: 'roles', element: guarded('admin:roles.read', <RolesPage />) },
      { path: 'permissions', element: guarded('admin:permissions.read', <PermissionsPage />) },
      { path: 'audit', element: guarded('admin:audit.read', <AuditEventsPage />) },
      { path: 'audit/changes', element: guarded('admin:data-audit.read', <AuditChangesPage />) },
      {
        path: 'audit/records/:source/:table/:recordId',
        element: guarded('admin:data-audit.read', <RecordHistoryPage />),
      },
      { path: 'audit/integrity', element: guarded('admin:audit.verify', <AuditIntegrityPage />) },
      { path: 'settings', element: guarded('admin:settings.read', <SettingsPage />) },
    ],
  },
  permissions: [
    'admin:users.read',
    'admin:users.write',
    'admin:roles.read',
    'admin:roles.write',
    'admin:permissions.read',
    'admin:permissions.write',
    'admin:audit.read',
    'admin:audit.verify',
    'admin:data-audit.read',
    'admin:settings.read',
    'admin:settings.write',
    'admin:system.read',
  ],
  init(ctx) {
    setModuleHttp(ctx.http);
    // El manifest se crea al importar (sin locale): al iniciar se re-etiqueta la navegación.
    adminModule.navigation.splice(
      0,
      adminModule.navigation.length,
      ...buildNavigation(adminText(ctx.i18n?.locale ?? DEFAULT_LOCALE)),
    );
  },
});

export default adminModule;
