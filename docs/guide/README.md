# Guía de konnectere-admin-web

Guía técnica del micro frontend de administración (`@konnectere/konnectere-admin-web`, consumido por el shell como
`@konnectere/admin-web`). Todo lo descrito sale del código de `src/`, `dev/`, `vite*.config.ts` y los tests de este
repositorio.

## Índice

| Documento                                | Contenido                                                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [pantallas.md](./pantallas.md)           | Cada ruta del módulo: permiso, qué muestra, acciones, endpoints del BFF y estados. Incluye navegación.               |
| [configuracion.md](./configuracion.md)   | Claves de configuración en runtime, variables de build y de desarrollo, con default y ejemplo.                       |
| [i18n.md](./i18n.md)                     | Textos en el namespace `admin` (es/en), `useAdminT`, fechas con `useI18n`, overrides, cómo agregar claves e idiomas. |
| [implementacion.md](./implementacion.md) | Cómo correr el módulo en dev, integrarlo al shell (build-time y Module Federation) y crear un módulo nuevo.          |

## Resumen en una pantalla

- **Manifest:** `adminModule` (`id: admin`, `basePath: /admin`), exportado como default y con nombre desde `src/index.ts`.
- **Rutas privadas:** `dashboard`, `users`, `users/:id`, `roles`, `permissions`, `audit`, `audit/changes`, `audit/records/:source/:table/:recordId`, `audit/integrity`, `settings`. Cada una va envuelta en
  `RequireAuth` + `RequirePermission` (`src/module.tsx`).
- **Permisos:** doce cadenas `admin:<recurso>.<accion>` declaradas en el manifest (ver [pantallas.md](./pantallas.md#permisos)).
- **BFF:** `konnectere-admin-bff`, prefijo `/api/admin/v1`. Todas las llamadas salen de `src/api/admin-client.ts`.
- **Sin `window.__KNX_ENV__` propio:** la configuración runtime la provee el host (el shell) por `init(ctx)`. Ver
  [configuracion.md](./configuracion.md).
- **Tests:** Vitest + MSW (`src/test/bff.ts` reproduce el contrato del BFF). Este repo no tiene suite Playwright;
  la cobertura de flujos está en los `*.test.tsx` de `src/pages/` y el recorrido de auditoría con router real + MSW en
  `src/e2e/audit-flow.test.tsx` (`src/test/audit-bff.ts` simula `/audit/*`).

## Documentación relacionada

- [README del repositorio](../../README.md): manifest, instalación, release y scripts.
- [ARCHITECTURE.md](../../ARCHITECTURE.md) y [AGENTS.md](../../AGENTS.md) de este repo.
- Shell (arranque, `__KNX_ENV__`, resolución de módulos y Module Federation):
  [ARCHITECTURE.md del shell](https://github.com/konnectere/konnectere-shell/blob/develop/ARCHITECTURE.md).
- Guía maestra del ecosistema: `konnectere-platform/docs/guia/guia-implementacion.md`.
