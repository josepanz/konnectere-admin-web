import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { AuditEventsPage } from './audit-events-page';
import { PermissionsPage } from './permissions-page';
import { RolesPage } from './roles-page';
import { UsersPage } from './users-page';

setupBffServer();

describe('páginas de admin en inglés', () => {
  it('usuarios: textos, aria-labels y fecha localizada', async () => {
    renderPage(<UsersPage />, {
      permissions: ['admin:users.read', 'admin:users.write'],
      locale: 'en',
    });
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Users' });
    expect(within(table).getByText('Created')).toBeInTheDocument();
    expect(within(table).getAllByText('Active').length).toBeGreaterThan(0);
    expect(within(table).getAllByText(/Dec \d, 2026/).length).toBeGreaterThan(0);
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New user' })).toBeInTheDocument();
  });

  it('el mismo listado en es usa formato de fecha español', async () => {
    renderPage(<UsersPage />, { locale: 'es' });
    const table = await screen.findByRole('table', { name: 'Usuarios' });
    expect((await within(table).findAllByText(/\bdic\b/i)).length).toBeGreaterThan(0);
  });

  it('roles: matriz con aria-label interpolado', async () => {
    const user = userEvent.setup();
    renderPage(<RolesPage />, { locale: 'en' });
    expect(await screen.findByRole('heading', { name: 'Roles' })).toBeInTheDocument();
    await user.click(await screen.findByRole('tab', { name: 'Permission matrix' }));
    expect((await screen.findAllByRole('checkbox'))[0]?.getAttribute('aria-label')).toMatch(/ in /);
  });

  it('permisos y auditoría', async () => {
    renderPage(<PermissionsPage />, { permissions: ['admin:permissions.read'], locale: 'en' });
    expect(await screen.findByRole('heading', { name: 'Permissions' })).toBeInTheDocument();
    renderPage(<AuditEventsPage />, { locale: 'en' });
    expect(await screen.findByRole('link', { name: 'Export CSV' })).toBeInTheDocument();
    expect(await screen.findByText('Permiso denegado')).toBeInTheDocument();
    expect(await screen.findAllByText('Denied')).not.toHaveLength(0);
  });
});
