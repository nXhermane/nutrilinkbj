import { TableCell, TableRow } from '@nutrilink/ui/components/table';
import type { LucideIcon } from 'lucide-react';

export function TableEmptyRow({
  colSpan,
  icon: Icon,
  message,
  action,
}: {
  colSpan: number;
  icon?: LucideIcon;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="py-10 text-center">
        <div className="flex flex-col items-center gap-3">
          {Icon && (
            <span className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Icon className="size-4" aria-hidden />
            </span>
          )}
          <p className="text-sm text-muted-foreground">{message}</p>
          {action}
        </div>
      </TableCell>
    </TableRow>
  );
}
