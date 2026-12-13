import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditState } from '../test/audit-bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { AuditEventsPage } from './audit-events-page';

setupBffServer();

const lastCall = (prefix: string) =>
  auditState.calls.filter((c) => c.startsWith(prefix)).at(-1) as string;

describe('AuditEventsPage', () => {
  it('lista eventos con código, nombre traducido, outcome y fuente', async () => {
    renderPage(<AuditEventsPage />);
    expect(await screen.findByText('Contacto actualizado')).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('CONTACT_UPDATED')).toBeInTheDocument();
    expect(within(table).getAllByText('Éxito').length).toBeGreaterThan(0);
    expect(within(table).getByText('Fallo')).toBeInTheDocument();
    expect(within(table).getByText('Denegado')).toBeInTheDocument();
    expect(within(table).getAllByText('guardian').length).toBeGreaterThan(0);
    expect(within(table).getAllByRole('time').length).toBe(5);
    expect(lastCall('events?')).toContain('lang=es');
  });

  it('con guardian desactivado no aparece guardian en la UI', async () => {
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'guardian' ? { ...s, status: 'disabled' } : s,
    );
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    expect(screen.queryByText('guardian')).not.toBeInTheDocument();
    expect(screen.queryByText('Inicio de sesión')).not.toBeInTheDocument();
    // ninguna fuente con capacidad de eventos distinta de konnectere: sin filtro de fuente
    expect(screen.queryByRole('combobox', { name: 'Fuente' })).not.toBeInTheDocument();
  });

  it('con una sola fuente no muestra el filtro de fuente', async () => {
    auditState.sources = auditState.sources.slice(0, 1);
    renderPage(<AuditEventsPage />);
    await screen.findByText('Rol actualizado');
    expect(screen.queryByRole('combobox', { name: 'Fuente' })).not.toBeInTheDocument();
  });

  it('avisa de las fuentes caídas', async () => {
    auditState.sources = auditState.sources.map((s) =>
      s.id === 'crm' ? { ...s, status: 'down' } : s,
    );
    renderPage(<AuditEventsPage />);
    expect(await screen.findByText(/Fuentes sin respuesta: crm/)).toBeInTheDocument();
  });

  it('aplica filtros al listado y al CSV (idioma incluido)', async () => {
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.type(screen.getByLabelText('Código'), 'login_failed');
    await user.type(screen.getByLabelText('Módulo'), 'auth');
    await user.type(screen.getByLabelText('Actor'), 'user-7');
    await user.type(screen.getByLabelText('Tipo de recurso'), 'session');
    await user.type(screen.getByLabelText('Traza (traceId)'), 'trace-x');
    await user.type(screen.getByLabelText('Buscar texto'), 'fallido');
    await user.click(screen.getByRole('combobox', { name: 'Resultado' }));
    await user.click(await screen.findByRole('option', { name: 'Fallo' }));
    await user.type(screen.getByLabelText('Desde'), '2026-12-01T00:00');
    await user.type(screen.getByLabelText('Hasta'), '2026-12-31T00:00');
    await user.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(lastCall('events?')).toContain('outcome=failure'));
    const call = lastCall('events?');
    for (const part of [
      'code=LOGIN_FAILED',
      'module=auth',
      'actor=user-7',
      'resourceType=session',
      'traceId=trace-x',
      'q=fallido',
      'lang=es',
    ]) {
      expect(call).toContain(part);
    }
    expect(call).toMatch(/from=2026-12-01T/);
    const href = screen.getByRole('link', { name: 'Exportar CSV' }).getAttribute('href') as string;
    expect(href).toContain('/audit/events/export?');
    expect(href).toContain('outcome=failure');
    expect(href).not.toContain('limit');
    await user.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(await screen.findByText('Contacto actualizado')).toBeInTheDocument();
  });

  it('filtra por fuente', async () => {
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('combobox', { name: 'Fuente' }));
    await user.click(await screen.findByRole('option', { name: 'guardian' }));
    await user.click(screen.getByRole('button', { name: 'Filtrar' }));
    expect(await screen.findByText('Inicio de sesión')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Contacto actualizado')).not.toBeInTheDocument());
    expect(lastCall('events?')).toContain('source=guardian');
  });

  it('toma traceId de la URL', async () => {
    renderPage(<AuditEventsPage />, { route: '/?traceId=trace-3' });
    expect(await screen.findByText('Rol actualizado')).toBeInTheDocument();
    expect(screen.queryByText('Contacto actualizado')).not.toBeInTheDocument();
  });

  it('detalle lateral: traza, copiar, link a logs y cambios de datos', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Ana Gómez (keycloak)')).toBeInTheDocument();
    expect(within(sheet).getByText('10.0.*.*')).toBeInTheDocument();
    expect(within(sheet).getByText(/"a": \{/)).toBeInTheDocument();
    expect(within(sheet).getByText('trace-1')).toBeInTheDocument();
    const logs = within(sheet).getByRole('link', { name: 'Ver logs' });
    expect(logs).toHaveAttribute('href', 'https://logs.example.test/?q=trace-1');
    expect(logs).toHaveAttribute('rel', 'noopener noreferrer');
    await user.click(within(sheet).getByRole('button', { name: 'Copiar' }));
    expect(writeText).toHaveBeenCalledWith('trace-1');
    expect(await within(sheet).findByText('Copiado')).toBeInTheDocument();
    const history = await within(sheet).findByRole('link', { name: 'contacts / c-1' });
    expect(history).toHaveAttribute('href', '/admin/audit/records/crm/contacts/c-1');
    expect(within(sheet).getAllByText('v3 → v4').length).toBeGreaterThan(0);
    // §9.1.1: el detalle y la traza piden los textos en el idioma activo
    expect(auditState.calls).toContain('event:ev-5:lang=es');
    expect(auditState.calls).toContain('trace:lang=es');
  });

  it('avisa cuando la traza tiene más cambios que el tope', async () => {
    auditState.truncated = true;
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    const sheet = await screen.findByRole('dialog');
    expect(
      await within(sheet).findByText(/Se muestran los primeros 1 cambios/),
    ).toBeInTheDocument();
  });

  it.each([
    [503, 'La fuente «guardian» no está disponible. Probá de nuevo en unos minutos.'],
    [403, 'No tenés permiso para ver estos datos de auditoría.'],
    [404, 'No encontramos lo que buscabas: puede haber sido purgado o la fuente ya no existe.'],
  ])('error %i con mensaje propio', async (status, message) => {
    auditState.failure = { status, source: 'guardian' };
    renderPage(<AuditEventsPage />);
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('503 sin id de fuente usa el mensaje genérico de no disponible', async () => {
    auditState.failure = { status: 503 };
    renderPage(<AuditEventsPage />);
    expect(
      await screen.findByText(
        'La fuente de auditoría no está disponible. Probá de nuevo en unos minutos.',
      ),
    ).toBeInTheDocument();
  });

  it('sin LOGS_URL_TEMPLATE no hay link a logs', async () => {
    auditState.config = { guardian: { enabled: true } };
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    const sheet = await screen.findByRole('dialog');
    await within(sheet).findByText('trace-1');
    expect(within(sheet).queryByRole('link', { name: 'Ver logs' })).not.toBeInTheDocument();
  });

  it('sin data-audit.read no pide ni muestra cambios de datos', async () => {
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />, { permissions: ['admin:audit.read'] });
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    const sheet = await screen.findByRole('dialog');
    await within(sheet).findByText('trace-1');
    expect(within(sheet).queryByText('Cambios de datos de esta traza')).not.toBeInTheDocument();
    expect(auditState.calls.some((c) => c.startsWith('event:'))).toBe(false);
    expect(screen.queryByRole('link', { name: 'Cambios de datos' })).not.toBeInTheDocument();
  });

  it('"Filtrar por esta traza" aplica el traceId y cierra el panel', async () => {
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    await user.click(await screen.findByRole('button', { name: 'Filtrar por esta traza' }));
    await waitFor(() => expect(lastCall('events?')).toContain('traceId=trace-1'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Traza (traceId)')).toHaveValue('trace-1');
  });

  it('eventos de la misma traza y traza sin cambios de datos', async () => {
    auditState.events = auditState.events.map((e) =>
      e.id === 'ev-2' ? { ...e, traceId: 'trace-1', dataChangesCount: 0 } : e,
    );
    auditState.changes = auditState.changes.filter((c) => c.traceId !== 'trace-1');
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Contacto actualizado');
    await user.click(screen.getByRole('button', { name: 'Ver evento CONTACT_UPDATED' }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText('Otros eventos de la traza')).toBeInTheDocument();
    expect(await within(sheet).findByText('Esta traza no modificó datos.')).toBeInTheDocument();
  });

  it('evento sin traza ni detalle', async () => {
    const user = userEvent.setup();
    renderPage(<AuditEventsPage />);
    await screen.findByText('Inicio de sesión fallido');
    await user.click(screen.getByRole('button', { name: 'Ver evento LOGIN_FAILED' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByText('Traza (traceId)')).not.toBeInTheDocument();
    expect(within(sheet).getByText('{}')).toBeInTheDocument();
  });

  it('pagina con "Cargar más" y muestra estado vacío', async () => {
    const user = userEvent.setup();
    auditState.events = Array.from({ length: 60 }, (_, i) => ({
      ...auditState.events[0]!,
      id: `e-${i}`,
      name: `Evento ${i}`,
    }));
    const first = renderPage(<AuditEventsPage />);
    await screen.findByText('Evento 0');
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByText('Evento 59')).toBeInTheDocument();
    first.unmount();
    auditState.events = [];
    renderPage(<AuditEventsPage />);
    expect(await screen.findByText('No hay eventos para este filtro')).toBeInTheDocument();
  });

  it('en inglés', async () => {
    renderPage(<AuditEventsPage />, { locale: 'en' });
    expect(await screen.findByRole('heading', { name: 'Audit' })).toBeInTheDocument();
    await screen.findByText('Contacto actualizado');
    expect(lastCall('events?')).toContain('lang=en');
    expect(screen.getByRole('link', { name: 'Export CSV' })).toBeInTheDocument();
  });
});
