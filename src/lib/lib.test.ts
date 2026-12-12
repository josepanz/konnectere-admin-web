import { ProblemError } from '@konnectere/contracts';
import { describe, expect, it } from 'vitest';
import { createAdminClient } from '../api/admin-client';
import { messagesFor } from '../i18n/i18n';
import { catalogs, en, es } from '../i18n/messages';
import { errorMessage } from './error-message';
import { formatDateTime, localInputToIso, userLabel } from './format';
import { groupByModule } from './group-permissions';
import { adminPaths } from './paths';
import { isPermissionName } from './permission-format';

const problem = (status: number, detail?: string) =>
  new ProblemError({ type: 'about:blank', title: 'x', status, ...(detail ? { detail } : {}) });

describe('format', () => {
  it('formatea fechas y tolera valores inválidos', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('basura')).toBe('—');
    expect(formatDateTime('2026-12-01T10:00:00Z', 'es')).toMatch(/2026/);
  });
  it('convierte datetime-local a ISO', () => {
    expect(localInputToIso('')).toBeUndefined();
    expect(localInputToIso('nope')).toBeUndefined();
    expect(localInputToIso('2026-12-01T10:00')).toMatch(/^2026-12-01T\d\d:00:00\.000Z$/);
  });
  it('nombre visible con respaldo', () => {
    const base = { id: 'u', displayName: null, username: null, email: null };
    expect(userLabel({ ...base, displayName: 'Ana' })).toBe('Ana');
    expect(userLabel({ ...base, username: 'ana' })).toBe('ana');
    expect(userLabel({ ...base, email: 'a@x.test' })).toBe('a@x.test');
    expect(userLabel(base)).toBe('u');
  });
});

describe('permisos', () => {
  it('valida el formato igual que el contrato', () => {
    for (const ok of ['crm:contacts.read', 'admin:audit.read', 'platform:admin', 'a:b.c.d']) {
      expect(isPermissionName(ok)).toBe(true);
    }
    for (const bad of ['', 'crm', 'crm:contacts', 'CRM:a.b', 'crm:a.', ':a.b', 'crm: a.b']) {
      expect(isPermissionName(bad)).toBe(false);
    }
  });
  it('agrupa por módulo ordenado', () => {
    const groups = groupByModule([
      { name: 'crm:b.read' },
      { name: 'admin:z.read' },
      { name: 'crm:a.read' },
      { name: 'raro' },
    ]);
    expect(groups.map((g) => g.module)).toEqual(['admin', 'crm', 'raro']);
    expect(groups[1]?.permissions.map((p) => p.name)).toEqual(['crm:a.read', 'crm:b.read']);
  });
});

describe('errores', () => {
  const t = es;
  it('mensajes por estado', () => {
    expect(errorMessage(problem(501), t)).toBe(t.common.notSupported);
    expect(errorMessage(problem(409, 'duplicado'), t)).toBe('duplicado');
    expect(errorMessage(problem(500, 'interno'), t)).toBe(t.common.unexpectedError);
    expect(errorMessage(problem(400), t)).toBe(t.common.unexpectedError);
    expect(errorMessage(new Error('x'), t)).toBe(t.common.unexpectedError);
    expect(errorMessage(problem(403), t)).toBe(t.common.forbiddenAction);
  });

  it('distingue el rechazo del proveedor de identidad (502 con 403/401 del upstream)', () => {
    const forbidden = problem(
      502,
      'Keycloak rechazó la operación (403): la cuenta de servicio no tiene los permisos necesarios',
    );
    const unauthorized = problem(502, 'Keycloak rechazó las credenciales de servicio (401)');
    expect(errorMessage(forbidden, t)).toBe(t.common.idpForbidden);
    expect(errorMessage(unauthorized, t)).toBe(t.common.idpUnauthorized);
    expect(errorMessage(problem(502, 'Keycloak no disponible'), t)).toBe(t.common.unexpectedError);
  });
});

describe('i18n', () => {
  it('resuelve por locale con respaldo en es y mismas claves en ambos catálogos', () => {
    expect(messagesFor('en-US')).toBe(en);
    expect(messagesFor('es-PY')).toBe(es);
    expect(messagesFor('fr')).toBe(es);
    const keysOf = (o: object, prefix = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
      );
    expect(keysOf(en).sort()).toEqual(keysOf(es).sort());
    expect(Object.keys(catalogs)).toEqual(['es', 'en']);
    expect(es.dashboard.adapter('x')).toContain('x');
    expect(en.userDetail.revokedDone(null)).toBe('Sessions revoked.');
    expect(en.userDetail.revokedDone(2)).toBe('Sessions revoked: 2.');
    expect(es.userDetail.revokedDone(null)).toBe('Sesiones revocadas.');
    expect(en.settings.updatedBy('a', 'b')).toContain('a');
    expect(es.roles.toggle('p', 'r')).toBe('p en r');
    expect(en.users.page(2)).toBe('Page 2');
  });
});

describe('paths y cliente', () => {
  it('rutas bajo /admin', () => {
    expect(adminPaths.user('a/b')).toBe('/admin/users/a%2Fb');
    expect(adminPaths.dashboard).toBe('/admin/dashboard');
  });
  it('arma la URL del CSV ignorando vacíos', () => {
    const client = createAdminClient({ baseUrl: '/api/admin/v1/' });
    expect(client.auditExportUrl()).toBe('/api/admin/v1/audit-events/export.csv');
    expect(client.auditExportUrl({ module: 'crm', actor: '', outcome: 'failure' })).toBe(
      '/api/admin/v1/audit-events/export.csv?module=crm&outcome=failure',
    );
    expect(client.baseUrl).toBe('/api/admin/v1/');
  });
});
