import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { cn } from '@nutrilink/ui/lib/utils';
import { CircleAlert } from 'lucide-react';
import { motion } from 'motion/react';

import {
  MISSION_STATUS_META,
  MISSION_STEPPER_TERMINAL_LABELS,
  PRIVATE_MISSION_STEPS,
  PUBLIC_MISSION_STEPS,
  type MissionStep,
} from '~/lib/ui-meta';

import { MiniStepper } from '../../components/mini-stepper';

function stepsFor(type?: MissionType): MissionStep[] {
  return type === MissionType.PRIVATE
    ? PRIVATE_MISSION_STEPS
    : PUBLIC_MISSION_STEPS;
}

function stepIndex(status: MissionStatus, steps: MissionStep[]): number {
  const index = steps.findIndex((step) => step.status === status);
  if (index >= 0) return index;
  if (status === MissionStatus.PICKED_UP) return steps.length - 1;
  return 1;
}

export function StateTimeline({
  status,
  type,
}: {
  status: MissionStatus;
  type?: MissionType;
}) {
  if (status === MissionStatus.IN_DISPUTE) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-50/70 px-3 py-2.5 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200"
      >
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        <span>
          {MISSION_STATUS_META[status].label} · le suivi reprendra après
          résolution.
        </span>
      </div>
    );
  }

  const terminal = MISSION_STEPPER_TERMINAL_LABELS[status];

  if (terminal) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
        <span className="size-2 rounded-full bg-stone-400" aria-hidden />
        Mission {terminal.toLowerCase()} · historique conservé.
      </div>
    );
  }

  const steps = stepsFor(type);
  const currentIndex = stepIndex(status, steps);
  const nextStep = steps[currentIndex + 1];

  return (
    <>
      <div
        className="space-y-3 rounded-lg border bg-muted/25 p-3 lg:hidden"
        role="status"
        aria-label={`Progression : étape ${currentIndex + 1} sur ${steps.length}`}
      >
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium">Progression</span>
          <span className="tabular-nums text-muted-foreground">
            Étape {currentIndex + 1}/{steps.length}
          </span>
        </div>
        <MiniStepper
          status={status}
          type={type}
          className="w-full justify-between"
        />
        <p className="text-sm leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">
            {steps[currentIndex]?.label}
          </span>
          {nextStep
            ? ` · Prochaine étape : ${nextStep.label}`
            : ' · Dernière étape'}
        </p>
      </div>

      <ol
        className="relative hidden flex-col gap-0 lg:flex"
        aria-label="Progression de la mission"
      >
        {steps.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;

          return (
            <motion.li
              key={step.status}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.06, duration: 0.25 }}
              className="relative flex gap-3 pb-5 last:pb-0"
            >
              {index < steps.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-[9px] top-5 h-[calc(100%-14px)] w-0.5 rounded-full',
                    done ? 'bg-emerald-500' : 'bg-border',
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  'relative z-10 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                  done && 'border-emerald-500 bg-emerald-500',
                  active && 'border-emerald-600',
                  !done && !active && 'border-border bg-background',
                )}
              >
                {done && (
                  <svg viewBox="0 0 10 8" className="size-2.5 fill-white">
                    <path
                      d="M0.5 4L3.5 7L9.5 1"
                      stroke="white"
                      strokeWidth="2"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
                {active && (
                  <motion.span
                    className="size-2 rounded-full bg-emerald-600"
                    animate={{ scale: [1, 1.35, 1] }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.6,
                      ease: 'easeInOut',
                    }}
                  />
                )}
              </span>
              <span
                className={cn(
                  'text-sm leading-5',
                  active
                    ? 'font-semibold text-foreground'
                    : done
                      ? 'text-foreground/80'
                      : 'text-muted-foreground',
                )}
              >
                {step.label}
                {active && <span className="sr-only"> (étape actuelle)</span>}
              </span>
            </motion.li>
          );
        })}
      </ol>
    </>
  );
}
