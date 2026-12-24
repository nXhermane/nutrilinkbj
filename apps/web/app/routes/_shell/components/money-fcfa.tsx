import { cn } from '@nutrilink/ui/lib/utils';
import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

import { formatFcfa, formatNumber } from '~/lib/format';

export function MoneyFCFA({
  amount,
  size = 'md',
  mono = false,
  className,
  animateOnMount = true,
}: {
  amount: number | null | undefined;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  mono?: boolean;
  className?: string;
  animateOnMount?: boolean;
}) {
  const reduced = useReducedMotion();
  const shouldAnimate =
    animateOnMount && !reduced && amount !== null && amount !== undefined;
  const [display, setDisplay] = useState(shouldAnimate ? 0 : (amount ?? 0));

  useEffect(() => {
    if (amount === null || amount === undefined) return;
    const controls = animate(display, amount, {
      duration: shouldAnimate ? 0.9 : 0,
      ease: 'easeOut',
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    return () => controls.stop();
  }, [amount, shouldAnimate, display]);

  if (amount === null || amount === undefined) {
    return <span className={cn('text-muted-foreground', className)}>·</span>;
  }

  const sizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-2xl',
    xl: 'text-4xl',
  };

  return (
    <span
      className={cn(
        'font-semibold tracking-tight tabular-nums',
        sizes[size],
        mono && 'font-mono',
        className,
      )}
    >
      {mono ? formatNumber(display) : formatFcfa(display)}
    </span>
  );
}
