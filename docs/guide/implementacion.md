# Implementación e integración

Pasos para trabajar con este módulo: correrlo en desarrollo, integrarlo al shell, publicarlo y crear un MFE nuevo a partir
de la misma plantilla.

Requisitos: Node `>=24` (`engines`, `.nvmrc`) y pnpm (`packageManager: pnpm@12.29.0`). Sin npm ni yarn.

## Correr en dev

### Con BFFs reales (recomendado)

El módulo necesita `konnectere-admin-bff` (`:3002`) y `konnectere-auth-bff` (`:3001`) para iniciar sesión y cargar datos.
Esos servicios salen del compose del repositorio `konnectere-platform` (Postgres, Redis, Keycloak con el realm
`konnectere`, Mailpit). Levantalos antes de seguir.

```bash
env "npm_config_//npm.pkg.github.com/:_authToken=$(gh auth token)" pnpm install
pnpm dev                       # http://localhost:5173
```

- `vite.dev.config.ts` proxea `/api/admin` a `ADMIN_BFF_URL` (default `http://localhost:3002`) y `/api/auth` a
  `AUTH_BFF_URL` (default `http://localhost:3001`).
- La app de `dev/` monta el módulo en un host mínimo: `/auth/*` (login de `@konnectere/auth-web`) y `/admin/*` (privado).
  Entrá por `/auth/login`; después navegá a `/admin/dashboard`.
- El menú de `dev/main.tsx` filtra los ítems por permiso con `hasPermission`.

El token de `gh` se pasa solo por entorno al comando; no se escribe en disco.

### Con mocks

Este repo no tiene modo de mocks en la app de desarrollo. MSW se usa solo en los tests (`src/test/bff.ts`, con
`src/test/setup-msw.ts`). El modo `VITE_MOCKS` del shell tampoco cubre `admin-bff`: sus mocks solo registran endpoints de
autenticación y de contenido (`src/mocks/handlers.ts`). Para ver pantallas de administración sin BFF, la vía disponible es
la suite de tests:

```bash
pnpm test:watch                # Vitest con los handlers MSW de src/test/bff.ts
```

Los handlers reproducen el contrato del BFF: paginación por cursor, problem+json y los códigos 404, 409 y 501.

## Integración al shell

El shell consume este paquete de dos formas, que pueden convivir.

### Build-time (npm)

El paquete se instala como dependencia del shell y el shell lo importa en `src/modules/registry.ts`:

```ts
// mfe:imports:start
import { adminModule } from '@konnectere/admin-web';
// mfe:imports:end
// mfe:modules:start
export const registeredModules = [authModule, adminModule /* ... */];
// mfe:modules:end
```

El shell valida el manifest con `moduleSchema`, descarta los inválidos o con `id`/`basePath` duplicados, y ejecuta
`init(ctx)` aislando fallos.

Los marcadores `mfe:*` los mantiene la CLI del shell. No los edites a mano. Los comandos (desde la raíz de
`konnectere-shell`):

| Comando                                                                       | Qué hace                                                                                                                                      |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm mfe:add <id>`                                                           | Modo build por defecto: instala `@konnectere/<id>-web` en la versión exacta del canal y edita `registry.ts` y `src/app.css` entre marcadores. |
| `pnpm mfe:add <id> --channel latest`                                          | Fija el canal explícitamente (`beta`, `next` o `latest`).                                                                                     |
| `pnpm mfe:add <id> --mode remote --url <url> --env <develop\|qa\|production>` | Modo remote: agrega la entrada a `k8s/overlays/<env>/remotes.json`. No instala nada.                                                          |
| `pnpm mfe:remove <id> [--mode remote --env <env>]`                            | Quita el MFE del registro (build o remote).                                                                                                   |
| `pnpm mfe:list [--offline]`                                                   | Lista MFEs instalados, versión, canal y si están atrasados respecto del dist-tag.                                                             |
| `pnpm mfe:sync-channel <canal>`                                               | Reinstala todos los MFEs registrados a la versión del canal (promociones).                                                                    |

El canal se infiere de la rama del shell: `develop` → `beta`, `qa` → `next`, `master` → `latest`. Si el dist-tag no existe
para ese MFE, cae a `latest` y avisa. El token del registro sale de `npm_config_//npm.pkg.github.com/:_authToken` o
`NODE_AUTH_TOKEN`; si faltan, se pide a `gh auth token` y viaja solo en el entorno del proceso hijo.

### Runtime (Module Federation)

El remote de este repo se construye con:

```bash
pnpm build:remote              # genera dist-remote/ con remoteEntry.js
```

`vite.remote.config.ts` expone `./module` (default export = `adminModule`) con el nombre `konnectere_admin`. Los compartidos
son singleton: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@konnectere/ui`, `@konnectere/contracts` y
`@konnectere/auth-web`. Si el remote carga su propia copia de React, el árbol de hooks se rompe; por eso la lista es
fija.

En el shell, la carga en runtime se activa con `MF_ENABLED` (en `env.js`) y `VITE_MF_ENABLED` (en dev). La lista de
remotes sale de `REMOTES_URL`. `src/federation/runtime-loader.ts` llama a `registerRemotes(..., { force: true })` con
`type: 'module'` y luego a `loadRemote('<id>/module')`, con timeout. Los fallos se acumulan y el módulo queda fuera sin
tumbar el shell.

Para registrar el remote de este MFE:

```bash
pnpm mfe:add admin --mode remote --url https://<host-del-cdn>/admin/remoteEntry.js --env qa
```

El host real del CDN lo define el despliegue; no lo fijes en el repo.

### Diagramas

Arranque del shell y carga de configuración (`konnectere-shell/ARCHITECTURE.md`):

```mermaid
sequenceDiagram
  autonumber
  participant B as Navegador
  participant M as main.tsx (shell)
  participant E as window.__KNX_ENV__ (env.js)
  participant R as bootstrap.ts
  participant F as Module Federation
  B->>M: carga index.html y env.js
  M->>E: readEnv() valida con zod
  alt env inválido
    M-->>B: pantalla de error de arranque (EnvError)
  else env válido
    opt VITE_MOCKS=true
      M->>M: arranca MSW
    end
    M->>R: bootstrap(env)
    R->>R: toma manifests de modules/registry.ts
    opt MF_ENABLED=true
      R->>F: descarga REMOTES_URL y valida RemoteRegistry
      F-->>R: loadRemote('<id>/module') en paralelo, con timeout
    end
    R->>R: validateModules (moduleSchema, duplicados)
    R->>R: initModules: init(ctx) aislado por módulo
    R-->>B: árbol de providers y router
  end
```

Resolución de módulos: build-time frente a remote, con fallback:

```mermaid
flowchart TD
  Reg[registeredModules: build-time] --> V[validateModules]
  Rem[remotes de REMOTES_URL] -->|solo con MF_ENABLED| L[loadRemote id/module]
  L -- ok --> V
  L -- error o timeout --> F1[ModuleFailure reason=remote]
  V -- inválido o id/basePath duplicado --> F2[descartado]
  V -- ok --> I[init ctx aislado]
  I -- error --> F3[ModuleFailure en init]
  I -- ok --> Rt[rutas del módulo]
  F1 --> Aviso[aviso de módulo no disponible en /id-caido/*]
  F3 --> Aviso
  F2 --> Aviso
```

Navegación y guard de permisos de este módulo: ver el diagrama de [pantallas.md](./pantallas.md#navegación).

## Pantallas de auditoría: implementación paso a paso

1. **Contrato.** `src/api/audit-types.ts` define `AuditEvent`, `DataChange`, `FieldDiff`, `RecordHistory`, `VerifyResult`
   y `AuditSourceInfo` con los nombres de la spec. Es una copia local temporal: cuando `@konnectere/contracts` los
   publique se reemplaza por `import type { ... } from '@konnectere/contracts'` (hay un `TODO` en el archivo).
2. **Cliente.** `src/api/audit-client.ts` (`createAuditApi`) agrega a `AdminClient` los métodos `auditSources`,
   `auditConfig`, `listAuditEvents`, `getAuditEvent`, `listDataChanges`, `recordHistory`, `compareRecord`, `auditTrace`,
   `verifyAudit` y `auditExportUrl`. Las claves de caché están en `src/api/keys.ts`.
3. **Diff.** `src/lib/diff.ts` aplana un `FieldDiff` en filas por hoja (`diffRows`), agrupa cambios por registro
   (`groupChanges`) y formatea rangos de versión. `src/components/diff/` renderiza el resultado (rojo/verde, redactado).
4. **Pantallas.** `src/pages/audit-*-page.tsx` y `record-history-page.tsx`; rutas, ítems de navegación y permisos en
   `src/module.tsx`; textos en `src/i18n/messages.{es,en}.ts` (prefijos `audit.`, `changes.`, `history.`, `integrity.`,
   `diff.`, `op.`, `summary.`). `src/i18n/messages.test.ts` garantiza la paridad es/en (claves y placeholders).
5. **Reutilización.** Otros MFEs importan `RecordHistoryButton` (ver [pantallas.md](./pantallas.md#recordhistorybutton)).
6. **Pruebas.** El BFF simulado de auditoría está en `src/test/audit-bff.ts` (varias fuentes incluida guardian, eventos
   con los tres resultados, historial de cuatro versiones, campo redactado, JSON anidado y arrays). Se manipula con
   `auditState` (por ejemplo, `auditState.sources` para desactivar guardian o `auditState.brokenSource` para romper una
   cadena). `src/e2e/audit-flow.test.tsx` recorre evento -> historial -> comparación -> integridad con el router real del
   módulo.

```mermaid
flowchart LR
  E[Eventos] -- traza / enlace --> H[Historial del registro]
  C[Cambios de datos] -- enlace --> H
  H -- comparar vA vs vB --> D[Panel de comparación]
  E --- I[Integridad]
  B[RecordHistoryButton en otros MFEs] --> H
```

## Build y publicación

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:remote && pnpm check:size && pnpm verify:forbidden
```

- `pnpm build`: ESM con `preserveModules` en `dist/` y `.d.ts` con `tsc -p tsconfig.build.json`.
- `pnpm check:size`: compara contra `bundle-budget.json`.
- `pnpm verify:forbidden`: `scripts/check-forbidden.mjs` busca términos prohibidos en los archivos versionados. Vale para
  cualquier documentación que agregues.

### Release y canales

Semantic-release (`release.config.cjs`) publica desde las ramas:

| Rama      | Canal npm (dist-tag) | Prerelease |
| --------- | -------------------- | ---------- |
| `develop` | `beta`               | `beta`     |
| `qa`      | `next`               | `next`     |
| `master`  | `latest`             | ninguna    |

El paso `prepareCmd` reconstruye `dist/` con la versión ya fijada, porque el manifest la incluye. `publishCmd` llama a
`scripts/publish-with-retry.mjs <canal>`, que reintenta el 409 de GitHub Packages en el primer release de un paquete. El
commit de release lleva `[skip ci]`.

## Crear un MFE nuevo desde cero

Ejemplo: un MFE de informes, id `reports`, `basePath` `/reports`, paquete `@josepanz/konnectere-reports-web`. Se toma como
modelo este repo.

### 1. Crear el repo desde la plantilla

Desde un clon de `konnectere-platform`:

```bash
node scripts/sync-templates.mjs ../konnectere-reports-web --kind lib --mfe --module reports --name konnectere-reports-web --dry-run
node scripts/sync-templates.mjs ../konnectere-reports-web --kind lib --mfe --module reports --name konnectere-reports-web
```

Flags relevantes:

| Flag            | Efecto                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| `--kind lib`    | Plantilla de librería (lo que es este repo: paquete npm consumido por el shell).                       |
| `--kind web`    | Plantilla de aplicación web (para el shell, o un MFE que sea app).                                     |
| `--kind bff`    | Plantilla de BFF. No combina con `--mfe`.                                                              |
| `--mfe`         | Agrega `mfe-notify.yml` y `scripts/mfe/notify.mjs`. Excluyente con `--shell`.                          |
| `--shell`       | Solo con `--kind web`, para el shell. Agrega `mfe-bump.yml`, `mfe-drift-report.yml` y `scripts/mfe/*`. |
| `--module <id>` | Módulo para k8s y `MODULE_ID` del Dockerfile.                                                          |
| `--name <repo>` | Reemplaza el nombre en k8s y en `{{REPO_NAME}}`.                                                       |
| `--migrate`     | Activa el Job de migraciones. Se detecta solo si el Dockerfile tiene el target `migrate`.              |
| `--dry-run`     | Lista lo que escribiría sin tocar archivos.                                                            |

Los archivos con `konnectere:keep` no se sobrescriben. `.npmrc`, `pnpm-workspace.yaml`, `bundle-budget.json`, `.gitleaks.toml`,
`.trivyignore`, `.jscpd.json` y `sonar-project.properties` se crean solo si faltan.

### 2. Paquete

Tomá `package.json` de este repo como base y cambiá:

```json
{
  "name": "@josepanz/konnectere-reports-web",
  "description": "konnectere: micro frontend de informes",
  "type": "module",
  "sideEffects": false,
  "main": "./dist/index.js",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./package.json": "./package.json"
  },
  "publishConfig": { "registry": "https://npm.pkg.github.com", "access": "restricted" },
  "peerDependencies": {
    "@konnectere/auth-web": "^1.0.1",
    "@konnectere/contracts": "^1.3.1",
    "@konnectere/ui": "^1.0.1",
    "@tanstack/react-query": "^5.0.0",
    "@tanstack/react-table": "^9.3.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "react-hook-form": "^7.60.0",
    "react-router": "^8.5.0"
  }
}
```

Las dependencias de desarrollo, scripts y `engines` (`node >=24`) se copian tal cual del repo base. Los peers son los del
contrato: no agregues dependencias de runtime que el shell ya provea.

### 3. Manifest y rutas

`src/module.tsx` exporta el manifest. Mínimo funcional, con una pantalla protegida por permiso:

```tsx
import { defineModule, type KonnectereModule } from '@konnectere/contracts';
import { RequireAuth, RequirePermission } from '@konnectere/auth-web';
import { ReportsPage } from './pages/reports-page';

const READ = 'reports:reports.read' as const;

export const reportsModule: KonnectereModule = defineModule({
  id: 'reports',
  displayName: 'Informes',
  version: __REPORTS_WEB_VERSION__,
  basePath: '/reports',
  navigation: [
    {
      id: 'reports',
      label: 'Informes',
      path: '/reports/list',
      icon: 'file-text',
      order: 900,
      children: [
        {
          id: 'reports-list',
          label: 'Listado',
          path: '/reports/list',
          icon: 'file-text',
          order: 1,
          permission: READ,
        },
      ],
    },
  ],
  routes: {
    private: [
      {
        path: 'list',
        element: (
          <RequireAuth>
            <RequirePermission permission={READ}>
              <ReportsPage />
            </RequirePermission>
          </RequireAuth>
        ),
      },
    ],
  },
  permissions: [READ],
  init(ctx) {
    // Guardar ctx.http y ctx.i18n.locale, igual que admin-web (src/module.tsx).
  },
});

export default reportsModule;
```

Puntos a respetar, tomados de este repo:

- Declará el `id` y el `basePath` como en `admin`. El shell descarta `id` o `basePath` duplicados.
- `routes.private` tiene rutas relativas a `basePath`. Cada ruta protegida lleva `RequireAuth` + `RequirePermission`.
- `permissions` lista todo permiso que el módulo usa; sirve para el catálogo.
- Los textos de navegación se re-etiquetan en `init(ctx)` con el locale recibido (`buildNavigation(adminText(locale))`,
  como en `src/module.tsx`); no los dejes fijos al importar.
- `__REPORTS_WEB_VERSION__` se define en `vite.config.ts` con `define`, igual que `__ADMIN_WEB_VERSION__`.
- Exportá el manifest en `src/index.ts`: `export { reportsModule, default } from './module';`.

### 4. Cliente del BFF

Creá un cliente tipado sobre `ctx.http` (como `src/api/admin-client.ts`) y un `getClient()` que use el `http` que llegó
por `init`. Las llamadas van siempre por el BFF, nunca directo a un servicio.

### 5. Permisos

Los permisos son cadenas `modulo:recurso.accion`, validadas por `isPermissionName`. Declará el conjunto en el manifest y
dalos de alta en el catálogo de permisos del ecosistema para poder asignarlos a roles. Quién da de alta el permiso
depende del BFF y del flujo de permisos de la plataforma (ver la guía maestra de `konnectere-platform`).

### 6. Registro en el shell

En el shell, con la versión publicada del MFE:

```bash
pnpm mfe:add reports --channel beta        # rama develop: canal beta
```

La CLI instala `@konnectere/reports-web` y actualiza `registry.ts` y `app.css` entre marcadores. No edites los marcadores
a mano. Para publicar el remote:

```bash
pnpm build:remote                          # en el MFE: dist-remote/remoteEntry.js
pnpm mfe:add reports --mode remote --url https://<cdn>/reports/remoteEntry.js --env qa   # en el shell
```

### 7. Verificación

En el MFE: `pnpm verify`. En el shell: `pnpm verify` y `pnpm mfe:list`. La propagación automática de releases (palabras
clave, `mfe-bump.yml`) está descrita en la guía maestra de `konnectere-platform`.

## Observaciones

Hallazgos del código de este repo. No se corrigieron.

1. **Claves i18n sin uso** (`src/i18n/messages.ts`, `common.forbiddenTitle` y `common.forbiddenDescription`). No aparecen en
   ninguna pantalla de este repo; el texto de acceso denegado lo pone `RequirePermission` de `@konnectere/auth-web`.
