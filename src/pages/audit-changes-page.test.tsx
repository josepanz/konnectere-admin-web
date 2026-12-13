import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { auditState } from '../test/audit-bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { AuditChangesPage } from './audit-changes-page';

setupBffServer();

const lastCall = () => auditState.calls.filter((c) => c.startsWith('changes?')).at(-1) as string;

describe('AuditChangesPage', () => {
  it('agrupa por registro con resumen "N cambios · M campos · +x −y" y rango de versiones', async () => {
    renderPage(<AuditChangesPage />);
    const group = await screen.findByRole('article', { name: /contacts \/ c-1/ });
    expect(group).toHaveTextContent('4 cambios · 7 campos · +8 −5');
    expect(within(group).getAllByRole('listitem')).toHaveLength(4);
    expect(within(group).getByText('INSERT')).toBeInTheDocument();
    expect(within(group).getAllByText('UPDATE')).toHaveLength(3);
    expect(within(group).getByText('v3 → v4')).toBeInTheDocument();
    expect(within(group).getByText('“Corrección de correo”')).toBeInTheDocument();
    expect(within(group).getByText('Campos: address, tags, password_hash')).toBeInTheDocument();
    const roles = screen.getByRole('article', { name: /roles \/ r-7/ });
    expect(roles).toHaveTextContent('1 cambio · 1 campo · +1 −1');
    expect(within(roles).getAllByText('v1 → v2')).toHaveLength(2);
    const del = screen.getByRole('article', { name: /roles \/ r-8/ });
    expect(within(del).getByText('DELETE')).toBeInTheDocument();
    expect(within(group).getByRole('link', { name: 'contacts / c-1' })).toHaveAttribute(
      'href',
      '/admin/audit/records/crm/contacts/c-1',
    );
  });

  it('el rango del grupo abarca desde la versión previa a la más antigua', async () => {
    renderPage(<AuditChangesPage />);
    const group = await screen.findByRole('article', { name: /contacts \/ c-1/ });
    // alta (v1) incluida: el rango es "v4" (desde v0)
    expect(within(group).getAllByText('v4').length).toBeGreaterThan(0);
  });

  it('aplica filtros', async () => {
    const user = userEvent.setup();
    renderPage(<AuditChangesPage />);
    await screen.findByRole('article', { name: /contacts \/ c-1/ });
    await user.type(screen.getByLabelText('Módulo'), 'admin');
    await user.type(screen.getByLabelText('Tabla'), 'roles');
    await user.type(screen.getByLabelText('Registro'), 'r-7');
    await user.type(screen.getByLabelText('Actor'), 'admin-1');
    await user.type(screen.getByLabelText('Traza (traceId)'), 'trace-3');
    await user.type(screen.getByLabelText('Desde'), '2026-12-01T00:00');
    await user.click(screen.getByRole('combobox', { name: 'Operación' }));
    await user.click(await screen.findByRole('option', { name: 'UPDATE' }));
    await user.click(screen.getByRole('combobox', { name: 'Fuente' }));
    await user.click(await screen.findByRole('option', { name: 'konnectere' }));
    await user.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(lastCall()).toContain('operation=update'));
    for (const part of [
      'module=admin',
      'table=roles',
      'recordId=r-7',
      'actor=admin-1',
      'traceId=trace-3',
      'source=konnectere',
    ]) {
      expect(lastCall()).toContain(part);
    }
    expect(await screen.findByRole('article', { name: /roles \/ r-7/ })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: /contacts/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(await screen.findByRole('article', { name: /contacts \/ c-1/ })).toBeInTheDocument();
  });

  it('muestra estado vacío, error y fuentes caídas', async () => {
    auditState.changes = [];
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'crm' ? { ...s, status: 'down' } : s,
    );
    renderPage(<AuditChangesPage />);
    expect(await screen.findByText('No hay cambios de datos para este filtro')).toBeInTheDocument();
    expect(screen.getByText(/Fuentes sin respuesta: crm/)).toBeInTheDocument();
  });

  it('503: fuente no disponible con su id', async () => {
    auditState.failure = { status: 503, source: 'crm' };
    renderPage(<AuditChangesPage />);
    expect(await screen.findByText(/La fuente «crm» no está disponible/)).toBeInTheDocument();
  });

  it('pagina con "Cargar más"', async () => {
    const user = userEvent.setup();
    const base = auditState.changes[1]!;
    auditState.changes = Array.from({ length: 60 }, (_, i) => ({
      ...base,
      id: `x-${i}`,
      recordId: `rec-${i}`,
    }));
    renderPage(<AuditChangesPage />);
    await screen.findByRole('article', { name: /rec-0/ });
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByRole('article', { name: /rec-59/ })).toBeInTheDocument();
  });

  it('con guardian desactivado, ninguna fuente de guardian en filtros', async () => {
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'guardian' ? { ...s, status: 'disabled' } : s,
    );
    const user = userEvent.setup();
    renderPage(<AuditChangesPage />);
    await screen.findByRole('article', { name: /contacts \/ c-1/ });
    await user.click(screen.getByRole('combobox', { name: 'Fuente' }));
    const names = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(names).not.toContain('guardian');
  });
});
