import { Button } from '@nutrilink/ui/components/button';
import { Card, CardContent } from '@nutrilink/ui/components/card';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';

import { formatFcfa } from '~/lib/format';
import { PAYMENT_METHODS } from '~/lib/ui-meta';

import type {
  PaymentMethod,
  PaymentRecord,
  PrintRecord,
  WorkflowContext,
} from '../counter.type';

function methodLabel(method: PaymentMethod) {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? method;
}

type CounterCompletionProps = {
  workflow: WorkflowContext;
  payment: PaymentRecord | null;
  paymentMethod: PaymentMethod;
  printRecord: PrintRecord | null;
  onReset: () => void;
  onReturn: () => void;
};

export function CounterCompletion({
  workflow,
  payment,
  paymentMethod,
  printRecord,
  onReset,
  onReturn,
}: CounterCompletionProps) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="rounded-xl border-emerald-300 dark:border-emerald-800">
        <CardContent className="space-y-4 p-5 md:p-6">
          <div className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="size-6" aria-hidden />
          </div>
          <div>
            <p className="font-display text-xl font-semibold">
              Retrait terminé
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Le plan <span className="font-mono">{workflow.planNumber}</span> a
              été remis au patient. Conservez les références au comptoir.
            </p>
          </div>
          <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-xs">
            {payment ? (
              <>
                {payment.receiptReference && (
                  <p>
                    Reçu : <strong>{payment.receiptReference}</strong>
                  </p>
                )}
                <p>
                  Montant : <strong>{formatFcfa(payment.totalAmount)}</strong>
                </p>
              </>
            ) : (
              <p>
                Paiement du duplicata :{' '}
                <strong>{formatFcfa(workflow.amounts.totalAmount)}</strong> ·{' '}
                {methodLabel(paymentMethod)}
              </p>
            )}
            {printRecord && (
              <p>
                Exemplaire : <strong>n°{printRecord.copyNumber}</strong>
                {printRecord.appliedWatermark && (
                  <> · {printRecord.appliedWatermark}</>
                )}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1 gap-2"
              onClick={onReset}
            >
              <RotateCcw className="size-4" aria-hidden />
              Nouveau retrait
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 flex-1 gap-2"
              onClick={onReturn}
            >
              <ShieldCheck className="size-4" aria-hidden />
              Retour à l’officine
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
