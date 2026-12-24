import { Button } from '@nutrilink/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { cn } from '@nutrilink/ui/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { plural } from '~/lib/format';

export const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

interface TablePaginationProps {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  label?: string;
  className?: string;
}

export function TablePagination({
  page,
  pageCount,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  label = 'élément',
  className,
}: TablePaginationProps) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-between gap-3 border-t bg-muted/20 px-4 py-2.5 sm:flex-row',
        className,
      )}
    >
      <p className="order-2 text-xs text-muted-foreground sm:order-1">
        <span className="font-mono">
          {from} à {to}
        </span>{' '}
        sur <span className="font-mono">{total}</span> {label}
        {plural(total)}
      </p>

      <div className="order-1 flex items-center gap-3 sm:order-2">
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Lignes
          </span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(Number(v))}
          >
            <SelectTrigger
              className="h-8 w-[4.5rem] text-xs"
              aria-label="Nombre de lignes par page"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <span
          className="text-xs tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          Page {page} / {pageCount}
        </span>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Page précédente"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= pageCount}
            aria-label="Page suivante"
          >
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
