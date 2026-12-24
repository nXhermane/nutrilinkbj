import { Button } from '@nutrilink/ui/components/button';
import { Card, CardContent } from '@nutrilink/ui/components/card';
import { Check, Handshake, Loader2, Printer } from 'lucide-react';
import { motion } from 'motion/react';

import { formatDate, formatFcfa } from '~/lib/format';
import { COUNTER_STEPS, PAYMENT_METHODS } from '~/lib/ui-meta';

import type {
  PaymentMethod,
  PaymentRecord,
  PrintRecord,
  WorkflowContext,
} from '../counter.type';

function methodLabel(method: PaymentMethod) {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? method;
}

type CounterWorkflowProps = {
  workflow: WorkflowContext;
  step: number;
  paymentMethod: PaymentMethod;
  payment: PaymentRecord | null;
  printRecord: PrintRecord | null;
  documentOpened: boolean;
  documentOpening: boolean;
  paymentPending: boolean;
  reprintPending: boolean;
  printPending: boolean;
  pickupPending: boolean;
  onStepChange: (step: number) => void;
  onPayment: () => void;
  onPrint: () => void;
  onPickup: () => void;
};

export function CounterWorkflow({
  workflow,
  step,
  paymentMethod,
  payment,
  printRecord,
  documentOpened,
  documentOpening,
  paymentPending,
  reprintPending,
  printPending,
  pickupPending,
  onStepChange,
  onPayment,
  onPrint,
  onPickup,
}: CounterWorkflowProps) {
  return (
    <div className="space-y-3">
      {COUNTER_STEPS.map((item) => {
        const state =
          item.id < step ? 'done' : item.id === step ? 'current' : 'todo';
        const StepIcon = item.icon;

        return (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card
              className={
                state === 'current'
                  ? 'rounded-xl border-emerald-300 shadow-md dark:border-emerald-800'
                  : state === 'todo'
                    ? 'rounded-xl opacity-60'
                    : 'rounded-xl'
              }
            >
              <CardContent className="p-4 md:p-5">
                <div className="flex items-center gap-3">
                  <span
                    className={
                      state === 'done'
                        ? 'flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : state === 'current'
                          ? 'flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white'
                          : 'flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground'
                    }
                    aria-hidden
                  >
                    {state === 'done' ? (
                      <Check className="size-4" />
                    ) : (
                      <StepIcon className="size-4" />
                    )}
                  </span>
                  <p
                    className={
                      state === 'todo'
                        ? 'text-sm font-medium text-muted-foreground'
                        : 'font-semibold'
                    }
                  >
                    {item.id}. {item.title}
                  </p>
                </div>

                {state !== 'todo' && (
                  <div className="space-y-4 pt-4">
                    {item.id === 1 && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted/40 p-3 text-sm">
                        <span
                          className="flex size-10 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          aria-hidden
                        >
                          {workflow.patientPseudonym.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">
                            {workflow.patientPseudonym}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Mission{' '}
                            <span className="font-mono">
                              {workflow.missionNumber}
                            </span>{' '}
                            · Plan{' '}
                            <span className="font-mono">
                              {workflow.planNumber}
                            </span>
                          </p>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          Retrait avant le{' '}
                          {formatDate(workflow.pickupExpirationDate)}
                        </span>
                      </div>
                    )}

                    {item.id === 2 && state === 'current' && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                          <div>
                            <p className="text-xs text-muted-foreground">
                              Montant à encaisser
                            </p>
                            <p className="font-mono text-2xl font-semibold tracking-tight">
                              {formatFcfa(workflow.amounts.totalAmount)}
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          size="lg"
                          className="min-h-12 w-full text-base"
                          onClick={onPayment}
                          disabled={paymentPending || reprintPending}
                        >
                          {paymentPending || reprintPending ? (
                            <Loader2
                              className="size-4 animate-spin"
                              aria-hidden
                            />
                          ) : null}
                          {workflow.isReprint
                            ? 'Encaisser et lancer le duplicata'
                            : 'Enregistrer le paiement'}
                        </Button>
                      </div>
                    )}

                    {item.id === 2 && state === 'done' && (
                      <p className="text-sm text-muted-foreground">
                        {formatFcfa(
                          payment?.totalAmount ?? workflow.amounts.totalAmount,
                        )}{' '}
                        · {methodLabel(payment?.paymentMethod ?? paymentMethod)}
                        {payment?.receiptReference && (
                          <>
                            {' · Reçu '}
                            <span className="font-mono">
                              {payment.receiptReference}
                            </span>
                          </>
                        )}
                      </p>
                    )}

                    {item.id === 3 && state === 'current' && (
                      <div className="space-y-3">
                        {printRecord && (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                            <p className="font-mono text-sm font-semibold">
                              Exemplaire n°{printRecord.copyNumber}
                            </p>
                            {workflow.isPickupResume ? (
                              <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
                                Déjà payé, en attente de remise au patient.
                              </p>
                            ) : printRecord.appliedWatermark ? (
                              <p className="mt-1 text-xs text-muted-foreground">
                                Référence de tirage :{' '}
                                {printRecord.appliedWatermark}
                              </p>
                            ) : null}
                          </div>
                        )}
                        <Button
                          type="button"
                          className="min-h-11 gap-2"
                          onClick={onPrint}
                          disabled={documentOpening || printPending}
                        >
                          {documentOpening || printPending ? (
                            <Loader2
                              className="size-4 animate-spin"
                              aria-hidden
                            />
                          ) : (
                            <Printer className="size-4" aria-hidden />
                          )}
                          {documentOpening || printPending
                            ? 'Préparation du PDF…'
                            : printRecord
                              ? 'Rouvrir le PDF sécurisé'
                              : 'Préparer le PDF pour impression'}
                        </Button>
                        {documentOpened && (
                          <>
                            <p className="text-sm text-muted-foreground">
                              Le PDF protégé est ouvert dans un nouvel onglet.
                              Vous pouvez l’imprimer depuis la visionneuse.
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              className="min-h-11"
                              onClick={() => onStepChange(4)}
                            >
                              Continuer vers la remise
                            </Button>
                          </>
                        )}
                      </div>
                    )}

                    {item.id === 4 && state === 'current' && (
                      <Button
                        type="button"
                        size="lg"
                        className="min-h-12 w-full text-base"
                        onClick={onPickup}
                        disabled={pickupPending}
                      >
                        {pickupPending ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden
                          />
                        ) : (
                          <Handshake className="size-4" aria-hidden />
                        )}
                        Confirmer la remise en main propre
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
}
