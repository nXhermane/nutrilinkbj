import { cn } from '@nutrilink/ui/lib/utils';

import { formatRelative, toDate } from '~/lib/format';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

export type DeadlineUrgency = 'overdue' | 'critical' | 'soon' | 'far';

const CRITICAL_MS = 24 * 3_600_000;
const SOON_MS = 3 * 86_400_000;

export function deadlineUrgency(
  iso: string | null | undefined,
  now: number = Date.now(),
): DeadlineUrgency {
  if (!iso) return 'far';
  const date = toDate(iso);
  if (!date) return 'far';
  const diff = new Date(iso).getTime() - now;
  if (diff <= 0) return 'overdue';
  if (diff < CRITICAL_MS) return 'critical';
  if (diff < SOON_MS) return 'soon';
  return 'far';
}

export function DeadlineBadge({
  iso,
  label = 'Échéance',
  muted = false,
  className,
}: {
  iso: string | null | undefined;
  label?: string;
  muted?: boolean;
  className?: string;
}) {
  const urgency = deadlineUrgency(iso);

  if (!iso || muted || urgency === 'far') {
    return (
      <span className={cn('text-xs text-muted-foreground', className)}>
        {label} : {formatRelative(iso)}
      </span>
    );
  }

  if (urgency === 'overdue') {
    return (
      <StatusBadge
        tone="danger"
        label={`${label} : dépassée (${formatRelative(iso)})`}
        hint="Échéance dépassée : la livraison est à risque, à traiter en priorité."
        className={className}
      />
    );
  }

  if (urgency === 'critical') {
    return (
      <StatusBadge
        tone="danger"
        label={`${label} : ${formatRelative(iso)}`}
        hint="Moins de 24 h avant l'échéance."
        className={className}
      />
    );
  }

  return (
    <StatusBadge
      tone="warning"
      label={`${label} : ${formatRelative(iso)}`}
      hint="Moins de 3 jours avant l'échéance."
      className={className}
    />
  );
}
