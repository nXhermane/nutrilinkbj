import { cn } from '@nutrilink/ui/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'default',
  onClick,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: 'default' | 'accent' | 'positive';
  onClick?: () => void;
  className?: string;
}) {
  const Wrapper = onClick ? motion.button : motion.div;
  return (
    <Wrapper
      {...(onClick
        ? {
            onClick,
            whileHover: { y: -2 },
            whileTap: { scale: 0.98 },
            type: 'button' as const,
          }
        : {})}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        'flex items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-sm',
        onClick && 'cursor-pointer transition-shadow hover:shadow-md',
        tone === 'accent' &&
          'border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20',
        tone === 'positive' &&
          'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          tone === 'accent'
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
        )}
      >
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-muted-foreground">
          {label}
        </p>
        <div className="mt-0.5 text-xl font-semibold tracking-tight">
          {value}
        </div>
        {hint && (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
    </Wrapper>
  );
}
