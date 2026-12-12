import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BASE, bff, server } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { DashboardPage } from './dashboard-page';

setupBffServer();

describe('DashboardPage', () => {
  it('muestra el estado, versión y motivo de cada módulo y el adaptador', async () => {
    bff.capabilities = { adapter: 'keycloak', operations: {} as never };
    renderPage(<DashboardPage />);
    const auth = await screen.findByTestId('module-auth');
    expect(within(auth).getByText('Operativo')).toBeInTheDocument();
    expect(within(auth).getByText(/1\.1\.0/)).toBeInTheDocument();
    expect(within(auth).getByText(/12 ms/)).toBeInTheDocument();
    const crm = screen.getByTestId('module-crm');
    expect(within(crm).getByText('Con problemas')).toBeInTheDocument();
    expect(within(crm).getByText('postgres: sin db')).toBeInTheDocument();
    expect(await screen.findByText('Proveedor de identidad: keycloak')).toBeInTheDocument();
  });

  it('actualiza a pedido', async () => {
    const user = userEvent.setup();
    renderPage(<DashboardPage />);
    await screen.findByTestId('module-auth');
    bff.modules = [{ ...bff.modules[0]!, id: 'nuevo' }];
    await user.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByTestId('module-nuevo')).toBeInTheDocument();
  });

  it('estado vacío y error con reintento', async () => {
    bff.modules = [];
    const first = renderPage(<DashboardPage />);
    expect(await screen.findByText('No hay módulos configurados')).toBeInTheDocument();
    first.unmount();

    let fail = true;
    server.use(
      http.get(`${BASE}/system/modules`, () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ items: [] }),
      ),
    );
    const user = userEvent.setup();
    renderPage(<DashboardPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() =>
      expect(screen.queryByText('No pudimos cargar los datos.')).not.toBeInTheDocument(),
    );
  });
});
