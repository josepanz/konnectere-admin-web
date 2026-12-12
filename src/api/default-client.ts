import type { HttpClient } from '@konnectere/contracts';
import { createAdminClient, type AdminClient } from './admin-client';

let moduleHttp: HttpClient | undefined;
let cached: AdminClient | undefined;

/** Guarda el `http` del `ModuleContext` (lo llama `init(ctx)` del manifest). */
export function setModuleHttp(http: HttpClient | undefined): void {
  moduleHttp = http;
  cached = undefined;
}

/** Cliente por defecto: usa el `http` del módulo si `init` ya corrió; si no, `/api/admin/v1`. */
export function getAdminClient(): AdminClient {
  cached ??= createAdminClient(moduleHttp ? { http: moduleHttp } : {});
  return cached;
}
