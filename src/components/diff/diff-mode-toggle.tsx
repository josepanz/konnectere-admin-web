import { Button } from '@konnectere/ui';
import { useAdminT } from '../../i18n/use-admin-t';

export type DiffMode = 'unified' | 'split';

/** Alterna entre diff unificado y lado a lado (botones con `aria-pressed`). */
export function DiffModeToggle({
  value,
  onChange,
}: {
  value: DiffMode;
  onChange: (mode: DiffMode) => void;
}) {
  const t = useAdminT();
  return (
    <div role="group" aria-label={t('diff.view')} className="inline-flex gap-1">
      {(['unified', 'split'] as const).map((mode) => (
        <Button
          key={mode}
          type="button"
          size="sm"
          variant={value === mode ? 'default' : 'outline'}
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
        >
          {t(`diff.${mode}`)}
        </Button>
      ))}
    </div>
  );
}
