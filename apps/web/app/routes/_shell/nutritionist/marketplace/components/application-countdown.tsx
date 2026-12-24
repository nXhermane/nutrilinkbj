import { currentTime } from '@legendapp/state/helpers/time';
import { useValue } from '@legendapp/state/react';

import { formatCountdown, formatDate } from '~/lib/format';

export function ApplicationCountdown({ targetIso }: { targetIso: string }) {
  const now = useValue(() => currentTime.get().getTime());

  return (
    <time
      dateTime={targetIso}
      aria-label={`Clôture des candidatures le ${formatDate(targetIso)}`}
      className="font-mono text-sm font-semibold tabular-nums"
    >
      {formatCountdown(targetIso, now)}
    </time>
  );
}
