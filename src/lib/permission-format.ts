/** Mismo patrón que `isPermission` de `@konnectere/contracts`: `modulo:recurso.accion` o `platform:admin`. */
export const PERMISSION_PATTERN = /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

export function isPermissionName(value: string): boolean {
  return value === 'platform:admin' || PERMISSION_PATTERN.test(value);
}
