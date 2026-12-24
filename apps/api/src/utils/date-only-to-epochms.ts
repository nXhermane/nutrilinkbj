import { ValidationError } from '../lib/errors';

export function dateOnlyToEpochMs(value: string): number {
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const epochMs = Date.UTC(year, month - 1, day);
  const parsed = new Date(epochMs);

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new ValidationError('Date invalide', { value });
  }

  return epochMs;
}
