import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@nutrilink/ui/components/alert';
import { Button } from '@nutrilink/ui/components/button';
import { Card, CardContent } from '@nutrilink/ui/components/card';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@nutrilink/ui/components/input-otp';
import { Label } from '@nutrilink/ui/components/label';
import { AlertTriangle, Loader2, ScanLine } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { SubmitEventHandler } from 'react';

import { formatWithdrawalCode } from '~/lib/format';

import type { CounterError } from '../counter.type';

type CounterCodeFormProps = {
  code: string;
  error: CounterError | null;
  isBusy: boolean;
  isSearching: boolean;
  onCodeChange: (value: string) => void;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
};

export function CounterCodeForm({
  code,
  error,
  isBusy,
  isSearching,
  onCodeChange,
  onSubmit,
}: CounterCodeFormProps) {
  const otpContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!error?.refocusCode) return;
    otpContainerRef.current?.querySelector<HTMLInputElement>('input')?.focus();
  }, [error]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <form onSubmit={onSubmit} noValidate>
        <Card className="rounded-xl">
          <CardContent className="space-y-5 p-5 md:p-6">
            <div className="space-y-1.5">
              <Label
                htmlFor="withdrawal-code"
                className="text-base font-semibold"
              >
                Code de retrait
              </Label>
              <p className="text-sm text-muted-foreground">
                10 caractères, saisie automatique en majuscules.
              </p>
            </div>
            <div ref={otpContainerRef} className="flex justify-center">
              <InputOTP
                id="withdrawal-code"
                maxLength={10}
                value={code}
                disabled={isBusy}
                onChange={(value) =>
                  onCodeChange(value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
                pasteTransformer={(value) =>
                  value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                }
                pattern="[A-Z0-9]*"
                autoComplete="off"
                autoCapitalize="characters"
                inputMode="text"
                aria-label="Code de retrait à 10 caractères"
                aria-invalid={Boolean(error)}
                aria-describedby={`withdrawal-code-hint${error ? ' withdrawal-code-error' : ''}`}
                containerClassName="justify-center"
              >
                <InputOTPGroup>
                  {[0, 1].map((index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      className={`h-11 w-6 font-mono text-base uppercase sm:h-14 sm:w-10 sm:text-xl ${error ? 'border-rose-400 dark:border-rose-700' : ''}`}
                    />
                  ))}
                </InputOTPGroup>
                <InputOTPSeparator />
                <InputOTPGroup>
                  {[2, 3, 4, 5].map((index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      className={`h-11 w-6 font-mono text-base uppercase sm:h-14 sm:w-10 sm:text-xl ${error ? 'border-rose-400 dark:border-rose-700' : ''}`}
                    />
                  ))}
                </InputOTPGroup>
                <InputOTPSeparator />
                <InputOTPGroup>
                  {[6, 7, 8, 9].map((index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      className={`h-11 w-6 font-mono text-base uppercase sm:h-14 sm:w-10 sm:text-xl ${error ? 'border-rose-400 dark:border-rose-700' : ''}`}
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <p
              id="withdrawal-code-hint"
              className="text-center text-xs text-muted-foreground"
            >
              {code
                ? formatWithdrawalCode(code)
                : 'Le code figure sur l’ordonnancier papier.'}
            </p>
            {error && (
              <Alert
                id="withdrawal-code-error"
                variant="destructive"
                className="items-start rounded-lg border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
              >
                <AlertTriangle className="mt-0.5" aria-hidden />
                <div className="space-y-1">
                  <AlertTitle className="font-semibold text-box-trim mt-2">
                    {error.title}
                  </AlertTitle>
                  <AlertDescription className="text-rose-800 dark:text-rose-200">
                    {error.message}
                  </AlertDescription>
                </div>
              </Alert>
            )}
            <Button
              type="submit"
              size="lg"
              className="min-h-12 w-full gap-2 text-base"
              disabled={code.length !== 10 || isBusy}
            >
              {isSearching ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <ScanLine className="size-4" aria-hidden />
              )}
              {isSearching ? 'Vérification…' : 'Vérifier le code'}
            </Button>
          </CardContent>
        </Card>
      </form>
    </motion.div>
  );
}
