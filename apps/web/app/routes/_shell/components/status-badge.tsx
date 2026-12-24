import type { AccountSummary } from '@nutrilink/api/schemas';
import {
  MissionStatus,
  PharmacyStatus,
  UserRole,
  type UserStatus,
} from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@nutrilink/ui/components/tooltip';
import { cn } from '@nutrilink/ui/lib/utils';

import {
  type BadgeTone,
  MISSION_STATUS_META,
  NUTRITIONIST_APPROVAL_BADGES,
  NutritionistApprovalState,
  PHARMACY_STATUS_META,
  USER_STATUS_META,
} from '~/lib/ui-meta';

const TONES: Record<BadgeTone, string> = {
  neutral:
    'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
  info: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  positive:
    'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  warning:
    'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900',
  danger:
    'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  muted: 'bg-transparent text-muted-foreground border-border',
  emerald:
    'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-700 dark:border-emerald-700',
};

export function StatusBadge({
  label,
  tone,
  hint,
  dot = true,
  className,
}: {
  label: string;
  tone: BadgeTone;
  hint?: string;
  dot?: boolean;
  className?: string;
}) {
  const badge = (
    <Badge
      variant="outline"
      className={cn('gap-1.5 font-medium', TONES[tone], className)}
    >
      {dot && (
        <span
          className="size-1.5 rounded-full bg-current opacity-70"
          aria-hidden
        />
      )}
      {label}
    </Badge>
  );
  if (!hint) return badge;

  return (
    <Tooltip>
      <TooltipTrigger delay={300} render={badge}>
        {badge}
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{hint}</TooltipContent>
    </Tooltip>
  );
}

export function UserStatusBadge({
  status,
  className,
}: {
  status: UserStatus;
  className?: string;
}) {
  const { label, tone, hint } = USER_STATUS_META[status];
  return (
    <StatusBadge label={label} tone={tone} hint={hint} className={className} />
  );
}

export function VerifiedBadge({
  role,
  verified,
  className,
}: {
  role: AccountSummary['role'];
  verified: boolean;
  className?: string;
}) {
  if (role === UserRole.ADMIN) {
    return <span className={cn('text-muted-foreground', className)}>·</span>;
  }
  return verified ? (
    <StatusBadge
      label="✓ Vérifié"
      tone="positive"
      dot={false}
      className={className}
    />
  ) : (
    <StatusBadge
      label="En attente"
      tone="info"
      dot={false}
      className={className}
    />
  );
}

export function AvailabilityBadge({
  available,
  className,
}: {
  available: boolean;
  className?: string;
}) {
  return (
    <StatusBadge
      label={available ? 'Disponible' : 'Indisponible'}
      tone={available ? 'positive' : 'muted'}
      className={className}
    />
  );
}

export function ApprovalBadge({
  state,
  className,
}: {
  state: NutritionistApprovalState;
  className?: string;
}) {
  const { label, tone } = NUTRITIONIST_APPROVAL_BADGES[state];
  return <StatusBadge label={label} tone={tone} className={className} />;
}

export function PharmacyStatusBadge({
  status,
  className,
}: {
  status: PharmacyStatus;
  className?: string;
}) {
  const { label, tone, hint } = PHARMACY_STATUS_META[status];
  return (
    <StatusBadge label={label} tone={tone} hint={hint} className={className} />
  );
}

export function MissionStatusBadge({
  status,
  className,
}: {
  status: MissionStatus;
  className?: string;
}) {
  const { label, tone, hint } = MISSION_STATUS_META[status];
  return (
    <StatusBadge label={label} tone={tone} hint={hint} className={className} />
  );
}
