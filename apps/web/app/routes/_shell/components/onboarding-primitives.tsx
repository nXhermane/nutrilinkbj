import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { LogOut, type LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { type ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { BrandLogo } from '~/components/brand-logo';
import { authClient, useSession } from '~/lib/auth-client';
import { queryClient } from '~/lib/query-client';

export function OnboardingCard({
  icon: Icon,
  eyebrow,
  title,
  description,
  children,
  maxWidth = 'max-w-2xl',
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn('w-full rounded-2xl border bg-card shadow-sm', maxWidth)}
    >
      <div className="flex items-start gap-4 border-b px-6 py-5 md:px-8">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
            {eyebrow}
          </p>
          <h1 className="font-display text-xl font-semibold tracking-tight md:text-2xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="px-6 py-6 md:px-8">{children}</div>
    </motion.div>
  );
}

export function StepDots({
  current,
  total,
  labels,
}: {
  current: number;
  total: number;
  labels: string[];
}) {
  return (
    <div
      className="mb-6 flex items-center gap-2"
      role="progressbar"
      aria-valuenow={current}
      aria-valuemin={1}
      aria-valuemax={total}
    >
      {labels.map((label, i) => (
        <div key={label} className="flex flex-1 items-center gap-2">
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors',
              i + 1 < current && 'border-emerald-500 bg-emerald-500 text-white',
              i + 1 === current &&
                'border-emerald-600 text-emerald-700 dark:text-emerald-400',
              i + 1 > current && 'border-border text-muted-foreground',
            )}
          >
            {i + 1 < current ? '✓' : i + 1}
          </span>
          <span
            className={cn(
              'hidden truncate text-xs sm:block',
              i + 1 === current ? 'font-semibold' : 'text-muted-foreground',
            )}
          >
            {label}
          </span>
          {i < labels.length - 1 && (
            <div
              className={cn(
                'h-0.5 flex-1 rounded',
                i + 1 < current ? 'bg-emerald-400' : 'bg-border',
              )}
            />
          )}
        </div>
      ))}
    </div>
  );
}

type Props = {
  children: ReactNode;
};
export function OnboardingLayout({ children }: Props) {
  const { data } = useSession();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  if (!data?.user) return null;

  const logout = async () => {
    try {
      const { error } = await authClient.signOut();
      if (error) {
        toast.add({ type: 'error', title: 'Echec de deconnexion.' });
        return;
      }
      toast.add({ type: 'success', title: 'Déconnecté · à bientôt.' });
      queryClient.clear();
      navigate('/auth/sign-in');
    } catch {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      toast.add({
        type: 'error',
        title: 'Problème de connexion',
        description: isOffline
          ? 'Vous semblez être hors ligne. Vérifiez votre connexion internet.'
          : 'Impossible de joindre le serveur. Veuillez réessayer plus tard.',
      });
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      <motion.div
        aria-hidden
        className="brand-gradient pointer-events-none absolute -right-40 -top-40 size-[480px] rounded-full opacity-25 blur-3xl"
        animate={reduced ? undefined : { y: [0, -20, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -bottom-48 -left-32 size-[420px] rounded-full bg-amber-400/10 blur-3xl"
        animate={reduced ? undefined : { y: [0, 24, 0] }}
        transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }}
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <BrandLogo className="size-4.5" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="font-display text-xl font-semibold tracking-tight">
              NutriLink
            </p>
            <p className="text-[11px] uppercase tracking-[0.18em] text-primary/55">
              Du cabinet au comptoir
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground"
          onClick={logout}
        >
          <LogOut className="size-4" aria-hidden />
          Se déconnecter
        </Button>
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pb-16 pt-2 md:items-center">
        {children}
      </main>
    </div>
  );
}
