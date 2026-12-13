import type { HttpClient } from '@konnectere/contracts';
import type {
  AuditConfig,
  AuditEvent,
  AuditEventDetail,
  AuditEventsQuery,
  AuditSourceInfo,
  AuditTrace,
  DataChange,
  DataChangesQuery,
  RecordComparison,
  RecordHistory,
  RecordRef,
  VerifyResult,
  VerifyScope,
} from './audit-types';
import type { Page } from './types';

const enc = encodeURIComponent;

/** Quita las barras finales sin regex (evita backtracking superlineal). */
export function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end -= 1;
  return value.slice(0, end);
}

/** Endpoints de auditoría de admin-bff (`/audit/*`). */
export interface AuditApi {
  auditSources(): Promise<AuditSourceInfo[]>;
  auditConfig(): Promise<AuditConfig>;
  listAuditEvents(query?: AuditEventsQuery): Promise<Page<AuditEvent>>;
  getAuditEvent(source: string, id: string, lang?: string): Promise<AuditEventDetail>;
  listDataChanges(query?: DataChangesQuery): Promise<Page<DataChange>>;
  recordHistory(
    ref: RecordRef,
    query?: { cursor?: string; limit?: number },
  ): Promise<RecordHistory>;
  compareRecord(ref: RecordRef, from: number, to: number): Promise<RecordComparison>;
  auditTrace(traceId: string, lang?: string): Promise<AuditTrace>;
  verifyAudit(body: { source?: string; scope: VerifyScope }): Promise<VerifyResult[]>;
  /** URL de descarga del CSV (navegación directa: la cookie de sesión viaja sola). */
  auditExportUrl(query?: Omit<AuditEventsQuery, 'limit' | 'cursor'>): string;
}

const recordPath = (ref: RecordRef) =>
  `/audit/records/${enc(ref.source)}/${enc(ref.table)}/${enc(ref.recordId)}`;

export function createAuditApi(http: HttpClient): AuditApi {
  return {
    auditSources: () => http.get('/audit/sources'),
    auditConfig: () => http.get('/audit/config'),
    listAuditEvents: (query) => http.get('/audit/events', { query: { ...query } }),
    getAuditEvent: (source, id, lang) =>
      http.get(`/audit/events/${enc(source)}/${enc(id)}`, { query: { ...(lang ? { lang } : {}) } }),
    listDataChanges: (query) => http.get('/audit/data-changes', { query: { ...query } }),
    recordHistory: (ref, query) => http.get(`${recordPath(ref)}/history`, { query: { ...query } }),
    compareRecord: (ref, from, to) =>
      http.get(`${recordPath(ref)}/compare`, { query: { from, to } }),
    auditTrace: (traceId, lang) =>
      http.get(`/audit/traces/${enc(traceId)}`, { query: { ...(lang ? { lang } : {}) } }),
    verifyAudit: (body) => http.post('/audit/verify', body),
    auditExportUrl(query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query ?? {})) {
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      const qs = params.toString();
      const base = trimTrailingSlashes(http.baseUrl);
      return qs ? `${base}/audit/events/export?${qs}` : `${base}/audit/events/export`;
    },
  };
}
