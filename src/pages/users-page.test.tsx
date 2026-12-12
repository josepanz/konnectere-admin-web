import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bff, makeUser } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { UsersPage } from './users-page';

setupBffServer();

describe('UsersPage', () => {
  it('lista usuarios con estado, proveedor y enlace al detalle', async () => {
    bff.users[1] = makeUser(2, { status: 'DISABLED', roles: [{ id: 'r-1', name: 'viewer' }] });
    renderPage(<UsersPage />);
    const link = await screen.findByRole('link', { name: 'Usuario 1' });
    expect(link).toHaveAttribute('href', '/admin/users/u-1');
    expect(screen.getByText('Deshabilitado')).toBeInTheDocument();
    expect(screen.getByText('viewer')).toBeInTheDocument();
    expect(screen.getAllByText('Activo').length).toBeGreaterThan(0);
  });

  it('muestra bloqueado cuando lockedUntil está en el futuro', async () => {
    bff.users[0] = makeUser(1, { lockedUntil: new Date(Date.now() + 3_600_000).toISOString() });
    renderPage(<UsersPage />);
    expect(await screen.findByText('Bloqueado')).toBeInTheDocument();
  });

  it('busca en el servidor con debounce', async () => {
    const user = userEvent.setup();
    renderPage(<UsersPage />);
    await screen.findByRole('link', { name: 'Usuario 1' });
    await user.type(
      screen.getByPlaceholderText('Buscar por nombre, usuario o correo'),
      'usuario 2',
    );
    await waitFor(() => expect(bff.calls.some((c) => c.includes('q=usuario+2'))).toBe(true));
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Usuario 1' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: 'Usuario 2' })).toBeInTheDocument();
  });

  it('filtra por estado', async () => {
    const user = userEvent.setup();
    bff.users[2] = makeUser(3, { status: 'DISABLED' });
    renderPage(<UsersPage />);
    await screen.findByRole('link', { name: 'Usuario 1' });
    await user.click(screen.getByRole('combobox', { name: 'Estado' }));
    await user.click(await screen.findByRole('option', { name: 'Deshabilitado' }));
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Usuario 1' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: 'Usuario 3' })).toBeInTheDocument();
  });

  it('pagina por cursor con "Cargar más"', async () => {
    const user = userEvent.setup();
    bff.users = Array.from({ length: 25 }, (_, i) => makeUser(i + 1));
    renderPage(<UsersPage />);
    await screen.findByRole('link', { name: 'Usuario 1' });
    expect(screen.queryByRole('link', { name: 'Usuario 25' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByRole('link', { name: 'Usuario 25' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument();
  });

  it('estado vacío', async () => {
    bff.users = [];
    renderPage(<UsersPage />);
    expect(await screen.findByText('No hay usuarios')).toBeInTheDocument();
  });

  it('sin admin:users.write no ofrece crear', async () => {
    renderPage(<UsersPage />, { permissions: ['admin:users.read'] });
    await screen.findByRole('link', { name: 'Usuario 1' });
    expect(screen.queryByRole('button', { name: 'Nuevo usuario' })).not.toBeInTheDocument();
  });

  describe('alta', () => {
    async function openDialog() {
      const user = userEvent.setup();
      renderPage(<UsersPage />);
      await user.click(await screen.findByRole('button', { name: 'Nuevo usuario' }));
      return { user, dialog: await screen.findByRole('dialog') };
    }

    it('valida identificador y contraseña antes de enviar', async () => {
      const { user, dialog } = await openDialog();
      await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
      expect(await within(dialog).findByText('Indicá correo o usuario.')).toBeInTheDocument();
      expect(within(dialog).getByText('Este campo es obligatorio.')).toBeInTheDocument();
      await user.type(within(dialog).getByLabelText('Correo'), 'no-es-correo');
      await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
      expect(await within(dialog).findByText('Correo inválido.')).toBeInTheDocument();
      expect(bff.calls.some((c) => c.startsWith('create-user'))).toBe(false);
    });

    it('crea con contraseña temporal y refresca el listado', async () => {
      const { user, dialog } = await openDialog();
      await user.type(within(dialog).getByLabelText('Correo'), 'nuevo@example.test');
      await user.type(within(dialog).getByLabelText('Nombre visible'), 'Nuevo Nombre');
      await user.type(within(dialog).getByLabelText('Contraseña temporal'), 'Temporal-1234!');
      await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
      expect(await screen.findByText('Usuario creado.')).toBeInTheDocument();
      expect(bff.calls.find((c) => c.startsWith('create-user'))).toContain(
        '"password":"Temporal-1234!"',
      );
      expect(await screen.findByRole('link', { name: 'Nuevo Nombre' })).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('invitación por correo no pide contraseña', async () => {
      const { user, dialog } = await openDialog();
      await user.click(within(dialog).getByRole('combobox', { name: 'Acceso inicial' }));
      await user.click(await screen.findByRole('option', { name: 'Invitación por correo' }));
      expect(within(dialog).queryByLabelText('Contraseña temporal')).not.toBeInTheDocument();
      await user.type(within(dialog).getByLabelText('Correo'), 'invitado@example.test');
      await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
      expect(await screen.findByText('Usuario creado e invitación enviada.')).toBeInTheDocument();
      expect(bff.calls.find((c) => c.startsWith('create-user'))).toContain('"invite":true');
    });

    it('la invitación exige correo', async () => {
      const { user, dialog } = await openDialog();
      await user.click(within(dialog).getByRole('combobox', { name: 'Acceso inicial' }));
      await user.click(await screen.findByRole('option', { name: 'Invitación por correo' }));
      await user.type(within(dialog).getByLabelText('Usuario (login)'), 'sincorreo');
      await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
      expect(await within(dialog).findByText('La invitación requiere correo.')).toBeInTheDocument();
    });

    it('muestra el detalle del problema (409) como toast y mantiene el diálogo', async () => {
      const { user, dialog } = await openDialog();
      await user.type(within(dialog).getByLabelText('Correo'), 'dup@example.test');
      await user.type(within(dialog).getByLabelText('Contraseña temporal'), 'Temporal-1234!');
      await user.click(within(dialog).getByRole('button', { name: 'Crear' }));
      expect(await screen.findByText('Ya existe un usuario con ese email')).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('cancelar cierra el diálogo', async () => {
      const { user, dialog } = await openDialog();
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
  });
});
