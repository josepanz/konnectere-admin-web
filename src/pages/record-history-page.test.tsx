import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { auditState } from '../test/audit-bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { RecordHistoryPage } from './record-history-page';

setupBffServer();

const PATH = '/audit/records/:source/:table/:recordId';
const open = (route = '/audit/records/crm/contacts/c-1') =>
  renderPage(<RecordHistoryPage />, { route, path: PATH });

describe('RecordHistoryPage', () => {
  it('muestra el registro, el resumen y los contribuyentes', async () => {
    open();
    expect(await screen.findByRole('heading', { name: 'contacts / c-1' })).toBeInTheDocument();
    const record = screen.getByRole('region', { name: 'Registro' });
    expect(record).toHaveTextContent('v4');
    expect(record).toHaveTextContent('4 cambios · 7 campos · +8 −5');
    expect(within(record).getByText('ana')).toBeInTheDocument();
    expect(within(record).getByText('luis')).toBeInTheDocument();
    expect(within(record).getByText('system:import')).toBeInTheDocument();
    expect(within(record).queryByText('Eliminado')).not.toBeInTheDocument();
  });

  it('timeline con una versión por cambio, badges, motivo y traza', async () => {
    open();
    const timeline = await screen.findByRole('list', { name: 'Línea de tiempo de versiones' });
    const items = within(timeline).getAllByTestId('timeline-item');
    expect(items).toHaveLength(4);
    const v4 = within(items[0]!);
    expect(v4.getByText('UPDATE')).toBeInTheDocument();
    expect(v4.getByText('v3 → v4')).toBeInTheDocument();
    expect(v4.getByText('ana')).toBeInTheDocument();
    expect(v4.getByText(/Motivo: Normalización de dirección/)).toBeInTheDocument();
    expect(v4.getByRole('link', { name: 'Traza: trace-1' })).toHaveAttribute(
      'href',
      '/admin/audit?traceId=trace-1',
    );
    expect(within(items[3]!).getByText('INSERT')).toBeInTheDocument();
    // redactado, anidado y arrays en la misma versión
    expect(v4.getByText('••• (oculto)')).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('address.city: "Luque"');
    expect(items[0]).toHaveTextContent('tags[2]: "b2b"');
    expect(items[0]).not.toHaveTextContent('address.zip');
  });

  it('alterna entre diff unificado y lado a lado', async () => {
    const user = userEvent.setup();
    open();
    await screen.findByRole('list', { name: 'Línea de tiempo de versiones' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lado a lado' }));
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Unificada' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('compara dos versiones cualesquiera', async () => {
    const user = userEvent.setup();
    open();
    await screen.findByRole('list', { name: 'Línea de tiempo de versiones' });
    expect(screen.getByText('Elegí dos versiones para compararlas (0/2).')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Comparar v4' }));
    await user.click(screen.getByRole('checkbox', { name: 'Comparar v1' }));
    const panel = await screen.findByRole('region', { name: 'Comparación v1 → v4' });
    await waitFor(() =>
      expect(within(panel).getByRole('region', { name: 'Campo email' })).toBeInTheDocument(),
    );
    expect(auditState.calls).toContain('compare:1-4');
    // email v1 "maria@viejo.test" -> v2 "maria@example.test", fusionado en un solo diff
    expect(within(panel).getByRole('region', { name: 'Campo email' })).toHaveTextContent(
      '"maria@example.test"',
    );
    expect(within(panel).getByRole('region', { name: 'Campo password_hash' })).toHaveTextContent(
      '••• (oculto)',
    );
    // una tercera selección descarta la elegida primero (v4)
    await user.click(screen.getByRole('checkbox', { name: 'Comparar v2' }));
    expect(await screen.findByRole('region', { name: 'Comparación v1 → v2' })).toBeInTheDocument();
    // quitar una selección cierra la comparación
    await user.click(screen.getByRole('checkbox', { name: 'Comparar v2' }));
    expect(screen.queryByRole('region', { name: /^Comparación/ })).not.toBeInTheDocument();
  });

  it('marca registros eliminados', async () => {
    open('/audit/records/konnectere/roles/r-8');
    expect(await screen.findByRole('heading', { name: 'roles / r-8' })).toBeInTheDocument();
    expect(screen.getAllByText('Eliminado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('DELETE').length).toBeGreaterThan(0);
  });

  it('pagina el historial', async () => {
    const user = userEvent.setup();
    const base = auditState.changes[1]!;
    auditState.changes = Array.from({ length: 25 }, (_, i) => ({
      ...base,
      id: `h-${i}`,
      version: 25 - i,
    }));
    open();
    await screen.findByRole('list', { name: 'Línea de tiempo de versiones' });
    expect(screen.getAllByTestId('timeline-item')).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    await waitFor(() => expect(screen.getAllByTestId('timeline-item')).toHaveLength(25));
  });

  it('error si el registro no existe', async () => {
    open('/audit/records/crm/contacts/nope');
    expect(
      await screen.findByText('Este registro no tiene historial en la fuente indicada.'),
    ).toBeInTheDocument();
  });

  it('403 y 503 con mensajes propios', async () => {
    auditState.failure = { status: 403 };
    const first = open();
    expect(
      await screen.findByText('No tenés permiso para ver estos datos de auditoría.'),
    ).toBeInTheDocument();
    first.unmount();
    auditState.failure = { status: 503, source: 'crm' };
    open();
    expect(await screen.findByText(/La fuente «crm» no está disponible/)).toBeInTheDocument();
  });
});
