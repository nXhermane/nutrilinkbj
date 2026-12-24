import { cn } from '@nutrilink/ui/lib/utils';
import { Gavel, type LucideIcon, UserCheck, Wallet } from 'lucide-react';
import { motion } from 'motion/react';

type AlertItem = {
  icon: LucideIcon;
  count: number | undefined;
  label: string;
  hint: string;
};

type AlertQueueProps = {
  pendingVerifications?: number;
  unhandledDisputes?: number;
  dueSplits?: number;
};

export function AlertQueue({
  pendingVerifications,
  unhandledDisputes,
  dueSplits,
}: AlertQueueProps) {
  const alerts: AlertItem[] = [
    {
      icon: UserCheck,
      count: pendingVerifications,
      label: 'Vérifications en attente',
      hint: 'Profils de nutritionnistes à valider',
    },
    {
      icon: Gavel,
      count: unhandledDisputes,
      label: 'Litiges non instruits',
      hint: 'Ouverts, sans prise en charge',
    },
    {
      icon: Wallet,
      count: dueSplits,
      label: 'Répartitions en attente',
      hint: 'Reversements à effectuer',
    },
  ];

  return (
    <section aria-label="File d’alertes">
      <h2 className="mb-3 font-display text-lg font-semibold">
        File d’alertes
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        {alerts.map((alert, i) => {
          const Icon = alert.icon;
          const hasAlerts = (alert.count ?? 0) > 0;

          return (
            <motion.button
              key={alert.label}
              type="button"
              disabled
              title={`${alert.label} — bientôt disponible`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.06 }}
              className={cn(
                'flex cursor-not-allowed items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-sm',
                hasAlerts &&
                  'border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20',
              )}
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-lg',
                  hasAlerts
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
                )}
                aria-hidden
              >
                <Icon className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-medium text-muted-foreground">
                  {alert.label}
                </span>
                <span className="block font-mono text-xl font-semibold tabular-nums">
                  {alert.count ?? (
                    <span
                      className="text-muted-foreground"
                      aria-label="Chargement"
                    >
                      —
                    </span>
                  )}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {alert.hint}
                </span>
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
