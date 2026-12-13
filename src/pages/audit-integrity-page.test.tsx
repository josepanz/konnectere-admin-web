import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { auditState } from '../test/audit-bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { AuditIntegrityPage } from './audit-integrity-page';

setupBffServer();

describe('AuditIntegrityPage', () => {
  it('lista las fuentes activas con su estado', async () => {
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'crm' ? { ...s, status: 'down' } : s,
    );
    renderPage(<AuditIntegrityPage />);
    const list = await screen.findByRole('list', { name: 'Fuentes de auditoría' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getAllByText('Disponible')).toHaveLength(2);
    expect(within(list).getByText('Sin respuesta')).toBeInTheDocument();
    expect(
      within(list).getByRole('button', { name: 'Verificar integridad de crm' }),
    ).toBeDisabled();
    expect(screen.getByText(/Fuentes sin respuesta: crm/)).toBeInTheDocument();
  });

  it('con guardian desactivado, guardian no aparece', async () => {
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'guardian' ? { ...s, status: 'disabled' } : s,
    );
    renderPage(<AuditIntegrityPage />);
    const list = await screen.findByRole('list', { name: 'Fuentes de auditoría' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('guardian')).not.toBeInTheDocument();
  });

  it('verifica una fuente y muestra OK', async () => {
    const user = userEvent.setup();
    renderPage(<AuditIntegrityPage />);
    await user.click(
      await screen.findByRole('button', { name: 'Verificar integridad de konnectere' }),
    );
    // alcance "Eventos y datos": el BFF desglosa en un resultado por alcance
    const events = await screen.findByRole('article', { name: 'Resultado de konnectere: Eventos' });
    expect(within(events).getByText('OK')).toBeInTheDocument();
    expect(within(events).getByText('Íntegra: 120 registros verificados.')).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Resultado de konnectere: Datos' }),
    ).toBeInTheDocument();
    expect(auditState.calls).toContain('verify:konnectere:all');
  });

  it('muestra la cadena rota con la secuencia', async () => {
    auditState.brokenSource = 'crm';
    const user = userEvent.setup();
    renderPage(<AuditIntegrityPage />);
    await user.click(await screen.findByRole('button', { name: 'Verificar integridad de crm' }));
    const card = await screen.findByRole('article', { name: 'Resultado de crm: Datos' });
    expect(within(card).getByText('Cadena rota')).toBeInTheDocument();
    expect(within(card).getByRole('alert')).toHaveTextContent(
      'La cadena se rompe en la secuencia 42 (ROLE_UPDATED).',
    );
  });

  it('verifica todas con el alcance elegido y reemplaza resultados previos', async () => {
    const user = userEvent.setup();
    renderPage(<AuditIntegrityPage />);
    await screen.findByRole('list', { name: 'Fuentes de auditoría' });
    await user.click(screen.getByRole('combobox', { name: 'Alcance' }));
    await user.click(await screen.findByRole('option', { name: 'Datos' }));
    await user.click(screen.getByRole('button', { name: 'Verificar todas las fuentes' }));
    const results = await screen.findByRole('list', { name: 'Resultados de la verificación' });
    expect(within(results).getAllByRole('listitem')).toHaveLength(3);
    expect(auditState.calls).toContain('verify:*:data');
    auditState.brokenSource = 'guardian';
    await user.click(screen.getByRole('button', { name: 'Verificar integridad de guardian' }));
    await waitFor(() => expect(within(results).getAllByRole('listitem')).toHaveLength(3));
    expect(await within(results).findByText('Cadena rota')).toBeInTheDocument();
  });

  it('una fuente caída se muestra como "No disponible", no como cadena rota', async () => {
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'crm' ? { ...s, status: 'down' } : s,
    );
    const user = userEvent.setup();
    renderPage(<AuditIntegrityPage />);
    await user.click(await screen.findByRole('button', { name: 'Verificar todas las fuentes' }));
    const card = await screen.findByRole('article', { name: 'Resultado de crm: Datos' });
    expect(within(card).getByText('No disponible')).toBeInTheDocument();
    expect(within(card).queryByText('Cadena rota')).not.toBeInTheDocument();
    expect(within(card).getByRole('status')).toHaveTextContent(/no se pudo verificar/);
  });

  it('sin audit.verify los botones están deshabilitados', async () => {
    renderPage(<AuditIntegrityPage />, { permissions: ['admin:audit.read'] });
    expect(
      await screen.findByRole('button', { name: 'Verificar integridad de konnectere' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Verificar todas las fuentes' })).toBeDisabled();
  });
});
