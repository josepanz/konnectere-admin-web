import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bff } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { PermissionsPage } from './permissions-page';

setupBffServer();

describe('PermissionsPage', () => {
  it('lista permisos con su módulo', async () => {
    renderPage(<PermissionsPage />);
    expect(await screen.findByText('crm:contacts.read')).toBeInTheDocument();
    expect(screen.getAllByText('crm').length).toBeGreaterThan(0);
  });

  it('valida el formato modulo:recurso.accion antes de enviar', async () => {
    const user = userEvent.setup();
    renderPage(<PermissionsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo permiso' }));
    const dialog = await screen.findByRole('dialog');
    for (const bad of ['Mal.Formato', 'sinmodulo.accion', 'crm:solo']) {
      await user.clear(within(dialog).getByLabelText('Permiso'));
      await user.type(within(dialog).getByLabelText('Permiso'), bad);
      await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
      expect(await within(dialog).findByText(/Formato inválido/)).toBeInTheDocument();
    }
    expect(bff.calls.some((c) => c.startsWith('create-perm'))).toBe(false);
  });

  it('crea (incluye platform:admin)', async () => {
    const user = userEvent.setup();
    renderPage(<PermissionsPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo permiso' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Permiso'), 'crm:deals.read');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Permiso creado.')).toBeInTheDocument();
    expect(await screen.findByText('crm:deals.read')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nuevo permiso' }));
    const second = await screen.findByRole('dialog');
    await user.type(within(second).getByLabelText('Permiso'), 'platform:admin');
    await user.click(within(second).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bff.calls).toContain('create-perm:platform:admin'));
  });

  it('edita y elimina con confirmación', async () => {
    const user = userEvent.setup();
    renderPage(<PermissionsPage />);
    await screen.findByText('crm:contacts.read');
    await user.click(screen.getAllByRole('button', { name: 'Editar' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Descripción'), 'Lectura');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(bff.calls.find((c) => c.startsWith('update-perm'))).toContain('Lectura');

    await user.click(screen.getAllByRole('button', { name: 'Eliminar' })[0] as HTMLElement);
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('Permiso eliminado.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('crm:contacts.read')).not.toBeInTheDocument());
  });

  it('sólo lectura: sin acciones', async () => {
    renderPage(<PermissionsPage />, { permissions: ['admin:permissions.read'] });
    await screen.findByText('crm:contacts.read');
    expect(screen.queryByRole('button', { name: 'Nuevo permiso' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });
});
