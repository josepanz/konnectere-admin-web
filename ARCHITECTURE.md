# Arquitectura de konnectere-admin-web

## Responsabilidad

Pantallas de administración de la plataforma. No tiene backend propio: todo pasa por `konnectere-admin-bff`
(`/api/admin/v1`). La sesión y los permisos los lee de `@konnectere/auth-web` (`RequireAuth`, `RequirePermission`,
`usePermission`); los componentes salen de `@konnectere/ui`.

## Decisiones

- **Manifest** (`src/module.tsx`): `defineModule` con rutas relativas a `/admin`; cada ruta se envuelve en
  `RequireAuth` + `RequirePermission`. La navegación declara `permission` por ítem (el host oculta, el BFF autoriza).
- **Cliente** (`src/api/admin-client.ts`): usa el `ctx.http` del host (baseUrl `/api/admin/v1`, CSRF y `X-Request-Id`
  ya resueltos). Si `init` no corrió (app standalone), cae en `createFetchHttpClient`.
- **Datos**: TanStack Query. Las listas paginadas por cursor usan `useInfiniteQuery` + "Cargar más"; la tabla es
  `ListTable`, un envoltorio de `DataTable` que **no pagina en cliente** (`disablePagination` de la UI sólo oculta los
  controles pero sigue cortando a `pageSize`).
- **Formularios**: react-hook-form + zod 4. Los ajustes construyen su esquema en runtime desde los metadatos tipados
  que publica el BFF (`type`, `min`, `max`, `options`, `format`).
- **Errores**: `useAction` envuelve `useMutation` con toasts y traduce problem+json; `501` se muestra como
  "operación no soportada por el proveedor de identidad".
- **i18n**: namespace `admin` (`defineMessages` de `@konnectere/ui`) con `es` y `en` de las mismas claves y placeholders (test de paridad); el idioma lo decide el `I18nProvider` del host y la navegación usa `ctx.i18n.locale`.
- **Acciones destructivas** siempre con `ConfirmDialog`.
- **CSV de auditoría**: enlace de descarga directa al endpoint de streaming del BFF (la cookie viaja sola).

## Límites

- La asignación de roles al crear usuarios se hace después, en el detalle.
- La paginación de usuarios en Keycloak es por offset opaco (lo resuelve el BFF); la UI sólo conoce `nextCursor`.
