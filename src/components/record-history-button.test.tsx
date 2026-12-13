import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { RecordHistoryButton } from './record-history-button';

setupBffServer();

describe('RecordHistoryButton', () => {
  it('enlaza al historial del registro', async () => {
    renderPage(<RecordHistoryButton source="crm" table="contacts" recordId="a/b" />);
    const link = await screen.findByRole('link', { name: 'Ver historial' });
    expect(link).toHaveAttribute('href', '/admin/audit/records/crm/contacts/a%2Fb');
  });

  it('no se muestra sin admin:data-audit.read', async () => {
    renderPage(<RecordHistoryButton source="crm" table="contacts" recordId="1" />, {
      permissions: ['admin:audit.read'],
    });
    await screen.findByTestId('location');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('link', { name: 'Ver historial' })).not.toBeInTheDocument();
  });
});
