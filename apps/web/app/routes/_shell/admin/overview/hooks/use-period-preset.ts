import { useMemo, useState } from 'react';

const DAY = 86_400_000;

const RANGE_MAX_DAYS = 90;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const todayIso = isoDay(new Date());
export const MIN_DATE = isoDay(
  new Date(Date.now() - (RANGE_MAX_DAYS - 1) * DAY),
);

export type PeriodPreset = '7d' | '30d' | '90d' | 'custom';

function shiftIso(iso: string, days: number): string {
  return isoDay(new Date(new Date(iso + 'T00:00:00Z').getTime() + days * DAY));
}

export function usePeriodPreset(defaultPreset: PeriodPreset = '30d') {
  const [preset, setPreset] = useState<PeriodPreset>(defaultPreset);
  const [customStart, setCustomStart] = useState(shiftIso(todayIso, -29));
  const [customEnd, setCustomEnd] = useState(todayIso);

  const range = useMemo(() => {
    if (preset === 'custom') {
      const start =
        customStart < MIN_DATE
          ? MIN_DATE
          : customStart > todayIso
            ? todayIso
            : customStart;
      const rawEnd =
        customEnd < start ? start : customEnd > todayIso ? todayIso : customEnd;
      return { start, end: rawEnd };
    }
    const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
    return { start: shiftIso(todayIso, -(days - 1)), end: todayIso };
  }, [preset, customStart, customEnd]);

  const dayCount = useMemo(() => {
    const startMs = new Date(`${range.start}T00:00:00Z`).getTime();
    const endMs = new Date(`${range.end}T00:00:00Z`).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;
    return Math.round((endMs - startMs) / DAY) + 1;
  }, [range]);

  const inRange = (iso: string | null | undefined) =>
    !!iso && iso >= range.start && iso <= range.end;

  const pickCustom = () => {
    setPreset('custom');
    setCustomStart(range.start);
    setCustomEnd(range.end);
  };

  return {
    setPreset,
    setCustomEnd,
    setCustomStart,
    customEnd,
    customStart,
    dayCount,
    inRange,
    pickCustom,
    preset,
    range,
  };
}
