import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bff } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { AuditPage } from './audit-page';

setupBffServer();

describe('AuditPage', () => {
  it('lista eventos con resultado y apunta el export al filtro vigente', async () => {
    renderPage(<AuditPage />);
    expect(await screen.findByText('users.create')).toBeInTheDocument();
    expect(screen.getAllByText('Éxito').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Fallo').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: 'Exportar CSV' })).toHaveAttribute(
      'href',
      '/api/admin/v1/audit-events/export.csv',
    );
  });

  it('aplica filtros (módulo, resultado, fechas) al listado y al CSV', async () => {
    const user = userEvent.setup();
    renderPage(<AuditPage />);
    await screen.findByText('users.create');
    await user.type(screen.getByLabelText('Módulo'), 'admin');
    await user.type(screen.getByLabelText('Actor'), 'actor-3');
    await user.type(screen.getByLabelText('Acción'), 'roles');
    await user.click(screen.getByRole('combobox', { name: 'Resultado' }));
    await user.click(await screen.findByRole('option', { name: 'Fallo' }));
    await user.type(screen.getByLabelText('Desde'), '2026-12-01T00:00');
    await user.type(screen.getByLabelText('Hasta'), '2026-12-31T00:00');
    await user.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(screen.queryByText('users.create')).not.toBeInTheDocument());
    const call = bff.calls.filter((c) => c.startsWith('audit?')).at(-1) as string;
    expect(call).toContain('module=admin');
    expect(call).toContain('outcome=failure');
    expect(call).toContain('actor=actor-3');
    expect(call).toContain('action=roles');
    expect(call).toMatch(/from=2026-12-01T/);
    const href = screen.getByRole('link', { name: 'Exportar CSV' }).getAttribute('href') as string;
    expect(href).toContain('/audit-events/export.csv?');
    expect(href).toContain('outcome=failure');
    expect(href).not.toContain('limit');
    await user.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(await screen.findByText('users.create')).toBeInTheDocument();
  });

  it('muestra el detalle con metadatos', async () => {
    const user = userEvent.setup();
    renderPage(<AuditPage />);
    await screen.findByText('users.create');
    await user.click(screen.getAllByRole('button', { name: 'Ver' })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('admin-bff')).toBeInTheDocument();
    expect(within(dialog).getByText(/"n": 0/)).toBeInTheDocument();
    expect(within(dialog).getByText('req-0')).toBeInTheDocument();
  });

  it('pagina con "Cargar más" y muestra estado vacío', async () => {
    const user = userEvent.setup();
    bff.audit = Array.from({ length: 60 }, (_, i) => ({
      ...bff.audit[0]!,
      id: `a-${i}`,
      action: `acc.n${i}`,
    }));
    const first = renderPage(<AuditPage />);
    await screen.findByText('acc.n0');
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByText('acc.n59')).toBeInTheDocument();
    first.unmount();
    bff.audit = [];
    renderPage(<AuditPage />);
    expect(await screen.findByText('No hay eventos para este filtro')).toBeInTheDocument();
  });
});
