import { moduleSchema, type NavItem } from '@konnectere/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider } from '@konnectere/auth-web';
import { ThemeProvider } from '@konnectere/ui';
import { describe, expect, it, vi } from 'vitest';
import adminModule, { adminModule as named } from './module';
import { bff } from './test/bff';
import { renderPage } from './test/render';
import { setupBffServer } from './test/setup-msw';
import { setModuleHttp } from './api/default-client';

setupBffServer();

const flat = (items: NavItem[]): NavItem[] => items.flatMap((i) => [i, ...flat(i.children ?? [])]);

describe('adminModule', () => {
  it('cumple el contrato KonnectereModule', () => {
    expect(named).toBe(adminModule);
    expect(() => moduleSchema.parse(adminModule)).not.toThrow();
    expect(adminModule).toMatchObject({ id: 'admin', basePath: '/admin' });
    expect(adminModule.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('las rutas son relativas al basePath y todas privadas', () => {
    expect(adminModule.routes.public).toBeUndefined();
    const paths = adminModule.routes.private.map((r) => r.path ?? '(index)');
    expect(paths).toEqual([
      '(index)',
      'dashboard',
      'users',
      'users/:id',
      'roles',
      'permissions',
      'audit',
      'audit/changes',
      'audit/records/:source/:table/:recordId',
      'audit/integrity',
      'settings',
    ]);
    expect(paths.every((p) => !p.startsWith('/'))).toBe(true);
  });

  it('la navegación cuelga de /admin, usa íconos por clave y exige un permiso por ítem', () => {
    const items = flat(adminModule.navigation);
    expect(items.every((i) => i.path.startsWith('/admin'))).toBe(true);
    const leaves = items.filter((i) => !i.children);
    expect(leaves.map((l) => [l.path, l.permission, l.icon])).toEqual([
      ['/admin/dashboard', 'admin:system.read', 'dashboard'],
      ['/admin/users', 'admin:users.read', 'users'],
      ['/admin/roles', 'admin:roles.read', 'shield'],
      ['/admin/permissions', 'admin:permissions.read', 'key'],
      ['/admin/audit', 'admin:audit.read', 'file-text'],
      ['/admin/audit/changes', 'admin:data-audit.read', 'file-text'],
      ['/admin/audit/integrity', 'admin:audit.verify', 'shield'],
      ['/admin/settings', 'admin:settings.read', 'settings'],
    ]);
  });

  it('declara los 12 permisos del módulo', () => {
    expect([...(adminModule.permissions ?? [])].sort()).toEqual([
      'admin:audit.read',
      'admin:audit.verify',
      'admin:data-audit.read',
      'admin:permissions.read',
      'admin:permissions.write',
      'admin:roles.read',
      'admin:roles.write',
      'admin:settings.read',
      'admin:settings.write',
      'admin:system.read',
      'admin:users.read',
      'admin:users.write',
    ]);
  });

  function mount(path: string, permissions: string[]) {
    if (bff.session) bff.session = { ...bff.session, permissions };
    const router = createMemoryRouter(
      [
        { path: '/admin', children: adminModule.routes.private },
        { path: '/auth/login', element: <p>login</p> },
      ],
      { initialEntries: [path] },
    );
    return render(
      <ThemeProvider disablePersistence>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <SessionProvider refetchInterval={false} refetchOnWindowFocus={false} refreshSkewMs={0}>
            <RouterProvider router={router} />
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
  }

  it('la ruta índice redirige al panel y cada ruta muestra su pantalla con permiso', async () => {
    mount('/admin', ['admin:system.read']);
    expect(await screen.findByRole('heading', { name: 'Panel del sistema' })).toBeInTheDocument();
  });

  it('sin el permiso de la ruta se muestra acceso denegado', async () => {
    mount('/admin/audit', ['admin:users.read']);
    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Auditoría' })).not.toBeInTheDocument();
  });

  it('cada pantalla de auditoría exige su propio permiso', async () => {
    for (const path of [
      '/admin/audit/changes',
      '/admin/audit/records/crm/contacts/c-1',
      '/admin/audit/integrity',
    ]) {
      const view = mount(path, ['admin:audit.read']);
      expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
      view.unmount();
    }
  });

  it('sin sesión redirige al login', async () => {
    bff.session = null;
    mount('/admin/users', []);
    expect(await screen.findByText('login')).toBeInTheDocument();
  });

  it('renderiza cada pantalla de las rutas', async () => {
    for (const [path, heading] of [
      ['/admin/users', 'Usuarios'],
      ['/admin/roles', 'Roles'],
      ['/admin/permissions', 'Permisos'],
      ['/admin/audit', 'Auditoría'],
      ['/admin/audit/changes', 'Cambios de datos'],
      ['/admin/audit/integrity', 'Integridad'],
      ['/admin/audit/records/crm/contacts/c-1', 'Historial del registro'],
      ['/admin/settings', 'Configuración'],
    ] as const) {
      const view = mount(path, ['platform:admin']);
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('init usa el http del ModuleContext y el locale', async () => {
    const get = vi.fn(async () => ({ items: [] }));
    const http = { baseUrl: '/api/admin/v1', get } as never;
    await adminModule.init?.({
      http,
      env: {},
      events: {} as never,
      session: {} as never,
      i18n: { locale: 'en' },
    });
    expect(adminModule.navigation[0]?.label).toBe('Administration');
    renderPage(<>{adminModule.routes.private[1]?.element}</>, {
      permissions: ['admin:system.read'],
      locale: 'en',
    });
    expect(await screen.findByRole('heading', { name: 'System dashboard' })).toBeInTheDocument();
    await waitFor(() => expect(get).toHaveBeenCalledWith('/system/modules'));
    setModuleHttp(undefined);
    await adminModule.init?.({
      http: undefined as never,
      env: {},
      events: {} as never,
      session: {} as never,
    });
    expect(adminModule.navigation[0]?.label).toBe('Administración');
  });
});
