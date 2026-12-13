import { Avatar, AvatarFallback, Badge, getInitials } from '@konnectere/ui';
import { useI18n } from '@konnectere/ui';
import { NavLink } from 'react-router';
import { usePermission } from '@konnectere/auth-web';
import type { AuditEventOutcome, AuditSourceInfo } from '../api/audit-types';
import { useAdminT } from '../i18n/use-admin-t';
import { useFormatDateTime } from '../hooks/use-format-date-time';
import { formatRelative } from '../lib/relative-time';
import { adminPaths } from '../lib/paths';

const OUTCOME_VARIANT = { success: 'success', failure: 'destructive', denied: 'warning' } as const;

export function OutcomeBadge({ outcome }: { outcome: AuditEventOutcome }) {
  const t = useAdminT();
  return <Badge variant={OUTCOME_VARIANT[outcome]}>{t(`audit.outcome.${outcome}`)}</Badge>;
}

export function SourceBadge({ source }: { source: string }) {
  return <Badge variant="outline">{source}</Badge>;
}

/** Fecha relativa con la absoluta en `title`/texto accesible. */
export function RelativeDate({ iso }: { iso: string }) {
  const { locale } = useI18n();
  const formatDt = useFormatDateTime();
  return (
    <time dateTime={iso} title={formatDt(iso)} className="whitespace-nowrap">
      {formatRelative(iso, locale)}
      <span className="block text-xs text-muted-foreground">{formatDt(iso)}</span>
    </time>
  );
}

export function ActorAvatar({ name }: { name: string }) {
  return (
    <Avatar className="size-6" aria-hidden="true">
      <AvatarFallback className="text-[10px]">{getInitials(name) || '?'}</AvatarFallback>
    </Avatar>
  );
}

/** Aviso cuando alguna fuente activa no responde (`down`). */
export function SourcesDownNotice({ sources }: { sources: AuditSourceInfo[] }) {
  const t = useAdminT();
  const down = sources.filter((s) => s.status === 'down');
  if (down.length === 0) return null;
  return (
    <p
      role="status"
      className="rounded-md border border-yellow-500/50 bg-yellow-500/10 px-3 py-2 text-sm"
    >
      {t('audit.sourcesDown', { sources: down.map((s) => s.id).join(', ') })}
    </p>
  );
}

/** Navegación entre las pantallas de auditoría según los permisos de la sesión. */
export function AuditNav() {
  const t = useAdminT();
  const canData = usePermission('admin:data-audit.read');
  const canVerify = usePermission('admin:audit.verify');
  const items = [
    { to: adminPaths.audit, label: t('nav.audit'), show: true, end: true },
    { to: adminPaths.auditChanges, label: t('nav.auditChanges'), show: canData, end: false },
    { to: adminPaths.auditIntegrity, label: t('nav.auditIntegrity'), show: canVerify, end: false },
  ].filter((i) => i.show);
  return (
    <nav aria-label={t('audit.navLabel')} className="flex gap-1 border-b">
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end={i.end}
          className={({ isActive }) =>
            `border-b-2 px-3 py-2 text-sm ${isActive ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`
          }
        >
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}
