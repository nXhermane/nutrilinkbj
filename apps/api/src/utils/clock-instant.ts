import { Clock } from '../providers/clock/clock.interface';

export function clockInstant(clock: Clock): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(clock.now().getTime());
}

export const isBefore = (a: Temporal.Instant, b: Temporal.Instant) =>
  Temporal.Instant.compare(a, b) < 0;
