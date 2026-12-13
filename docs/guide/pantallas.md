# Pantallas y rutas

Rutas absolutas del shell (prefijo `basePath` `/admin`, definido en `src/lib/paths.ts`). Las rutas relativas que
declara el manifest son las de la columna "Ruta relativa". Todas son privadas.

Fuentes: `src/module.tsx` (rutas, permisos, navegación), `src/pages/*.tsx` (pantallas), `src/api/admin-client.ts`
(endpoints), `src/i18n/messages.ts` (textos de estado).

## Permisos

| Permiso                   | Uso en el módulo                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `admin:system.read`       | Entrar a `dashboard` (estado de módulos).                                                                                |
| `admin:users.read`        | Entrar a `users` y `users/:id`.                                                                                          |
| `admin:users.write`       | Crear, editar, habilitar/deshabilitar, desbloquear, resetear, vincular roles, desvincular identidades, revocar sesiones. |
| `admin:roles.read`        | Entrar a `roles`.                                                                                                        |
| `admin:roles.write`       | Crear, editar, borrar roles y cambiar la matriz rol × permiso.                                                           |
| `admin:permissions.read`  | Entrar a `permissions` y ver la pestaña "Matriz" de `roles` (la matriz carga `GET /permissions`).                        |
| `admin:permissions.write` | Crear, editar, borrar permisos.                                                                                          |
| `admin:audit.read`        | Entrar a `audit` (eventos), ver el detalle, descargar el CSV y listar las fuentes de auditoría.                          |
| `admin:audit.verify`      | Entrar a `audit/integrity` y verificar la cadena de cada fuente.                                                         |
| `admin:data-audit.read`   | Entrar a `audit/changes` y `audit/records/...`; ver los cambios de datos de una traza en el detalle de un evento.        |
| `admin:settings.read`     | Entrar a `settings`, ver valores e historial.                                                                            |
| `admin:settings.write`    | Editar y restablecer ajustes.                                                                                            |

`RequireAuth` exige sesión; `RequirePermission` (de `@konnectere/auth-web`) corta el acceso si falta el permiso de la
ruta. Los controles de escritura se ocultan o deshabilitan con `usePermission(...)`, así que la UI no depende solo del
guard de ruta.

## Navegación

El grupo `admin` (ícono `settings`, `order` 800) tiene un ítem por pantalla. Cada ítem declara su `permission` y el
`Sidebar` del shell lo oculta si el usuario no la tiene.

| Ítem             | Ruta absoluta            | `id`                    | Ícono       | `order` | Permiso                  |
| ---------------- | ------------------------ | ----------------------- | ----------- | ------- | ------------------------ |
| Dashboard        | `/admin/dashboard`       | `admin-dashboard`       | `dashboard` | 1       | `admin:system.read`      |
| Usuarios         | `/admin/users`           | `admin-users`           | `users`     | 2       | `admin:users.read`       |
| Roles            | `/admin/roles`           | `admin-roles`           | `shield`    | 3       | `admin:roles.read`       |
| Permisos         | `/admin/permissions`     | `admin-permissions`     | `key`       | 4       | `admin:permissions.read` |
| Auditoría        | `/admin/audit`           | `admin-audit`           | `file-text` | 5       | `admin:audit.read`       |
| Cambios de datos | `/admin/audit/changes`   | `admin-audit-changes`   | `file-text` | 6       | `admin:data-audit.read`  |
| Integridad       | `/admin/audit/integrity` | `admin-audit-integrity` | `shield`    | 7       | `admin:audit.verify`     |
| Ajustes          | `/admin/settings`        | `admin-settings`        | `settings`  | 8       | `admin:settings.read`    |

La ruta índice (`''`) redirige a `dashboard`. `users/:id` no tiene ítem de menú: se llega desde la tabla de usuarios.

```mermaid
flowchart TD
  A[Navegación a /admin/...] --> B{RequireAuth: hay sesión?}
  B -- no --> L[Login del shell / auth-web]
  B -- sí --> C{RequirePermission: tiene el permiso de la ruta?}
  C -- no --> F[Acceso denegado de auth-web]
  C -- sí --> D[Pantalla]
  D --> E{Control de escritura}
  E -- usePermission de *.write --> G[Botón visible y habilitado]
  E -- sin *.write --> H[Botón oculto o deshabilitado]
  G --> I[Llamada al BFF]
  I -- 403 --> J[Toast: No tenés permiso para realizar esta acción]
  I -- 501 --> K[Toast o texto: no disponible con el proveedor de identidad]
```

## Dashboard (`dashboard`)

- **Ruta:** `/admin/dashboard` (relativa `dashboard`).
- **Permiso:** `admin:system.read`.
- **Muestra:** una tarjeta por módulo configurado en el BFF (`id`, estado `up`/`down`, `detail`, versión, latencia,
  hora de chequeo). El subtítulo muestra el adaptador de identidad (`capabilities.adapter`) si la consulta responde.
- **Acciones:** botón "Actualizar" (refetch manual). El listado se refresca solo cada 30 s.
- **Endpoints:** `GET /system/modules` (`systemModules`), `GET /capabilities` (`capabilities`, sin reintentos; si falla,
  el subtítulo cae a la descripción por defecto).
- **Estados:**
  - Carga: tres `Skeleton` en cuadrícula.
  - Vacío: `EmptyState` "No hay módulos configurados"; la descripción indica configurar `SYSTEM_MODULES` en el BFF.
  - Error: `ErrorState` con "No pudimos cargar los datos." y reintento.
  - Sin permiso: lo resuelve el guard de ruta.

## Usuarios (`users`)

- **Ruta:** `/admin/users` (relativa `users`).
- **Permiso:** `admin:users.read`. Botón "Nuevo usuario" y diálogo de alta solo con `admin:users.write`.
- **Muestra:** tabla de servidor con columnas usuario (enlace al detalle), correo, estado (`ACTIVE`/`DISABLED`, con
  bloqueo si `lockedUntil` está en el futuro), proveedores, roles y fecha de alta.
- **Acciones:**
  - Búsqueda por texto (`q`), con antirrebote de 300 ms; se envía al servidor.
  - Filtro de estado: Todos, Activo, Deshabilitado.
  - "Cargar más": paginación por cursor de 20 en 20.
  - Alta (solo `users.write`), en un diálogo con modo **contraseña** o **invitación**. Campos: correo, usuario,
    nombre visible y contraseña (solo en modo contraseña). Requiere correo o usuario; la invitación exige correo.
- **Endpoints:** `GET /users?limit=20&q=&status=&cursor=` (`listUsers`); `POST /users` (`createUser`, body
  `{ invite, email?, username?, displayName?, password? }`).
- **Estados:**
  - Carga: estado de carga de la tabla (`isPending`).
  - Vacío: "No hay usuarios" con descripción para probar otra búsqueda o crear uno.
  - Error: mensaje de carga con reintento.
  - Alta: éxito "Usuario creado" o "Invitación enviada" según `invitation.sent`; errores por toast.

## Detalle de usuario (`users/:id`)

- **Ruta:** `/admin/users/:id` (relativa `users/:id`). El `id` se codifica con `encodeURIComponent`.
- **Permiso:** `admin:users.read`. Acciones y edición con `admin:users.write`.
- **Cabecera (acciones, solo `users.write`):**
  - "Deshabilitar" si está `ACTIVE`, o "Habilitar" si está `DISABLED`. Ambas con confirmación.
  - "Desbloquear": aparece solo si `lockedUntil` está en el futuro.
  - "Forzar reset": confirmación; llama con `revokeSessions: true`.
- **Pestañas:**
  - **Datos:** formulario de nombre visible, correo y usuario (`PATCH /users/:id`). Campos deshabilitados sin
    `users.write`. Validación de correo con zod. Vacíos se envían como `null`.
  - **Identidades:** tabla de proveedor, `subject` y correo de cada identidad. "Desvincular" con confirmación
    (`DELETE /users/:id/identities/:identityId`), solo `users.write`. Si `GET /capabilities` informa
    `users.identities.unlink-native: false`, el botón se oculta en la identidad nativa del adaptador (`id` = nombre del
    adaptador). Vacío: "Sin identidades vinculadas".
  - **Roles:** lista de roles del usuario. Quitar un rol (`DELETE /users/:id/roles/:roleId`) y asignar uno desde un
    selector (`PUT /users/:id/roles/:roleId`). El selector requiere `users.write` **y** `roles.read`; sus opciones salen de
    `GET /roles`. Vacío: "Sin roles asignados".
  - **Actividad:** eventos del usuario paginados de 20 en 20 (`GET /users/:id/events`), con fecha, evento, proveedor,
    método e IP. Botón "Revocar sesiones" con confirmación (`POST /users/:id/sessions/revoke`, solo `users.write`).
    Vacío: "Sin eventos registrados".
- **Endpoints:** `GET /users/:id`; `POST /users/:id/enable`; `POST /users/:id/disable`; `POST /users/:id/unlock`;
  `POST /users/:id/force-reset`; `PATCH /users/:id`; los de identidades, roles, eventos y sesiones indicados arriba.
- **Estados:**
  - Carga: `Skeleton`.
  - 404: "Usuario no encontrado", sin reintento.
  - Otro error: "No pudimos cargar los datos." con reintento.
  - Pestaña Actividad con 501: "Esta operación no está disponible con el proveedor de identidad configurado." (la
    consulta no reintenta para que el 501 llegue a la UI).
  - Sin permiso de escritura: los controles no aparecen; la lectura sigue disponible.

## Roles (`roles`)

- **Ruta:** `/admin/roles` (relativa `roles`).
- **Permiso:** `admin:roles.read`. Crear, editar y borrar requieren `admin:roles.write`. La pestaña "Matriz" requiere
  `admin:permissions.read`.
- **Pestaña Lista:** tabla de roles con nombre, descripción, permisos, número de usuarios y acciones. Alta y edición en un diálogo
  (nombre validado con `^[A-Za-z0-9][A-Za-z0-9._-]*$`, descripción de hasta 256 caracteres). Borrado con confirmación.
- **Pestaña Matriz:** (solo con `admin:permissions.read`) filas de roles × columnas de permisos agrupadas por módulo. Cada celda alterna el permiso del rol
  y guarda el conjunto completo (`PUT /roles/:id/permissions`). Mientras una mutación está pendiente, todas las celdas
  quedan deshabilitadas.
- **Endpoints:** `GET /roles`; `POST /roles`; `PATCH /roles/:id`; `DELETE /roles/:id`; `PUT /roles/:id/permissions`;
  `GET /permissions` (para la matriz).
- **Estados:**
  - Error de roles: `ErrorState` con reintento.
  - Error al cargar permisos (pestaña Matriz): `ErrorState` con reintento; mientras cargan, esqueleto.
  - Vacío de lista: "No hay roles".
  - Sin `roles.write`: celdas de la matriz deshabilitadas y sin botones de alta, edición o borrado.

## Permisos (`permissions`)

- **Ruta:** `/admin/permissions` (relativa `permissions`).
- **Permiso:** `admin:permissions.read`. Alta, edición y borrado requieren `admin:permissions.write`.
- **Muestra:** tabla de permisos (nombre, módulo derivado del nombre, descripción y acciones).
- **Acciones:** alta y edición en diálogo. El nombre debe cumplir `modulo:recurso.accion` o ser `platform:admin`
  (`isPermissionName`). Borrado con confirmación.
- **Endpoints:** `GET /permissions`; `POST /permissions`; `PATCH /permissions/:id`; `DELETE /permissions/:id`.
- **Estados:** carga de tabla; error "No pudimos cargar los datos." con reintento; vacío "No hay permisos".

## Auditoría

Cuatro pantallas con una barra de pestañas común (`AuditNav`, `nav aria-label="Pantallas de auditoría"`) que muestra
sólo las que la sesión puede ver. Contrato HTTP: `/api/admin/v1/audit/*` de admin-bff (tipos locales en
`src/api/audit-types.ts`; se reemplazarán por los de `@konnectere/contracts` cuando se publiquen).

### Fuentes activas y configuración opcional

Todas las pantallas piden `GET /audit/sources` (`useAuditSources`) y **sólo muestran las fuentes con `status` distinto de
`disabled`**: con guardian desactivado no aparece guardian en filtros, badges, integridad ni resultados. Una fuente `down`
se muestra con un aviso ("Fuentes sin respuesta: ...") y el resto de los datos sigue visible. El filtro de fuente sólo
aparece si hay más de una fuente con la capacidad correspondiente (`events` o `data`).

`GET /audit/config` (`useAuditConfig`) aporta `logsUrlTemplate`: con valor, el detalle de un evento muestra "Ver logs"
(`{traceId}` se reemplaza por la traza codificada, se abre en pestaña nueva con `rel="noopener noreferrer"`); vacío o
ausente = sin link.

### Eventos (`audit`)

- **Ruta:** `/admin/audit`. **Permiso:** `admin:audit.read`.
- **Tabla:** código (badge), nombre traducido (`lang=es|en` según el idioma activo), actor, recurso, resultado
  (Éxito / Fallo / Denegado), fecha relativa con la absoluta debajo, fuente. Paginación por cursor ("Cargar más").
- **Filtros:** fuente, código, módulo, actor, resultado, tipo de recurso, traceId, texto libre (`q`), desde y hasta.
  Se aplican al enviar el formulario. `?traceId=` en la URL precarga el filtro de traza.
- **Detalle lateral** (`Sheet`): actor, módulo, recurso, IP enmascarada, navegador, secuencia, hash, `detail` en JSON,
  traceId con **Copiar**, **Ver logs** (si hay plantilla), **Filtrar por esta traza**, otros eventos de la traza
  (`GET /audit/traces/:traceId`) y, con `admin:data-audit.read`, los **cambios de datos de la traza**
  (`GET /audit/events/:source/:id`, mismo `lang`) con enlace al historial de cada registro.
- **Exportar CSV:** enlace a `GET /audit/events/export?...` con los mismos filtros y `lang` (sin `limit`/`cursor`).
- **Estados:** carga, vacío "No hay eventos para este filtro", error con reintento.

### Cambios de datos (`audit/changes`)

- **Ruta:** `/admin/audit/changes`. **Permiso:** `admin:data-audit.read`.
- **Lista agrupada por registro** (`source/table/recordId`). Cada grupo muestra el enlace al historial, la fuente, el
  módulo, el rango de versiones (`v3 → v4`; si incluye el alta, `v4`), el resumen **"N cambios · M campos · +x −y"** y una
  fila por cambio (avatar, actor, badge INSERT/UPDATE/DELETE, `v3 → v4`, campos, motivo, fecha).
- **Cómo se cuenta `+x −y`:** campo agregado `+1`; eliminado `−1`; cambiado o redactado `+1 −1`. `M` son los campos
  distintos tocados.
- **Filtros:** fuente, módulo, tabla, registro, actor, operación, traceId, desde y hasta. Endpoint:
  `GET /audit/data-changes`.

### Historial del registro (`audit/records/:source/:table/:recordId`)

- **Ruta:** `/admin/audit/records/crm/contacts/c-1`. **Permiso:** `admin:data-audit.read`.
- **Cabecera:** tabla/registro, fuente, módulo, versión actual, badge "Eliminado", creado por/cuándo, último cambio,
  resumen y **contribuyentes** (actor y cantidad de cambios). Endpoint: `GET /audit/records/:source/:table/:recordId/history`.
- **Línea de tiempo** (`ol`): una versión por cambio, más reciente primero, con badge de operación, `v3 → v4`, actor,
  fecha, motivo, enlace a la traza (`/admin/audit?traceId=...`) y el diff por campo.
- **Diff:** vista **Unificada** (líneas `−` rojas / `+` verdes, con texto oculto para lectores de pantalla) o **Lado a
  lado** (tabla Ruta / Antes / Después). JSON anidado y arrays se recorren por ruta (`address.geo.lng`, `tags[1]`); sólo
  se listan las hojas con cambios y se indica cuántas no cambiaron. Un campo `redacted` muestra **"••• (oculto)"** y nunca
  sus valores.
- **Comparar dos versiones:** casilla "Comparar vN" en cada versión; con dos marcadas aparece el panel "Comparación vA → vB"
  (`GET .../compare?from=&to=`). Una tercera selección descarta la elegida primero.
- **Paginación:** "Cargar más" (20 por página).

### Integridad (`audit/integrity`)

- **Ruta:** `/admin/audit/integrity`. **Permiso:** `admin:audit.verify` (los botones se deshabilitan sin él).
- Lista las fuentes activas con su estado (Disponible / Sin respuesta) y un botón **Verificar integridad** por fuente que
  llama `POST /audit/verify` `{ source, scope }`; "Verificar todas las fuentes" omite `source`. El alcance (`events`,
  `data`, `all`) se elige en un selector. Cada resultado muestra **OK** ("Íntegra: N registros verificados.") o **Cadena
  rota** ("La cadena se rompe en la secuencia N (CODE)."), con `role="alert"` en el caso roto. Un nuevo resultado de una
  fuente reemplaza al anterior.

### `RecordHistoryButton`

Componente exportado desde `src/index.ts` para que otros MFEs enlacen al historial desde sus pantallas de detalle:

```tsx
import { RecordHistoryButton } from '@konnectere/admin-web';

<RecordHistoryButton source="crm" table="contacts" recordId={contact.id} />;
```

Renderiza un enlace "Ver historial" a `/admin/audit/records/:source/:table/:recordId` y **no se muestra** si la sesión no
tiene `admin:data-audit.read`. Requiere el `SessionProvider` y el router del host.

### Componentes de diff

`FieldDiffView`, `ChangeDiff`, `DiffModeToggle`, `OperationBadge` y `ChangeSummary` viven en `src/components/diff/` y son
internos: no se exportan desde `src/index.ts`, para que carguen sólo con las pantallas de auditoría (chunks lazy). La lógica
de aplanado está en `src/lib/diff.ts` (`diffRows`, `groupChanges`, `versionRange`).

### Carga diferida y presupuesto de bundle

Las cuatro pantallas de auditoría se cargan con `React.lazy` + `Suspense` en `src/module.tsx` (code splitting): ni ellas ni
el diff entran al arranque del módulo. `bundle-budget.json` mide por separado la lib sin auditoría, los chunks lazy de
auditoría y el entry (`dist/index.js`, que sólo agrega `RecordHistoryButton` y tipos).

### Errores (§9.1)

`src/lib/audit-error.ts` traduce los problem+json de `/audit/*`: **503** "La fuente «x» no está disponible" (usa el campo
`source` del problem), **403** sin permiso, **404** (texto propio de cada pantalla: registro sin historial, versión
inexistente), **400** consulta inválida; el resto, error de carga genérico. En Integridad, una fuente caída llega como
`ok:false, error:'unavailable'` y se muestra "No disponible" (no "Cadena rota"). Si el detalle de un evento trae
`dataChangesTruncated`, se avisa que sólo se muestran los primeros cambios (tope 200 del BFF).

## Ajustes (`settings`)

- **Ruta:** `/admin/settings` (relativa `settings`).
- **Permiso:** `admin:settings.read`. Editar y restablecer requieren `admin:settings.write`.
- **Muestra:** ajustes agrupados por `group`, cada uno con su control según `type` (los metadatos los publica el BFF):
  - `boolean`: interruptor.
  - `number`: entero entre `min` y `max`.
  - `enum`: selector limitado a `options`.
  - `string`: texto de hasta `max` (1000 por defecto). Si `format` es `email`, valida correo.
- **Acciones:**
  - Guardar (solo `settings.write`): `PUT /settings/:key` con `{ value }`.
  - Restablecer al valor por defecto (solo `settings.write` y si `isDefault` es falso): confirmación y
    `DELETE /settings/:key`.
  - Historial (cualquiera con lectura): diálogo paginado de 20 en 20 con cambios (`GET /settings/:key/history`).
- **Endpoints:** `GET /settings`; `PUT /settings/:key`; `DELETE /settings/:key`; `GET /settings/:key/history`.
- **Estados:** carga; vacío "No hay ajustes"; error con reintento; historial vacío "Sin cambios registrados"; sin escritura,
  los controles quedan deshabilitados y sin botón de guardar.

## Estados transversales

| Estado               | Dónde se ve                                                                                                   | Origen                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Sin sesión           | Redirección al login del shell                                                                                | `RequireAuth` (`@konnectere/auth-web`)                   |
| Sin permiso (ruta)   | Pantalla de acceso denegado                                                                                   | `RequirePermission` (`@konnectere/auth-web`)             |
| Sin permiso (acción) | Control oculto o deshabilitado; si se fuerza, toast "No tenés permiso para realizar esta acción."             | `usePermission` + mapeo 403 (`src/lib/error-message.ts`) |
| 501 (no soportado)   | Toast o texto "no está disponible con el proveedor de identidad configurado"                                  | `errorMessage`                                           |
| 502 por IdP          | Toast específico si el detalle trae `(403)` o `(401)`: el BFF no tiene credenciales válidas para el proveedor | `errorMessage` (`gatewayMessage`)                        |
| Error genérico       | "No pudimos cargar los datos." (lectura) o "No pudimos completar la operación. Intentá de nuevo." (acción)    | `messages.ts`                                            |

Las acciones usan `useAction` (`src/hooks/use-action.ts`): éxito con toast, invalidación de consultas relacionadas y
error con toast.
