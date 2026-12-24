import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { cn } from '@nutrilink/ui/lib/utils';
import { RotateCcw, X } from 'lucide-react';

export interface FilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

export function FilterStatusBar({
  shown,
  total,
  label,
  chips,
  onReset,
  counterClassName,
  className,
}: {
  shown: number;
  total: number;
  label: string;
  chips: FilterChip[];
  onReset: () => void;
  counterClassName?: string;
  className?: string;
}) {
  const counterClass = 'text-xs text-muted-foreground';

  if (chips.length === 0) {
    return (
      <p className={cn('shrink-0', counterClass, counterClassName)}>
        <span className="font-mono">{shown}</span> {label}
        {shown > 1 ? 's' : ''}
      </p>
    );
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <p className={counterClass} aria-live="polite">
        <span className="font-mono">{shown}</span> sur{' '}
        <span className="font-mono">{total}</span> {label}
        {total > 1 ? 's' : ''}
      </p>
      <span aria-hidden className={counterClass}>
        ·
      </span>
      {chips.map((chip) => (
        <Badge
          key={chip.id}
          variant="secondary"
          className="max-w-full gap-1 pr-1"
        >
          <span className="min-w-0 truncate">{chip.label}</span>
          <Button
            variant={'ghost'}
            type="button"
            onClick={chip.onRemove}
            aria-label={`Retirer le filtre ${chip.label}`}
            className="-mr-0.5 shrink-0 rounded-full p-0.5 transition-colors hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-3" aria-hidden />
          </Button>
        </Badge>
      ))}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 px-2 text-xs"
        onClick={onReset}
        aria-label="Réinitialiser tous les filtres"
      >
        <RotateCcw className="size-3.5" aria-hidden />
        Réinitialiser
      </Button>
    </div>
  );
}
