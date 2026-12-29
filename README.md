# konnectere-admin-web

[![CI](https://github.com/konnectere/konnectere-admin-web/actions/workflows/ci.yml/badge.svg)](https://github.com/konnectere/konnectere-admin-web/actions/workflows/ci.yml)
[![Release](https://github.com/konnectere/konnectere-admin-web/actions/workflows/release.yml/badge.svg)](https://github.com/konnectere/konnectere-admin-web/actions/workflows/release.yml)

Micro frontend de **administración** de Konnectere (panel del shell): dashboard de módulos, usuarios, roles (con matriz rol × permiso),
permisos, auditoría y configuración del sistema. Es un paquete npm (`@konnectere/konnectere-admin-web`, consumido como
`@konnectere/admin-web`) que exporta un manifest `KonnectereModule`; habla con `konnectere-admin-bff`.

> **English (short):** admin micro-frontend for the Konnectere platform. Exports a `KonnectereModule` manifest
> (`id: admin`, `basePath: /admin`) with dashboard, users, roles + permission matrix, permissions, audit (with CSV
> export) and typed settings. Optional Module Federation remote build.

```mermaid
flowchart LR
  Shell[shell] -->|import adminModule| MFE[admin-web]
  MFE -->|ctx.http /api/admin/v1| BFF[admin-bff :3002]
  MFE -->|SessionProvider, RequirePermission| AW[auth-web]
  BFF --> Auth[auth-bff /internal]
```

## Manifest

| Campo         | Valor                                                                                                                                                                                                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | `admin`                                                                                                                                                                                                                                                                      |
| `basePath`    | `/admin`                                                                                                                                                                                                                                                                     |
| `permissions` | `admin:users.read`, `admin:users.write`, `admin:roles.read`, `admin:roles.write`, `admin:permissions.read`, `admin:permissions.write`, `admin:audit.read`, `admin:audit.verify`, `admin:data-audit.read`, `admin:settings.read`, `admin:settings.write`, `admin:system.read` |

Rutas (relativas a `basePath`, todas privadas y cada una con `RequireAuth` + `RequirePermission`):

| Ruta                                     | Pantalla                                                                                                  | Permiso                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| (índice)                                 | redirige a `dashboard`                                                                                    | -                                                                      |
| `dashboard`                              | Estado (salud, versión, latencia) de los módulos configurados en el BFF                                   | `admin:system.read`                                                    |
| `users`                                  | Tabla de servidor con búsqueda, filtro de estado, "Cargar más" por cursor, alta (contraseña o invitación) | `admin:users.read` (alta: `write`)                                     |
| `users/:id`                              | Pestañas Datos, Identidades, Roles, Sesiones y eventos; acciones con `ConfirmDialog`                      | `admin:users.read` (acciones: `write`)                                 |
| `roles`                                  | CRUD de roles + matriz rol × permiso agrupada por módulo                                                  | `admin:roles.read` (CRUD: `write`; matriz requiere `permissions.read`) |
| `permissions`                            | CRUD con validación de formato `modulo:recurso.accion`                                                    | `admin:permissions.read` (CRUD: `write`)                               |
| `audit`                                  | Eventos de auditoría: filtros, detalle lateral con traza y link a logs, export CSV                        | `admin:audit.read`                                                     |
| `audit/changes`                          | Cambios de datos agrupados por registro ("N cambios · M campos · +x −y")                                  | `admin:data-audit.read`                                                |
| `audit/records/:source/:table/:recordId` | Historial del registro: timeline, diff unificado / lado a lado, comparar versiones                        | `admin:data-audit.read`                                                |
| `audit/integrity`                        | Verificación de la cadena de auditoría por fuente                                                         | `admin:audit.verify`                                                   |
| `settings`                               | Formularios tipados (zod según los metadatos del BFF), historial y restablecer                            | `admin:settings.read` (editar: `write`)                                |

Navegación: un grupo `admin` (ícono `settings`, `order` 800) con un ítem por pantalla (`dashboard`, `users`, `shield`,
`key`, `file-text`, `settings`), cada uno con su `permission` para que el `Sidebar` oculte lo que no corresponde.

Si el adaptador de identidad del BFF no soporta una operación (501 problem+json), la UI lo explica con un mensaje
("no está disponible con el proveedor de identidad configurado").

## Uso en un host

```ts
import adminModule from '@konnectere/admin-web';
// El host debe proveer QueryClientProvider y el SessionProvider de @konnectere/auth-web.
await adminModule.init?.({ http, env, events, session, i18n: { locale: 'es' } }); // http: baseUrl /api/admin/v1
```

Peers: `@konnectere/contracts`, `@konnectere/ui`, `@konnectere/auth-web`, `react`, `react-dom`, `react-router`,
`@tanstack/react-query`, `@tanstack/react-table`, `react-hook-form`. Dependencias propias: `zod`, `@hookform/resolvers`.

Exports: `adminModule` (default), `createAdminClient` (cliente tipado del BFF), tipos del contrato, `adminPaths`,
el catálogo i18n `adminMessages` (namespace `admin`), `useAdminT`, `adminText` e `isPermissionName`.
Migración desde 1.0.x: ya no se exportan `es`, `en`, `catalogs`, `messagesFor`, `I18nProvider` ni `Messages`; usá el `I18nProvider` de `@konnectere/ui`.

## Instalación

`.npmrc` del consumidor: `@konnectere:registry=https://npm.pkg.github.com`. Credencial por variable de entorno
(`npm_config_//npm.pkg.github.com/:_authToken`) o `~/.npmrc`; nunca en el repo.

```json
{ "dependencies": { "@konnectere/admin-web": "npm:@konnectere/konnectere-admin-web@^1.0.0" } }
```

## Desarrollo standalone

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
# compose del platform + auth-bff (:3001) + admin-bff (:3002) corriendo
pnpm dev          # http://localhost:5173, proxy /api/admin -> 3002 y /api/auth -> 3001
```

La app de `dev/` monta el módulo en un host mínimo con las pantallas de login de `@konnectere/auth-web`. Variables:
`ADMIN_BFF_URL`, `AUTH_BFF_URL`. Hay un usuario demo de DEV (`demo.admin`, Keycloak, `platform:admin`); su credencial está definida en el realm del
compose (`compose/keycloak/konnectere-realm.json` en konnectere-platform) y no se repite aquí. También sirve un usuario local con los permisos `admin:*`.

## Module Federation (opcional)

`pnpm build:remote` genera `dist-remote/` (remote `konnectere_admin`, expone `./module` con el `KonnectereModule` como
default). Compartidos singleton: react, react-dom, react-router, `@tanstack/react-query`, `@konnectere/ui`,
`@konnectere/contracts`, `@konnectere/auth-web`.

## Scripts

`pnpm lint` · `pnpm typecheck` · `pnpm test` (Vitest + MSW 3, cobertura >= 80 %) · `pnpm build` (ESM + `.d.ts`) ·
`pnpm build:remote` · `pnpm verify`.

Los handlers MSW (`src/test/bff.ts`) reproducen el contrato real de `konnectere-admin-bff` (paginación por cursor,
problem+json, 409/501).

## Guía técnica

- [Índice de la guía](docs/guide/README.md)
- [Pantallas, rutas, permisos, endpoints y estados](docs/guide/pantallas.md)
- [Configuración: runtime, build y desarrollo](docs/guide/configuracion.md)
- [Implementación: dev, integración al shell, release y MFE nuevo](docs/guide/implementacion.md)

## Release

`master` = `latest`, `qa` = `next`, `develop` = `beta` (semantic-release; `@semantic-release/exec` reconstruye `dist`
con la versión final porque el manifest la incluye).

Licencia MIT.
