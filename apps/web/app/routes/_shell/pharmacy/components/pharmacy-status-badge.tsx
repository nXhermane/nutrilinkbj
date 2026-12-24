import type { PaymentStatus } from '@nutrilink/database/enums';

import { PAYMENT_STATUSES_LABELS } from '~/lib/ui-meta';

import { StatusBadge } from '../../components/status-badge';

export function PaymentStatusBadge({
  status,
  className,
}: {
  status: PaymentStatus;
  className?: string;
}) {
  const { label, tone, hint } = PAYMENT_STATUSES_LABELS[status];
  return (
    <StatusBadge label={label} tone={tone} hint={hint} className={className} />
  );
}
