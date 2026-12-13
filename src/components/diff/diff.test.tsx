import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { FieldDiff } from '../../api/audit-types';
import { renderPage } from '../../test/render';
import { ChangeSummary } from './change-summary';
import { DiffModeToggle, type DiffMode } from './diff-mode-toggle';
import { ChangeDiff, FieldDiffView } from './field-diff-view';
import { OperationBadge } from './operation-badge';

const f = (field: string, kind: FieldDiff['kind'], before: unknown, after: unknown): FieldDiff => ({
  field,
  kind,
  before,
  after,
});

function show(diff: FieldDiff, mode: DiffMode = 'unified', locale = 'es') {
  return renderPage(<FieldDiffView diff={diff} mode={mode} />, { locale });
}

describe('FieldDiffView unificado', () => {
  it('agregado: sólo línea verde "+" con texto accesible', () => {
    show(f('phone', 'added', null, '+595'));
    const region = screen.getByRole('region', { name: 'Campo phone' });
    expect(
      within(region).getByText('Agregado', { selector: 'span:not(.sr-only)' }),
    ).toBeInTheDocument();
    const items = within(region).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('+Agregado: phone: "+595"');
    expect(items[0]?.className).toContain('green');
  });

  it('removido: sólo línea roja "−"', () => {
    show(f('nick', 'removed', 'Cuqui', null));
    const items = within(screen.getByRole('region', { name: /^Campo / })).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('−Eliminado: nick: "Cuqui"');
    expect(items[0]?.className).toContain('red');
  });

  it('cambiado: línea roja con el valor anterior y verde con el nuevo', () => {
    show(f('email', 'changed', 'a@x.test', 'b@x.test'));
    const items = within(screen.getByRole('region', { name: /^Campo / })).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('"a@x.test"');
    expect(items[0]?.className).toContain('red');
    expect(items[1]).toHaveTextContent('"b@x.test"');
    expect(items[1]?.className).toContain('green');
  });

  it('redactado: "••• (oculto)" y nunca los valores', () => {
    show(f('password_hash', 'redacted', 'SECRETO-VIEJO', 'SECRETO-NUEVO'));
    const region = screen.getByRole('region', { name: 'Campo password_hash' });
    expect(within(region).getByText('••• (oculto)')).toBeInTheDocument();
    expect(region).not.toHaveTextContent('SECRETO');
    expect(within(region).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('anidado: muestra sólo las hojas con cambios y cuenta las que no', () => {
    show(
      f(
        'address',
        'changed',
        { city: 'Asunción', geo: { lat: 1, lng: 2 } },
        { city: 'Luque', geo: { lat: 1, lng: 3 } },
      ),
    );
    const region = screen.getByRole('region', { name: 'Campo address' });
    expect(region).toHaveTextContent('address.city: "Asunción"');
    expect(region).toHaveTextContent('address.city: "Luque"');
    expect(region).toHaveTextContent('address.geo.lng: 2');
    expect(region).toHaveTextContent('address.geo.lng: 3');
    expect(region).not.toHaveTextContent('address.geo.lat');
    expect(region).toHaveTextContent('1 valores sin cambios');
  });

  it('arrays: elementos agregados, quitados y cambiados por índice', () => {
    show(f('tags', 'changed', ['vip', 'nuevo'], ['vip', 'recurrente', 'b2b']));
    const region = screen.getByRole('region', { name: 'Campo tags' });
    expect(region).toHaveTextContent('tags[1]: "nuevo"');
    expect(region).toHaveTextContent('tags[1]: "recurrente"');
    expect(region).toHaveTextContent('tags[2]: "b2b"');
    expect(region).not.toHaveTextContent('tags[0]');
  });
});

describe('FieldDiffView lado a lado', () => {
  it('tabla accesible con columnas Antes/Después y celdas rojo/verde', () => {
    show(f('email', 'changed', 'a', 'b'), 'split');
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Antes' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Después' })).toBeInTheDocument();
    const cells = within(table).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('"a"');
    expect(cells[0]?.className).toContain('red');
    expect(cells[1]).toHaveTextContent('"b"');
    expect(cells[1]?.className).toContain('green');
  });

  it('agregado deja vacío el lado izquierdo; removido el derecho', () => {
    const { unmount } = show(f('p', 'added', null, 1), 'split');
    let cells = screen.getAllByRole('cell');
    expect(cells[0]).toBeEmptyDOMElement();
    expect(cells[1]).toHaveTextContent('1');
    unmount();
    show(f('p', 'removed', 1, null), 'split');
    cells = screen.getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('1');
    expect(cells[1]).toBeEmptyDOMElement();
  });

  it('redactado en dos columnas, sin tabla ni valores', () => {
    show(f('secret_token', 'redacted', 'x', 'y'), 'split');
    expect(screen.getAllByText('••• (oculto)')).toHaveLength(2);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('en inglés', () => {
    show(f('secret', 'redacted', 1, 2), 'unified', 'en');
    expect(screen.getByText('••• (hidden)')).toBeInTheDocument();
  });
});

describe('ChangeDiff, toggle, badges y resumen', () => {
  it('lista un diff por campo y avisa si no hay campos', () => {
    const { unmount } = renderPage(
      <ChangeDiff fields={[f('a', 'added', null, 1), f('b', 'removed', 1, null)]} mode="unified" />,
    );
    expect(screen.getAllByRole('region', { name: /^Campo / })).toHaveLength(2);
    unmount();
    renderPage(<ChangeDiff fields={[]} mode="unified" />);
    expect(screen.getByText('Sin cambios de campos.')).toBeInTheDocument();
  });

  it('el toggle expone aria-pressed y notifica el modo', async () => {
    const user = userEvent.setup();
    function Host() {
      const [mode, setMode] = useState<DiffMode>('unified');
      return <DiffModeToggle value={mode} onChange={setMode} />;
    }
    renderPage(<Host />);
    const group = screen.getByRole('group', { name: 'Vista del diff' });
    const unified = within(group).getByRole('button', { name: 'Unificada' });
    const split = within(group).getByRole('button', { name: 'Lado a lado' });
    expect(unified).toHaveAttribute('aria-pressed', 'true');
    await user.click(split);
    expect(split).toHaveAttribute('aria-pressed', 'true');
    expect(unified).toHaveAttribute('aria-pressed', 'false');
  });

  it('badges de operación', () => {
    renderPage(
      <>
        <OperationBadge operation="insert" />
        <OperationBadge operation="update" />
        <OperationBadge operation="delete" />
      </>,
    );
    for (const text of ['INSERT', 'UPDATE', 'DELETE']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it('resumen "N cambios · M campos · +x −y" con singular/plural', () => {
    const { unmount } = renderPage(
      <ChangeSummary changes={3} fields={5} additions={7} deletions={2} />,
    );
    expect(screen.getByText(/3 cambios · 5 campos/)).toHaveTextContent(
      '3 cambios · 5 campos · +7 −2',
    );
    unmount();
    renderPage(<ChangeSummary changes={1} fields={1} additions={1} deletions={0} />);
    expect(screen.getByText(/1 cambio · 1 campo/)).toBeInTheDocument();
  });
});
