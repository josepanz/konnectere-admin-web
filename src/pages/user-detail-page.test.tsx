import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Capabilities } from '../api/types';
import { BASE, bff, makeUser, problem, server } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { UserDetailPage } from './user-detail-page';

setupBffServer();

const open = (id = 'u-1', permissions?: string[]) =>
  renderPage(<UserDetailPage />, {
    route: `/admin/users/${id}`,
    path: '/admin/users/:id',
    ...(permissions ? { permissions } : {}),
  });

async function confirmIn(
  user: ReturnType<typeof userEvent.setup>,
  trigger: string,
  confirm = trigger,
) {
  await user.click(await screen.findByRole('button', { name: trigger }));
  const dialog = await screen.findByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: confirm }));
}

describe('UserDetailPage', () => {
  it('muestra datos, hechos y permisos efectivos', async () => {
    bff.users[0] = makeUser(1, { permissions: ['crm:contacts.read'], failedAttempts: 2 });
    open();
    expect(await screen.findByRole('heading', { name: 'Usuario 1' })).toBeInTheDocument();
    expect(screen.getByLabelText('Correo')).toHaveValue('user1@example.test');
    expect(screen.getByText('crm:contacts.read')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('edita los datos', async () => {
    const user = userEvent.setup();
    open();
    const name = await screen.findByLabelText('Nombre visible');
    await user.clear(name);
    await user.type(name, 'Otro Nombre');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(bff.calls.find((c) => c.startsWith('update-user'))).toContain('Otro Nombre');
  });

  it('valida el correo al editar', async () => {
    const user = userEvent.setup();
    open();
    const email = await screen.findByLabelText('Correo');
    await user.clear(email);
    await user.type(email, 'mal');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Correo inválido.')).toBeInTheDocument();
  });

  it('sólo lectura: sin acciones ni guardar', async () => {
    open('u-1', ['admin:users.read']);
    await screen.findByRole('heading', { name: 'Usuario 1' });
    expect(screen.getByLabelText('Correo')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deshabilitar' })).not.toBeInTheDocument();
  });

  it('deshabilita con confirmación y luego habilita', async () => {
    const user = userEvent.setup();
    open();
    await confirmIn(user, 'Deshabilitar');
    expect(await screen.findByText('Usuario deshabilitado.')).toBeInTheDocument();
    expect(bff.calls).toContain('disable:u-1');
    await confirmIn(user, 'Habilitar');
    expect(await screen.findByText('Usuario habilitado.')).toBeInTheDocument();
    expect(bff.calls).toContain('enable:u-1');
  });

  it('cancelar la confirmación no llama al BFF', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Deshabilitar' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(bff.calls).not.toContain('disable:u-1');
  });

  it('desbloquea sólo si está bloqueado y fuerza el reset', async () => {
    const user = userEvent.setup();
    bff.users[0] = makeUser(1, { lockedUntil: new Date(Date.now() + 3_600_000).toISOString() });
    open();
    await confirmIn(user, 'Desbloquear');
    expect(await screen.findByText('Usuario desbloqueado.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Desbloquear' })).not.toBeInTheDocument(),
    );
    await confirmIn(user, 'Forzar reset de contraseña');
    expect(await screen.findByText('Reset de contraseña enviado.')).toBeInTheDocument();
    expect(bff.calls).toContain('force-reset:u-1');
  });

  it('un error del BFF se informa y no rompe la pantalla', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/users/:id/force-reset`, () =>
        problem(422, 'Unprocessable', { detail: 'El usuario no tiene email' }),
      ),
    );
    open();
    await confirmIn(user, 'Forzar reset de contraseña');
    expect(await screen.findByText('El usuario no tiene email')).toBeInTheDocument();
  });

  it('501 del adaptador se explica como operación no soportada', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/users/:id/unlock`, () => problem(501, 'Not Implemented', { detail: 'x' })),
    );
    bff.users[0] = makeUser(1, { lockedUntil: new Date(Date.now() + 3_600_000).toISOString() });
    open();
    await confirmIn(user, 'Desbloquear');
    expect(
      await screen.findByText(/no está disponible con el proveedor de identidad/),
    ).toBeInTheDocument();
  });

  it('identidades: desvincula con confirmación', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Identidades' }));
    expect(await screen.findByText('kc-1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Desvincular' }));
    expect(await screen.findByText('Identidad desvinculada.')).toBeInTheDocument();
    expect(bff.calls).toContain('unlink:i-1');
    expect(await screen.findByText('Sin identidades vinculadas')).toBeInTheDocument();
  });

  it('identidades: oculta Desvincular en la nativa si capabilities no la soporta', async () => {
    const user = userEvent.setup();
    bff.capabilities = {
      adapter: 'keycloak',
      operations: { 'users.identities.unlink-native': false } as Capabilities['operations'],
    };
    bff.users[0] = makeUser(1, {
      identities: [
        { id: 'keycloak', provider: 'keycloak', subject: 'kc-1', email: null, createdAt: null },
        { id: 'google', provider: 'google', subject: 'g-1', email: null, createdAt: null },
      ],
    });
    open();
    await user.click(await screen.findByRole('tab', { name: 'Identidades' }));
    expect(await screen.findByText('g-1')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Desvincular' })).toHaveLength(1),
    );
  });

  it('roles: asigna y quita', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('tab', { name: 'Roles' }));
    expect(await screen.findByText('Sin roles asignados')).toBeInTheDocument();
    await user.click(await screen.findByRole('combobox', { name: 'Agregar rol' }));
    await user.click(await screen.findByRole('option', { name: 'viewer' }));
    await user.click(screen.getByRole('button', { name: 'Agregar rol' }));
    expect(await screen.findByText('Rol asignado.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Quitar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(await screen.findByText('Rol quitado.')).toBeInTheDocument();
    expect(bff.calls).toEqual(expect.arrayContaining(['assign:r-1', 'unassign:r-1']));
  });

  it('actividad: lista eventos con "Cargar más" y revoca sesiones', async () => {
    const user = userEvent.setup();
    bff.userEvents = Array.from({ length: 25 }, (_, i) => ({
      id: `e-${i}`,
      type: i === 24 ? 'LOGIN_FAILED' : 'LOGIN',
      provider: 'local',
      method: 'local',
      ip: '10.0.0.1',
      userAgent: null,
      createdAt: '2026-12-03T10:00:00.000Z',
    }));
    open();
    await user.click(await screen.findByRole('tab', { name: 'Sesiones y eventos' }));
    await screen.findAllByText('LOGIN');
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByText('LOGIN_FAILED')).toBeInTheDocument();
    await confirmIn(user, 'Revocar sesiones');
    expect(await screen.findByText('Sesiones revocadas: 3.')).toBeInTheDocument();
  });

  it('actividad: 409 al revocar (jwt) y eventos no soportados (501)', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/users/:id/sessions/revoke`, () =>
        problem(409, 'Conflict', { detail: 'jwt no permite revocar' }),
      ),
      http.get(`${BASE}/users/:id/events`, () => problem(501, 'Not Implemented')),
    );
    open();
    await user.click(await screen.findByRole('tab', { name: 'Sesiones y eventos' }));
    expect(
      (await screen.findAllByText(/no está disponible con el proveedor/)).length,
    ).toBeGreaterThan(0);
    await confirmIn(user, 'Revocar sesiones');
    expect(await screen.findByText('jwt no permite revocar')).toBeInTheDocument();
  });

  it('usuario inexistente y error de carga', async () => {
    const first = open('no-existe');
    expect(await screen.findByText('Usuario no encontrado')).toBeInTheDocument();
    first.unmount();
    server.use(http.get(`${BASE}/users/:id`, () => new HttpResponse(null, { status: 500 })));
    const user = userEvent.setup();
    open();
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
  });
});
