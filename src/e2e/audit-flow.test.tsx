import { SessionProvider } from '@konnectere/auth-web';
import { ThemeProvider } from '@konnectere/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import adminModule from '../module';
import { auditState } from '../test/audit-bff';
import { bff } from '../test/bff';
import { setupBffServer } from '../test/setup-msw';

setupBffServer();

/** Recorrido de punta a punta de la auditoría con el router real del módulo y el BFF simulado por MSW. */
function mount(path: string) {
  const router = createMemoryRouter([{ path: '/admin', children: adminModule.routes.private }], {
    initialEntries: [path],
  });
  render(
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
  return router;
}

describe('flujo de auditoría (e2e con MSW)', () => {
  it('evento -> cambios de su traza -> historial -> comparar versiones -> integridad', async () => {
    const user = userEvent.setup();
    const router = mount('/admin/audit');

    // 1. Eventos: abrir el detalle de un evento con cambios de datos
    await user.click(await screen.findByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText('trace-1')).toBeInTheDocument();

    // 2. Ir al historial del registro afectado
    await user.click(await within(sheet).findByRole('link', { name: 'contacts / c-1' }));
    expect(await screen.findByRole('heading', { name: 'contacts / c-1' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/audit/records/crm/contacts/c-1');
    expect(await screen.findAllByTestId('timeline-item')).toHaveLength(4);

    // 3. Lado a lado y comparación de dos versiones
    await user.click(screen.getByRole('button', { name: 'Lado a lado' }));
    await user.click(screen.getByRole('checkbox', { name: 'Comparar v3' }));
    await user.click(screen.getByRole('checkbox', { name: 'Comparar v1' }));
    const panel = await screen.findByRole('region', { name: 'Comparación v1 → v3' });
    expect(await within(panel).findByRole('region', { name: 'Campo phone' })).toBeInTheDocument();

    // 4. Integridad desde la navegación de auditoría
    await user.click(screen.getByRole('link', { name: 'Integridad' }));
    await user.click(
      await screen.findByRole('button', { name: 'Verificar integridad de konnectere' }),
    );
    expect(
      await screen.findByRole('article', { name: 'Resultado de konnectere: Eventos' }),
    ).toHaveTextContent('OK');
    expect(auditState.calls).toContain('verify:konnectere:all');

    // 5. Cambios de datos: la lista enlaza al historial
    await user.click(screen.getByRole('link', { name: 'Cambios de datos' }));
    const group = await screen.findByRole('article', { name: /roles \/ r-7/ });
    await user.click(within(group).getByRole('link', { name: 'roles / r-7' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/admin/audit/records/konnectere/roles/r-7'),
    );
    expect(await screen.findByRole('heading', { name: 'roles / r-7' })).toBeInTheDocument();
  });

  it('sólo audit.read: sin pestañas de datos ni integridad', async () => {
    if (bff.session) bff.session = { ...bff.session, permissions: ['admin:audit.read'] };
    mount('/admin/audit');
    await screen.findByText('Contacto actualizado');
    const nav = screen.getByRole('navigation', { name: 'Pantallas de auditoría' });
    expect(within(nav).getAllByRole('link')).toHaveLength(1);
  });
});
