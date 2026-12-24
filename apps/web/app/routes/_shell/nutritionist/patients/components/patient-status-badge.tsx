import type { PatientStatus } from '@nutrilink/database/enums';
import { cn } from '@nutrilink/ui/lib/utils';

import { PATIENT_STATUS_META } from '~/lib/ui-meta';

import { StatusBadge } from '../../../components/status-badge';

export function PatientStatusBadge({
  status,
  className,
}: {
  status: PatientStatus;
  className?: string;
}) {
  const { label, tone } = PATIENT_STATUS_META[status];
  return <StatusBadge label={label} tone={tone} className={cn(className)} />;
}
