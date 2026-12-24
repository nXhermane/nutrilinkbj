import { Button, type ButtonProps } from '@nutrilink/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@nutrilink/ui/components/tooltip';
import { cn } from '@nutrilink/ui/lib/utils';
import type { LucideIcon } from 'lucide-react';

export function TooltipIconButton({
  label,
  icon: Icon,
  onClick,
  className,
  disabled,
  ...props
}: {
  label: string;
  icon: LucideIcon;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  disabled?: boolean;
} & ButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            {...props}
            variant="ghost"
            size="icon"
            className={cn('size-8', className)}
            aria-label={label}
            onClick={onClick}
            disabled={disabled}
          >
            <Icon className="size-4" aria-hidden />
          </Button>
        }
      />

      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
