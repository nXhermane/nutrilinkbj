import type { PlanStatus } from '@nutrilink/database/enums';

import { PLAN_STATUS_META } from '~/lib/ui-meta';

import { StatusBadge } from '../../components/status-badge';

export function PlanStatusBadge({
  status,
  className,
  dot,
}: {
  status: PlanStatus;
  className?: string;
  dot?: boolean;
}) {
  const { label, tone, hint } = PLAN_STATUS_META[status];
  return (
    <StatusBadge
      label={label}
      tone={tone}
      hint={hint}
      className={className}
      dot={dot}
    />
  );
}
