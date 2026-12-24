import { Button } from '@nutrilink/ui/components/button';
import { Input } from '@nutrilink/ui/components/input';
import { cn } from '@nutrilink/ui/lib/utils';
import { CalendarRange } from 'lucide-react';

import { formatDay } from '~/lib/format';

import {
  MIN_DATE,
  todayIso,
  type PeriodPreset,
} from '../hooks/use-period-preset';

const PRESETS: { value: Exclude<PeriodPreset, 'custom'>; label: string }[] = [
  { value: '7d', label: '7 jours' },
  { value: '30d', label: '30 jours' },
  { value: '90d', label: '3 mois' },
];

type Props = {
  preset: PeriodPreset;
  customEnd: string;
  customStart: string;
  dayCount: number;
  setCustomEnd: React.Dispatch<React.SetStateAction<string>>;
  setCustomStart: React.Dispatch<React.SetStateAction<string>>;
  setPreset: React.Dispatch<React.SetStateAction<PeriodPreset>>;
  pickCustom: () => void;
  range: { start: string; end: string };
};

export function PeriodPreset({
  customEnd,
  customStart,
  dayCount,
  setCustomEnd,
  setCustomStart,
  setPreset,
  preset,
  pickCustom,
  range,
}: Props) {
  const periodLabel = `${formatDay(range.start)} – ${formatDay(range.end)}`;
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div
        className="flex items-center gap-1"
        role="group"
        aria-label="Période d'analyse"
      >
        <span className="mr-1 hidden items-center gap-1.5 text-xs font-medium text-muted-foreground sm:flex">
          <CalendarRange className="size-3.5" aria-hidden />
          Période
        </span>
        {PRESETS.map((p) => (
          <Button
            key={p.value}
            type="button"
            variant={preset === p.value ? 'default' : 'ghost'}
            onClick={() => setPreset(p.value)}
            aria-pressed={preset === p.value}
            className={cn(
              'h-9 rounded-lg px-3 text-xs font-medium transition-colors',
            )}
          >
            {p.label}
          </Button>
        ))}
        <Button
          type="button"
          onClick={pickCustom}
          variant={preset === 'custom' ? 'default' : 'ghost'}
          aria-pressed={preset === 'custom'}
          className={cn(
            'h-9 rounded-lg px-3 text-xs font-medium transition-colors',
          )}
        >
          Personnalisé
        </Button>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Input
            type="date"
            value={customStart}
            min={MIN_DATE}
            max={todayIso}
            onChange={(e) => setCustomStart(e.target.value || MIN_DATE)}
            className="h-9 w-[9.5rem] text-xs"
            aria-label="Début de la période"
          />
          <span className="text-xs text-muted-foreground" aria-hidden>
            →
          </span>
          <Input
            type="date"
            value={customEnd}
            min={customStart}
            max={todayIso}
            onChange={(e) => setCustomEnd(e.target.value || todayIso)}
            className="h-9 w-[9.5rem] text-xs"
            aria-label="Fin de la période"
          />
        </div>
      )}
      <p className="text-xs text-muted-foreground sm:ml-auto sm:pl-4">
        Données des{' '}
        <span className="font-medium text-foreground">{dayCount}</span> derniers
        jours · {periodLabel}
      </p>
    </div>
  );
}
