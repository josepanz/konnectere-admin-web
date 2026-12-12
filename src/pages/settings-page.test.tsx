import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { messagesFor } from '../i18n/i18n';
import { bff, defaultSettings } from '../test/bff';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { SettingsPage, settingSchema } from './settings-page';

setupBffServer();

const card = (key: string) => screen.findByTestId(`setting-${key}`);

describe('SettingsPage', () => {
  it('agrupa los ajustes y marca los personalizados', async () => {
    renderPage(<SettingsPage />);
    expect(await screen.findByRole('heading', { name: 'General' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Seguridad' })).toBeInTheDocument();
    const custom = await card('security.sessionIdleMinutes');
    expect(within(custom).getByText('Personalizado')).toBeInTheDocument();
    expect(within(custom).getByText(/Actualizado por admin-1/)).toBeInTheDocument();
    expect(within(await card('general.appName')).getByText('Por defecto')).toBeInTheDocument();
  });

  it('guarda un texto', async () => {
    const user = userEvent.setup();
    renderPage(<SettingsPage />);
    const c = await card('general.appName');
    const input = within(c).getByRole('textbox', { name: 'general.appName' });
    await user.clear(input);
    await user.type(input, 'Mi Plataforma');
    await user.click(within(c).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(bff.calls).toContain('set:general.appName:"Mi Plataforma"');
  });

  it('valida email y rango numérico con el esquema tipado', async () => {
    const user = userEvent.setup();
    renderPage(<SettingsPage />);
    const mail = within(await card('general.supportEmail'));
    const input = mail.getByRole('textbox', { name: 'general.supportEmail' });
    await user.clear(input);
    await user.type(input, 'no-es-email');
    await user.click(mail.getByRole('button', { name: 'Guardar' }));
    expect(await mail.findByText('Correo inválido.')).toBeInTheDocument();

    const num = within(await card('security.sessionIdleMinutes'));
    const field = num.getByRole('spinbutton', { name: 'security.sessionIdleMinutes' });
    await user.clear(field);
    await user.type(field, '2');
    await user.click(num.getByRole('button', { name: 'Guardar' }));
    expect(await num.findByText('Debe estar entre 5 y 1440.')).toBeInTheDocument();
    await user.clear(field);
    await user.click(num.getByRole('button', { name: 'Guardar' }));
    expect(await num.findByText('Ingresá un número entero.')).toBeInTheDocument();
    await user.type(field, '60');
    await user.click(num.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bff.calls).toContain('set:security.sessionIdleMinutes:60'));
    expect(bff.calls.some((c) => c.includes('general.supportEmail'))).toBe(false);
  });

  it('enum y booleano', async () => {
    const user = userEvent.setup();
    renderPage(<SettingsPage />);
    const loc = within(await card('general.defaultLocale'));
    await user.click(loc.getByRole('combobox', { name: 'general.defaultLocale' }));
    await user.click(await screen.findByRole('option', { name: 'en' }));
    await user.click(loc.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bff.calls).toContain('set:general.defaultLocale:"en"'));

    const beta = within(await card('features.betaModules'));
    await user.click(beta.getByRole('switch', { name: 'features.betaModules' }));
    await user.click(beta.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bff.calls).toContain('set:features.betaModules:true'));
  });

  it('restablece al default con confirmación', async () => {
    const user = userEvent.setup();
    renderPage(<SettingsPage />);
    const c = within(await card('security.sessionIdleMinutes'));
    await user.click(c.getByRole('button', { name: 'Restablecer' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Restablecer' }));
    expect(await screen.findByText('Valor restablecido.')).toBeInTheDocument();
    expect(bff.calls).toContain('reset:security.sessionIdleMinutes');
    await waitFor(() =>
      expect(c.queryByRole('button', { name: 'Restablecer' })).not.toBeInTheDocument(),
    );
  });

  it('muestra el historial con paginación', async () => {
    const user = userEvent.setup();
    bff.history = Array.from({ length: 12 }, (_, i) => ({
      id: `h-${i}`,
      key: 'security.sessionIdleMinutes',
      oldValue: i,
      newValue: i + 1,
      changedBy: `user-${i}`,
      changedAt: '2026-12-02T10:00:00.000Z',
      requestId: null,
    }));
    renderPage(<SettingsPage />);
    await user.click(
      within(await card('security.sessionIdleMinutes')).getByRole('button', { name: 'Historial' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/user-0/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cargar más' }));
    expect(await within(dialog).findByText(/user-11/)).toBeInTheDocument();
  });

  it('historial vacío', async () => {
    const user = userEvent.setup();
    bff.history = [];
    renderPage(<SettingsPage />);
    await user.click(
      within(await card('security.sessionIdleMinutes')).getByRole('button', { name: 'Historial' }),
    );
    expect(await screen.findByText('Sin cambios registrados')).toBeInTheDocument();
  });

  it('sólo lectura: controles deshabilitados y sin guardar', async () => {
    renderPage(<SettingsPage />, { permissions: ['admin:settings.read'] });
    const c = within(await card('general.appName'));
    expect(c.getByRole('textbox', { name: 'general.appName' })).toBeDisabled();
    expect(c.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument();
    expect(
      within(await card('security.sessionIdleMinutes')).queryByRole('button', {
        name: 'Restablecer',
      }),
    ).not.toBeInTheDocument();
  });

  it('sin ajustes', async () => {
    bff.settings = [];
    renderPage(<SettingsPage />);
    expect(await screen.findByText('No hay ajustes')).toBeInTheDocument();
  });
});

describe('settingSchema', () => {
  const t = messagesFor('es');
  const [name, email, locale, num, flag] = defaultSettings();
  it('refleja el tipo y límites de cada ajuste', () => {
    expect(settingSchema(name!, t).safeParse('a'.repeat(81)).success).toBe(false);
    expect(settingSchema(name!, t).safeParse('ok').success).toBe(true);
    expect(settingSchema(email!, t).safeParse('x').success).toBe(false);
    expect(settingSchema(locale!, t).safeParse('fr').success).toBe(false);
    expect(settingSchema(locale!, t).safeParse('en').success).toBe(true);
    expect(settingSchema(num!, t).safeParse(4).success).toBe(false);
    expect(settingSchema(num!, t).safeParse(1.5).success).toBe(false);
    expect(settingSchema(flag!, t).safeParse('si').success).toBe(false);
    expect(
      settingSchema({ ...name!, format: 'textarea', max: undefined } as never, t).safeParse('x')
        .success,
    ).toBe(true);
  });
});
