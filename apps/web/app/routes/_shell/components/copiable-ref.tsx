import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function CopyableRef({
  value,
  label,
  display,
  className,
}: {
  value: string;
  label: string;
  display?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  const copy = async () => {
    if (!navigator.clipboard?.writeText) {
      toast.add({
        type: 'info',
        title: 'Copie indisponible sur ce navigateur.',
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.add({ type: 'success', title: `${label} copié` });
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.add({
        type: 'info',
        title: 'Copie indisponible sur ce navigateur.',
      });
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void copy();
      }}
      aria-label={`Copier ${label.toLowerCase()}`}
      title={`Copier ${label.toLowerCase()}`}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-sm align-baseline transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <span>{display ?? value}</span>
      {copied ? (
        <Check
          className="size-3 shrink-0 text-emerald-600 opacity-60"
          aria-hidden
        />
      ) : (
        <Copy className="size-3 shrink-0 opacity-60" aria-hidden />
      )}
    </button>
  );
}
