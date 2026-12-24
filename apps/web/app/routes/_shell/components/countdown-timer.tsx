import { cn } from '@nutrilink/ui/lib/utils';
import { useEffect, useState } from 'react';

import { formatCountdown } from '~/lib/format';

export function CountdownTimer({
  targetIso,
  className,
  prefix,
}: {
  targetIso: string;
  className?: string;
  prefix?: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = new Date(targetIso).getTime() - now;
  const urgent = remaining < 60 * 60 * 1000;
  const expired = remaining <= 0;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums',
        expired
          ? 'text-muted-foreground'
          : urgent
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-emerald-700 dark:text-emerald-400',
        className,
      )}
      role="timer"
      aria-label={
        expired
          ? 'Délai expiré'
          : `Temps restant : ${formatCountdown(targetIso, now)}`
      }
    >
      {expired
        ? 'Clôturé'
        : `${prefix ?? ''}${formatCountdown(targetIso, now)}`}
    </span>
  );
}
