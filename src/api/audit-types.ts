/**
 * Tipos del contrato HTTP de auditoría de admin-bff (`/api/admin/v1/audit/*`, spec §9 y §9.1).
 * Reflejan ese contrato (no los de `@konnectere/contracts`, que se alinearán por separado en platform).
 */

export interface AuditSourceInfo {
  /** `konnectere`, `guardian` o el id de un servicio. */
  id: string;
  kind: 'internal' | 'external';
  status: 'up' | 'down' | 'disabled';
  lastSeenAt?: string;
  capabilities: ('events' | 'data' | 'verify')[];
}

export type AuditEventOutcome = 'success' | 'failure' | 'denied';

export interface AuditEvent {
  id: string;
  source: string;
  seq: number;
  at: string;
  code: string;
  name: string;
  description: string;
  outcome: AuditEventOutcome;
  actor: { id: string; provider?: string; display?: string };
  module: string;
  resource: { type: string; id?: string };
  traceId?: string;
  ip?: string;
  userAgent?: string;
  detail?: Record<string, unknown>;
  hash?: string;
  dataChangesCount: number;
}

export type DataOperation = 'insert' | 'update' | 'delete';
export type FieldDiffKind = 'added' | 'removed' | 'changed' | 'redacted';

/**
 * `redacted` nunca trae `before`/`after`; `added` no trae `before`; `removed` no trae `after`.
 * Un `null` presente es un valor real.
 */
export interface FieldDiff {
  field: string;
  before?: unknown;
  after?: unknown;
  kind: FieldDiffKind;
}

export interface DataChange {
  id: string;
  source: string;
  module: string;
  table: string;
  recordId: string;
  operation: DataOperation;
  version: number;
  at: string;
  actor: string;
  reason?: string;
  traceId?: string;
  changedColumns: string[];
  fields: FieldDiff[];
  checksum?: string;
}

export interface RecordHistory {
  record: {
    source: string;
    module: string;
    table: string;
    recordId: string;
    currentVersion: number;
    createdAt: string;
    createdBy: string;
    lastChangedAt: string;
    lastChangedBy: string;
    deleted: boolean;
  };
  summary: {
    changes: number;
    fieldsTouched: number;
    additions: number;
    deletions: number;
    contributors: { actor: string; count: number }[];
  };
  /** Más reciente primero. */
  items: DataChange[];
  nextCursor: string | null;
}

export interface RecordComparison {
  from: number;
  to: number;
  fields: FieldDiff[];
}

export interface AuditEventDetail extends AuditEvent {
  /** Lista completa (tope 200) de los cambios de su traza; vacía sin `admin:data-audit.read`. */
  dataChanges?: DataChange[];
  /** `true` si la traza tiene más cambios que el tope. */
  dataChangesTruncated?: boolean;
}

export interface AuditTrace {
  traceId: string;
  events: AuditEvent[];
  dataChanges: DataChange[];
  logsUrl?: string;
}

export type VerifyScope = 'events' | 'data' | 'all';

export interface VerifyResult {
  source: string;
  /** La respuesta siempre desglosa `all` en `events` y `data`. */
  scope: Exclude<VerifyScope, 'all'>;
  ok: boolean;
  checked: number;
  brokenAt?: { seq: number; code: string };
  verifiedAt: string;
  /** `unavailable`: la fuente no respondió (`ok:false`, no es una cadena rota). */
  error?: 'unavailable';
}

export interface AuditConfig {
  logsUrlTemplate?: string;
  guardian: { enabled: boolean; url?: string };
}

export interface AuditEventsQuery {
  source?: string | undefined;
  code?: string | undefined;
  module?: string | undefined;
  actor?: string | undefined;
  outcome?: AuditEventOutcome | undefined;
  resourceType?: string | undefined;
  resourceId?: string | undefined;
  traceId?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  q?: string | undefined;
  lang?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}

export interface DataChangesQuery {
  source?: string | undefined;
  module?: string | undefined;
  table?: string | undefined;
  recordId?: string | undefined;
  actor?: string | undefined;
  operation?: DataOperation | undefined;
  traceId?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
}

/** Identifica un registro auditado: fuente, tabla e id. */
export interface RecordRef {
  source: string;
  table: string;
  recordId: string;
}
