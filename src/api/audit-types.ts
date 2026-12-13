/**
 * Tipos del contrato HTTP de auditoría de admin-bff (`/api/admin/v1/audit/*`).
 *
 * TODO: reemplazar por los tipos publicados en `@konnectere/contracts` (AuditEvent, DataChange, FieldDiff,
 * RecordHistory, VerifyResult, AuditSource) cuando esa versión esté disponible. Los nombres coinciden a propósito.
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

export interface FieldDiff {
  field: string;
  before: unknown;
  after: unknown;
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
  /** Sólo si la sesión tiene `admin:data-audit.read`. */
  dataChanges?: DataChange[];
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
  scope: VerifyScope;
  ok: boolean;
  checked: number;
  brokenAt?: { seq: number; code: string };
  verifiedAt: string;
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
