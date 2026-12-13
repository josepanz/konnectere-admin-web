import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, bff, server } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { RolesPage } from './roles-page';

setupBffServer();

describe('RolesPage', () => {
  it('lista roles con cantidad de permisos y usuarios', async () => {
    renderPage(<RolesPage />);
    expect(await screen.findByText('viewer')).toBeInTheDocument();
    expect(screen.getByText('Sólo lectura')).toBeInTheDocument();
    expect(screen.getByText('editor')).toBeInTheDocument();
  });

  it('crea un rol y valida el nombre', async () => {
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo rol' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nombre'), '!mal nombre');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByText(/Sólo letras, dígitos/)).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('Nombre'));
    await user.type(within(dialog).getByLabelText('Nombre'), 'ventas');
    await user.type(within(dialog).getByLabelText('Descripción'), 'Equipo comercial');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Rol creado.')).toBeInTheDocument();
    expect(await screen.findByText('Equipo comercial')).toBeInTheDocument();
  });

  it('informa el conflicto (409) al crear un rol repetido', async () => {
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo rol' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nombre'), 'viewer');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Rol: valor duplicado')).toBeInTheDocument();
  });

  it('edita un rol', async () => {
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await screen.findByText('editor');
    await user.click(screen.getAllByRole('button', { name: 'Editar' })[1] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('editor');
    await user.clear(within(dialog).getByLabelText('Nombre'));
    await user.type(within(dialog).getByLabelText('Nombre'), 'editor2');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(bff.calls.find((c) => c.startsWith('update-role'))).toContain('editor2');
  });

  it('elimina con confirmación', async () => {
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await screen.findByText('editor');
    await user.click(screen.getAllByRole('button', { name: 'Eliminar' })[1] as HTMLElement);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/«editor»/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('Rol eliminado.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('editor')).not.toBeInTheDocument());
  });

  it('matriz: agrupa por módulo y alterna permisos con la lista completa', async () => {
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('tab', { name: 'Matriz de permisos' }));
    expect(await screen.findByText('crm')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
    const checked = screen.getByRole('checkbox', { name: 'crm:contacts.read en viewer' });
    expect(checked).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'crm:contacts.write en viewer' }),
    ).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'crm:contacts.write en viewer' }));
    expect(await screen.findByText('Permisos del rol actualizados.')).toBeInTheDocument();
    expect(bff.calls).toContain('set-perms:r-1:p-1,p-2');
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'crm:contacts.write en viewer' })).toBeChecked(),
    );
    await user.click(screen.getByRole('checkbox', { name: 'crm:contacts.read en viewer' }));
    await waitFor(() => expect(bff.calls).toContain('set-perms:r-1:p-2'));
  });

  it('distingue el 403 del proveedor de identidad (502 del BFF) al crear un rol', async () => {
    server.use(
      http.post(`${BASE}/roles`, () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Bad Gateway',
            status: 502,
            detail:
              'Keycloak rechazó la operación (403): la cuenta de servicio no tiene los permisos necesarios',
          },
          { status: 502, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo rol' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nombre'), 'ventas');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/manage-realm \/ manage-clients/)).toBeInTheDocument();
  });

  it('muestra el 403 del propio BFF al asignar permisos sin autorización efectiva', async () => {
    server.use(
      http.put(`${BASE}/roles/:id/permissions`, () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Forbidden resource' },
          { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('tab', { name: 'Matriz de permisos' }));
    await user.click(await screen.findByRole('checkbox', { name: 'crm:contacts.write en viewer' }));
    expect(
      await screen.findByText('No tenés permiso para realizar esta acción.'),
    ).toBeInTheDocument();
  });

  it('matriz vacía sin permisos', async () => {
    const user = userEvent.setup();
    bff.permissions = [];
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('tab', { name: 'Matriz de permisos' }));
    expect(await screen.findByText(/Necesitás al menos un rol y un permiso/)).toBeInTheDocument();
  });

  it('si falla GET /permissions la matriz muestra el error y no "falta un rol"', async () => {
    server.use(http.get(`${BASE}/permissions`, () => new HttpResponse(null, { status: 500 })));
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    await user.click(await screen.findByRole('tab', { name: 'Matriz de permisos' }));
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    expect(screen.queryByText(/Necesitás al menos un rol/)).not.toBeInTheDocument();
  });

  it('sin permisos de escritura no hay acciones y sin permissions.read no hay matriz', async () => {
    renderPage(<RolesPage />, { permissions: ['admin:roles.read'] });
    await screen.findByText('viewer');
    expect(screen.queryByRole('button', { name: 'Nuevo rol' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Matriz de permisos' })).not.toBeInTheDocument();
  });

  it('error de carga con reintento', async () => {
    let fail = true;
    server.use(
      http.get(`${BASE}/roles`, () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ items: [] }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<RolesPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() =>
      expect(screen.queryByText('No pudimos cargar los datos.')).not.toBeInTheDocument(),
    );
  });
});
