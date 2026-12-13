import { useI18n } from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { AuditConfig, AuditSourceInfo } from '../api/audit-types';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';

/** Fuentes de auditoría activas (`status` distinto de `disabled`): sólo esas existen para la UI. */
export function useAuditSources(): {
  sources: AuditSourceInfo[];
  isPending: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const query = useQuery({
    queryKey: keys.auditSources,
    queryFn: () => getAdminClient().auditSources(),
    staleTime: 30_000,
  });
  const sources = useMemo(
    () => (query.data ?? []).filter((s) => s.status !== 'disabled'),
    [query.data],
  );
  return {
    sources,
    isPending: query.isPending,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

/** Configuración de auditoría (`logsUrlTemplate`, guardian); si falla, se asume sin link a logs. */
export function useAuditConfig(): AuditConfig | undefined {
  return useQuery({
    queryKey: keys.auditConfig,
    queryFn: () => getAdminClient().auditConfig(),
    staleTime: 60_000,
  }).data;
}

/** Idioma de los textos del catálogo (`?lang=`): `es` o `en` según el idioma activo. */
export function useAuditLang(): 'es' | 'en' {
  const { locale } = useI18n();
  return locale.toLowerCase().startsWith('en') ? 'en' : 'es';
}
