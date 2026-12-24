import { Badge } from '@nutrilink/ui/components/badge';
import { cn } from '@nutrilink/ui/lib/utils';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

export function TagInput({
  values,
  onChange,
  placeholder,
  suggestions: suggests,
  className,
  id,
  ariaLabel,
  ariaInvalid,
  disabled = false,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  className?: string;
  id?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const suggestions = suggests ?? [];
  const add = (raw: string) => {
    const value = raw.trim();
    if (!value || values.includes(value)) return;
    onChange([...values, value]);
    setDraft('');
  };

  const remove = (value: string) => {
    onChange(values.filter((v) => v !== value));
  };

  const remaining = suggestions.filter((s) => !values.includes(s)).slice(0, 6);

  return (
    <div className={cn('space-y-2', className)}>
      <div
        className={cn(
          'flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-3 py-2',
          'focus-within:ring-2 focus-within:ring-ring/40',
        )}
      >
        <AnimatePresence initial={false}>
          {values.map((v, i) => {
            const key = `${v}_${i}`;
            return (
              <motion.span
                key={key}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.15 }}
              >
                <Badge variant="secondary" className="gap-1 pr-1 font-normal">
                  {v}
                  <button
                    type="button"
                    onClick={() => remove(v)}
                    aria-label={`Retirer ${v}`}
                    className="flex size-11 items-center justify-center rounded-full hover:bg-background/60 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={disabled}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </Badge>
              </motion.span>
            );
          })}
        </AnimatePresence>
        <input
          id={id}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(draft);
            } else if (e.key === 'Backspace' && !draft && values.length) {
              remove(values[values.length - 1]);
            }
          }}
          onBlur={() => draft && add(draft)}
          placeholder={values.length ? '' : placeholder}
          className="min-w-24 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={ariaLabel ?? placeholder}
          aria-invalid={ariaInvalid}
        />
      </div>
      {remaining.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {remaining.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              disabled={disabled}
              className="min-h-11 cursor-pointer rounded-full border border-dashed border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-emerald-400 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:text-emerald-400"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
