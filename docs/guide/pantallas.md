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
| `admin:audit.read`        | Entrar a `audit`, ver el detalle y descargar el CSV.                                                                     |
| `admin:settings.read`     | Entrar a `settings`, ver valores e historial.                                                                            |
| `admin:settings.write`    | Editar y restablecer ajustes.                                                                                            |

`RequireAuth` exige sesión; `RequirePermission` (de `@konnectere/auth-web`) corta el acceso si falta el permiso de la
ruta. Los controles de escritura se ocultan o deshabilitan con `usePermission(...)`, así que la UI no depende solo del
guard de ruta.

## Navegación

El grupo `admin` (ícono `settings`, `order` 800) tiene un ítem por pantalla. Cada ítem declara su `permission` y el
`Sidebar` del shell lo oculta si el usuario no la tiene.

| Ítem      | Ruta absoluta        | `id`                | Ícono       | `order` | Permiso                                     |
| --------- | -------------------- | ------------------- | ----------- | ------- | ------------------------------------------- |
| Dashboard | `/admin/dashboard`   | `admin-dashboard`   | `dashboard` | 1       | `admin:system.read`                         |
| Usuarios  | `/admin/users`       | `admin-users`       | `users`     | 2       | `admin:users.read`                          |
| Roles     | `/admin/roles`       | `admin-roles`       | `shield`    | 3       | `admin:roles.read`                          |
| Permisos  | `/admin/permissions` | `admin-permissions` | `key`       | 4       | `admin:permissions.read`                    |
| Auditoría | `/admin/audit`       | `admin-audit`       | `file-text` | 5       | `admin:audit.read`                          |
| Ajustes   | `/admin/settings`    | `admin-settings`    | `settings`  | 6       | `['admin:settings.read']` (array, ver nota) |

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

Nota: el ítem de Ajustes usa `permission: ['admin:settings.read']` (array), mientras el resto usa cadenas. Ver
[implementacion.md](./implementacion.md#bugs-y-observaciones).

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
    (`DELETE /users/:id/identities/:identityId`), solo `users.write`. Vacío: "Sin identidades vinculadas".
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
- **Pestaña Matriz:** filas de roles × columnas de permisos agrupadas por módulo. Cada celda alterna el permiso del rol
  y guarda el conjunto completo (`PUT /roles/:id/permissions`). Mientras una mutación está pendiente, todas las celdas
  quedan deshabilitadas.
- **Endpoints:** `GET /roles`; `POST /roles`; `PATCH /roles/:id`; `DELETE /roles/:id`; `PUT /roles/:id/permissions`;
  `GET /permissions` (para la matriz).
- **Estados:**
  - Error de roles: `ErrorState` con reintento.
  - Matriz sin roles o sin permisos: "Necesitás al menos un rol y un permiso para usar la matriz."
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

## Auditoría (`audit`)

- **Ruta:** `/admin/audit` (relativa `audit`).
- **Permiso:** `admin:audit.read`.
- **Muestra:** tabla de eventos paginada de 20 en 20. Al seleccionar una fila se abre un diálogo con el detalle del
  evento.
- **Filtros** (se aplican al enviar el formulario): actor, módulo, acción, resultado (todos, éxito, fallo), desde y hasta
  (fecha y hora local, convertidas a ISO).
- **Exportar CSV:** enlace que navega directamente a `GET /audit-events/export.csv` con los mismos filtros. La cookie de
  sesión viaja sola; no hay llamada `fetch`.
- **Endpoints:** `GET /audit-events?actor=&module=&action=&outcome=&from=&to=&limit=20&cursor=` (`listAuditEvents`);
  `GET /audit-events/export.csv` (`auditExportUrl`, no es una llamada del cliente).
- **Estados:** carga; vacío "No hay eventos para este filtro"; error "No pudimos cargar los datos.".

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
