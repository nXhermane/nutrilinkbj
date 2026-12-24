export const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

export function utcDays(startMs: number, endMs: number): string[] {
  const days: string[] = [];
  for (let ms = startMs; ms <= endMs; ms += MS_PAR_JOUR) {
    days.push(new Date(ms).toISOString().slice(0, 10));
  }
  return days;
}
