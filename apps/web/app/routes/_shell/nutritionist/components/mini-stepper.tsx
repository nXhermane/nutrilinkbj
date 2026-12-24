import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { cn } from '@nutrilink/ui/lib/utils';
import { CircleAlert } from 'lucide-react';

import {
  MISSION_STATUS_META,
  MISSION_STEPPER_TERMINAL_LABELS,
  PRIVATE_MISSION_STEPS,
  PUBLIC_MISSION_STEPS,
  type MissionStep,
} from '~/lib/ui-meta';

function stepsFor(type?: MissionType): MissionStep[] {
  return type === MissionType.PRIVATE
    ? PRIVATE_MISSION_STEPS
    : PUBLIC_MISSION_STEPS;
}

export function MiniStepper({
  status,
  type,
  className,
  showTerminal = true,
}: {
  status: MissionStatus;
  type?: MissionType;
  className?: string;
  showTerminal?: boolean;
}) {
  if (status === MissionStatus.IN_DISPUTE) {
    return (
      <div
        role="status"
        className={cn(
          'flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300',
          className,
        )}
      >
        <CircleAlert className="size-3.5" aria-hidden />
        {MISSION_STATUS_META[MissionStatus.IN_DISPUTE].label}
      </div>
    );
  }

  const terminal = MISSION_STEPPER_TERMINAL_LABELS[status];
  if (terminal && showTerminal) {
    return (
      <div
        className={cn(
          'flex items-center gap-1 text-xs text-muted-foreground',
          className,
        )}
      >
        <span className="size-1.5 rounded-full bg-stone-400" />
        {terminal}
      </div>
    );
  }

  const steps = stepsFor(type);
  const currentIndex = steps.findIndex((step) => step.status === status);
  const visibleIndex = Math.max(0, currentIndex);
  const currentStep = steps[visibleIndex];

  return (
    <div
      role="img"
      aria-label={`Étape ${visibleIndex + 1} sur ${steps.length} : ${currentStep.label}`}
      className={cn('flex items-center gap-1', className)}
    >
      {steps.map((step, index) => (
        <span
          key={step.status}
          className={cn(
            'h-1.5 rounded-full transition-all duration-300',
            index < visibleIndex
              ? 'w-3 bg-emerald-500'
              : index === visibleIndex
                ? 'w-5 bg-emerald-600'
                : 'w-3 bg-border',
          )}
        />
      ))}
    </div>
  );
}
