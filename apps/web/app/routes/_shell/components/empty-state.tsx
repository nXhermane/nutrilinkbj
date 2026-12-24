import { cn } from '@nutrilink/ui/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';

export function EmptyState({
  icon: Icon,
  iconComponent: IconComponent,
  title,
  description,
  action,
  compact = false,
  className,
}: {
  icon?: LucideIcon;
  iconComponent?: ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/50 text-center',
        compact ? 'px-5 py-8' : 'px-6 py-14',
        className,
      )}
    >
      <span
        className={cn(
          'flex items-center justify-center rounded-full bg-emerald-100/70 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
          compact ? 'size-9' : 'size-12',
        )}
      >
        {Icon ? (
          <Icon className={compact ? 'size-4.5' : 'size-6'} aria-hidden />
        ) : (
          IconComponent
        )}
      </span>
      <div className="space-y-1">
        <p
          className={cn(
            'font-display font-semibold',
            compact ? 'text-base' : 'text-lg',
          )}
        >
          {title}
        </p>
        {description && (
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </motion.div>
  );
}
