# Configuración

Este repositorio no lee `window.__KNX_ENV__`. Esa variable es del shell: se valida en su arranque (`readEnv()`) y se
genera desde `docker/18-knx-config.envsh` (ver `ARCHITECTURE.md` del shell). El módulo recibe su configuración del host
por `init(ctx)`, y en build solo usa dos constantes inyectadas por Vite.

Resumen de lo que el código realmente lee:

| Origen                      | Clave                                         | Dónde se lee                                                    | Uso                                                   |
| --------------------------- | --------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- |
| `init(ctx)` (runtime)       | `ctx.http`                                    | `src/module.tsx` `init`                                         | Cliente HTTP del host; base de todas las llamadas.    |
| `init(ctx)` (runtime)       | `ctx.i18n.locale`                             | `src/module.tsx` `init`                                         | Etiquetas de la navegación del manifest; cae en `es`. |
| `init(ctx)` (runtime)       | `ctx.env`, `ctx.events`, `ctx.session`        | no leídos por el módulo                                         | Disponibles en el contrato; el módulo no los usa.     |
| Build (Vite `define`)       | `__ADMIN_WEB_VERSION__`                       | `vite.config.ts`, `vite.remote.config.ts`, `vite.dev.config.ts` | Versión del paquete en el manifest.                   |
| Desarrollo (env de proceso) | `ADMIN_BFF_URL`                               | `vite.dev.config.ts`                                            | Destino del proxy `/api/admin`.                       |
| Desarrollo (env de proceso) | `AUTH_BFF_URL`                                | `vite.dev.config.ts`                                            | Destino del proxy `/api/auth`.                        |
| Instalación (npm)           | `npm_config_//npm.pkg.github.com/:_authToken` | `.npmrc` del repo y del consumidor                              | Credencial del registro privado de GitHub Packages.   |

No hay `import.meta.env` en `src/` ni variables `VITE_*` propias.

## Claves de runtime (`init(ctx)`)

`adminModule.init` (en `src/module.tsx`) hace dos cosas: guarda el `http` y recalcula las etiquetas de `navigation`:

```ts
init(ctx) {
  setModuleHttp(ctx.http);
  adminModule.navigation.splice(
    0,
    adminModule.navigation.length,
    ...buildNavigation(adminText(ctx.i18n?.locale ?? DEFAULT_LOCALE)),
  );
}
```

### `ctx.http`

- **Tipo:** `HttpClient` de `@konnectere/contracts`.
- **Default:** si `init` no corre, el cliente usa `DEFAULT_ADMIN_BASE_URL = '/api/admin/v1'` con
  `createFetchHttpClient` (`src/api/admin-client.ts`).
- **Ejemplo:** el host pasa su cliente, que ya trae la base del BFF y el manejo de problem+json.

```ts
await adminModule.init?.({
  http: createFetchHttpClient({ baseUrl: '/api/admin/v1', moduleId: 'admin' }),
  env: {},
  events,
  session,
  i18n: { locale: 'es' },
});
```

### `ctx.i18n.locale`

- **Tipo:** `string` (acepta `es-PY`; se toma el prefijo antes del guion).
- **Default:** `es` cuando no se pasa o no hay catálogo (`adminText` cae en el idioma base y luego en `es`).
- **Catálogo:** namespace `admin`, `es` y `en` (`src/i18n/messages.ts`). Detalle en [i18n.md](./i18n.md).
- **Navegación:** el manifest se crea al importar con `es`; `init(ctx)` re-etiqueta `navigation` con el locale recibido
  (sin overrides del operador). Las pantallas no leen este valor: el idioma lo decide el `I18nProvider` de
  `@konnectere/ui` que monta el host.

### Otros campos del contexto

`ctx.env`, `ctx.events` y `ctx.session` forman parte del `ModuleContext` del contrato. El módulo no los lee. La sesión
se obtiene de `SessionProvider` de `@konnectere/auth-web`, que el host debe montar (requisito de `RequireAuth` y
`RequirePermission`).

## Constantes de build

| Constante               | Valor en build de librería (`vite.config.ts`) | Valor en remote (`vite.remote.config.ts`) | Valor en dev (`vite.dev.config.ts`) | Ejemplo / uso                                                                 |
| ----------------------- | --------------------------------------------- | ----------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------- |
| `__ADMIN_WEB_VERSION__` | `version` de `package.json` (JSON string)     | `version` de `package.json`               | `"0.0.0-dev"`                       | `version` del manifest `KonnectereModule` (`version: __ADMIN_WEB_VERSION__`). |

El `define` es estático: cambia solo al reconstruir. La versión del paquete la sube semantic-release (ver
[implementacion.md](./implementacion.md#release-y-canales)).

## Variables de desarrollo

Solo aplican a `pnpm dev` (`vite.dev.config.ts`). Se leen con `process.env`.

| Variable        | Default                 | Ejemplo                                        | Efecto                                                       |
| --------------- | ----------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| `ADMIN_BFF_URL` | `http://localhost:3002` | `ADMIN_BFF_URL=http://localhost:4002 pnpm dev` | Destino del proxy de `/api/admin` (admin-bff).               |
| `AUTH_BFF_URL`  | `http://localhost:3001` | `AUTH_BFF_URL=http://localhost:4001 pnpm dev`  | Destino del proxy de `/api/auth` (auth-bff, login y sesión). |

Puerto del servidor de desarrollo: `5173` (fijo en `vite.dev.config.ts`). La app de `dev/` no tiene modo de mocks:
para trabajar sin BFF, usá el modo de mocks del shell (ver [implementacion.md](./implementacion.md#correr-en-dev)).

## Variables de instalación

No hay variables de build en el repo. La instalación del paquete privado usa la credencial de npm, nunca un archivo del
repo:

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=<TOKEN_CON_SCOPE_read:packages>" pnpm install
```

- `.npmrc` del repo: `@josepanz:registry=https://npm.pkg.github.com`.
- `publishConfig.registry` de `package.json` es el mismo host y el acceso es `restricted`.
- Para el consumidor, la misma línea de `.npmrc` más la variable de entorno o `~/.npmrc` del usuario. Sin credencial en
  el repo.

## Build de Module Federation (remote)

`pnpm build:remote` no lee variables de entorno. Su configuración es fija en `vite.remote.config.ts`:

| Campo                 | Valor                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `name` (remote)       | `konnectere_admin`                                                                                                               |
| `filename`            | `remoteEntry.js`                                                                                                                 |
| `exposes`             | `./module` → `./src/module.tsx` (default export = `adminModule`)                                                                 |
| `outDir`              | `dist-remote` (`emptyOutDir: true`)                                                                                              |
| Compartidos singleton | `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@konnectere/ui`, `@konnectere/contracts`, `@konnectere/auth-web` |

El lado que consume el remote (el shell) es quien decide si carga remotes. En el shell, la carga en runtime depende de
`MF_ENABLED` (en `env.js`, generado en arranque) y de `REMOTES_URL` (lista de remotes validada por `RemoteRegistry`); en
dev, `VITE_MF_ENABLED`. Ver `konnectere-shell/.env.example` y su `ARCHITECTURE.md`.

## Configuración del BFF (referencia)

Estas claves no pertenecen a este repo, pero condicionan lo que la UI muestra:

- `SYSTEM_MODULES` en `konnectere-admin-bff`: lista de módulos que aparecen en el dashboard. El texto de estado vacío
  la menciona.
- Proveedor de identidad del BFF: determina qué operaciones devuelven 501 (por ejemplo, actividad de usuario). Ver
  [pantallas.md](./pantallas.md#estados-transversales).
